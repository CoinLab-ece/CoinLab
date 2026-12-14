import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { formatEur } from '../format.js';
import { Badge, Empty } from '../ui.jsx';

const PRESETS = ['100.00', '500.00', '1000.00', '2500.00'];

export function DepositPage() {
  const [info, setInfo] = useState(null);
  const [amount, setAmount] = useState('1000.00');
  const [deposits, setDeposits] = useState([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function reload() {
    const [config, list] = await Promise.all([api('/api/config'), api('/api/deposits')]);
    setInfo(config);
    setDeposits(list.deposits);
  }

  useEffect(() => {
    reload().catch((err) => setError(err.message));
  }, []);

  async function checkout(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    try {
      const data = await api('/api/deposits/checkout', { method: 'POST', body: { amount } });
      window.location.href = data.url;
    } catch (err) {
      setError(err.message);
    }
  }

  async function dev(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    try {
      await api('/api/deposits/dev', { method: 'POST', body: { amount } });
      setMessage('Dépôt de démonstration crédité dans le grand livre.');
      await reload();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="card space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">Déposer des euros</h1>
        <p className="text-sm text-mist">Le solde n'augmente qu'après le webhook Stripe signé, pas au retour de la page de paiement.</p>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((preset) => (
            <button key={preset} type="button" className={amount === preset ? 'btn-primary' : 'btn-ghost'} onClick={() => setAmount(preset)}>
              {preset.replace('.00', '')} €
            </button>
          ))}
        </div>
        <label className="label" htmlFor="amount">Montant</label>
        <input id="amount" className="field tabular text-lg" value={amount} onChange={(e) => setAmount(e.target.value)} />
        {info?.stripeEnabled && (
          <form onSubmit={checkout}>
            {!info.webhookConfigured && (
              <p className="mb-3 text-sm text-gold">
                Le secret de webhook n'est pas encore lu. Vérifiez le conteneur stripe-cli, comme indiqué dans le README.
              </p>
            )}
            <button className="btn-primary" type="submit">Payer avec Stripe (test)</button>
          </form>
        )}
        {info && !info.stripeEnabled && info.devDepositEnabled && (
          <form onSubmit={dev} className="space-y-3 rounded-xl border border-gold/40 bg-[#3a2d0c] p-4">
            <p className="text-sm text-[#f0d48a]">
              Stripe n'est pas configuré. Ce bouton est un dépôt de démonstration : il crédite le grand livre sans carte et sans webhook.
              Le chemin principal reste Stripe dès que les clés de test sont présentes.
            </p>
            <button className="btn-ghost" type="submit">Créditer {amount || '0'} € (démo)</button>
          </form>
        )}
        {error && <p className="text-sm text-coral">{error}</p>}
        {message && <p className="text-sm text-mint">{message}</p>}
      </section>
      <section className="card">
        <h2 className="mb-3 font-semibold">Derniers dépôts</h2>
        {deposits.length === 0 ? <Empty title="Aucun dépôt" text="Le premier crédit apparaîtra ici." /> : (
          <ul className="space-y-2 text-sm">
            {deposits.map((row) => (
              <li key={row.id} className="flex items-center justify-between border-b border-line py-3">
                <span className="flex items-center gap-2">
                  <Badge tone={row.status === 'completed' ? 'ok' : 'warn'}>{row.status}</Badge>
                  {row.provider === 'stripe' ? 'Stripe' : 'Démo'}
                </span>
                <span className="tabular font-medium">{formatEur(row.amountCents)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
