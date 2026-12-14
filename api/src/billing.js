import { randomUUID } from 'node:crypto';
import Stripe from 'stripe';
import { pool, withTx } from './db.js';
import { config, stripeEnabled, readWebhookSecret } from './config.js';
import { httpError } from './errors.js';
import { creditEurDeposit } from './ledger.js';
import { assertCanFund } from './auth.js';

function stripeClient() {
  const key = config.stripeKey || 'sk_test_placeholder';
  return new Stripe(key);
}

export async function createCheckout(user, amountCents) {
  assertCanFund(user);
  if (!stripeEnabled()) {
    throw httpError(400, 'STRIPE_OFF', "Stripe n'est pas configuré. Utilisez le dépôt de démonstration.");
  }
  const depositId = randomUUID();
  await pool.query(
    `INSERT INTO deposits (id, user_id, amount_cents, status, provider)
     VALUES ($1, $2, $3, 'pending', 'stripe')`,
    [depositId, user.id, amountCents.toString()],
  );
  try {
    const session = await stripeClient().checkout.sessions.create({
      mode: 'payment',
      client_reference_id: depositId,
      metadata: { depositId, userId: user.id },
      payment_intent_data: { metadata: { depositId, userId: user.id } },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'eur',
            unit_amount: Number(amountCents),
            product_data: { name: 'Dépôt euros CoinLab (simulation)' },
          },
        },
      ],
      success_url: `${config.appUrl}/depot?resultat=ok`,
      cancel_url: `${config.appUrl}/depot?resultat=annule`,
    });
    await pool.query('UPDATE deposits SET stripe_session_id = $2 WHERE id = $1', [depositId, session.id]);
    return { url: session.url, depositId };
  } catch (err) {
    await pool.query(`UPDATE deposits SET status = 'failed' WHERE id = $1`, [depositId]);
    console.error('stripe', err.message);
    throw httpError(502, 'STRIPE_ERROR', 'Stripe a refusé la création du paiement.');
  }
}

export async function devDeposit(user, amountCents) {
  assertCanFund(user);
  if (stripeEnabled() || !config.allowDevDeposit) {
    throw httpError(
      403,
      'DEV_DEPOSIT_DISABLED',
      'Le dépôt de démonstration est désactivé quand Stripe est configuré.',
    );
  }
  const id = randomUUID();
  await withTx(async (client) => {
    const txId = await creditEurDeposit(client, { userId: user.id, amountCents, ref: id });
    await client.query(
      `INSERT INTO deposits (id, user_id, amount_cents, status, provider, ledger_tx_id)
       VALUES ($1, $2, $3, 'completed', 'dev', $4)`,
      [id, user.id, amountCents.toString(), txId],
    );
  });
  return { depositId: id };
}

async function completeDeposit({ depositId, sessionId, paymentIntent }) {
  if (!depositId) return;
  await withTx(async (client) => {
    const { rows } = await client.query('SELECT * FROM deposits WHERE id = $1 FOR UPDATE', [depositId]);
    const deposit = rows[0];
    if (!deposit || deposit.status === 'completed') return;
    const userRes = await client.query('SELECT * FROM users WHERE id = $1', [deposit.user_id]);
    const user = userRes.rows[0];
    if (!user || user.frozen) {
      await client.query(`UPDATE deposits SET status = 'failed' WHERE id = $1`, [depositId]);
      return;
    }
    const txId = await creditEurDeposit(client, {
      userId: user.id,
      amountCents: BigInt(deposit.amount_cents),
      ref: depositId,
    });
    await client.query(
      `UPDATE deposits
       SET status = 'completed',
           ledger_tx_id = $2,
           stripe_session_id = COALESCE($3, stripe_session_id),
           stripe_payment_intent = COALESCE($4, stripe_payment_intent)
       WHERE id = $1`,
      [depositId, txId, sessionId ?? null, paymentIntent ?? null],
    );
  });
}

export async function handleStripeEvent(rawBody, signature) {
  const webhookSecret = readWebhookSecret();
  if (!webhookSecret) {
    throw httpError(500, 'STRIPE_WEBHOOK', 'Secret de webhook introuvable. Le conteneur stripe-cli doit avoir écrit /secrets/stripe_webhook_secret, ou STRIPE_WEBHOOK_SECRET doit être défini.');
  }
  let event;
  try {
    event = stripeClient().webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch {
    throw httpError(400, 'STRIPE_SIGNATURE', 'Signature du webhook Stripe invalide.');
  }
  const seen = await pool.query('SELECT 1 FROM stripe_events WHERE id = $1', [event.id]);
  if (seen.rowCount) return { duplicate: true };

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    if (session.payment_status === 'paid') {
      const paymentIntent = typeof session.payment_intent === 'string' ? session.payment_intent : null;
      await completeDeposit({
        depositId: session.metadata?.depositId || session.client_reference_id,
        sessionId: session.id,
        paymentIntent,
      });
    }
  }
  if (event.type === 'payment_intent.succeeded') {
    const intent = event.data.object;
    if (intent.metadata?.depositId) {
      await completeDeposit({ depositId: intent.metadata.depositId, paymentIntent: intent.id });
    }
  }
  await pool.query(
    'INSERT INTO stripe_events (id, type) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [event.id, event.type],
  );
  return { received: true };
}

export function presentDeposit(row) {
  return {
    id: row.id,
    amountCents: BigInt(row.amount_cents).toString(),
    status: row.status,
    provider: row.provider,
    createdAt: row.created_at,
  };
}

// Le credit du portefeuille est declenche uniquement apres verification du webhook Stripe.

