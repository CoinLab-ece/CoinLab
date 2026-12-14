#!/bin/sh
# Démarre l'écoute Stripe seulement si une clé de test est fournie.
# Sans clé, le conteneur s'arrête (code 0) et le reste de CoinLab continue.
set -eu

KEY="${STRIPE_API_KEY:-${STRIPE_SECRET_KEY:-}}"

if [ -z "$KEY" ]; then
  echo "stripe-cli : aucune clé. Webhooks désactivés."
  echo "Ajoutez STRIPE_SECRET_KEY=sk_test_... dans .env puis relancez ce service."
  exit 0
fi

case "$KEY" in
  sk_live_*)
    echo "stripe-cli : clé live refusée. Utiliser sk_test_."
    exit 1
    ;;
  sk_test_*)
    ;;
  *)
    echo "stripe-cli : la clé doit commencer par sk_test_."
    exit 1
    ;;
esac

mkdir -p /secrets
echo "stripe-cli : récupération du secret de signature..."
RAW=$(/bin/stripe listen --api-key "$KEY" --device-name coinlab --print-secret --skip-update)
SECRET=$(printf '%s\n' "$RAW" | tr -d '\r' | grep -o 'whsec_[A-Za-z0-9_]*' | head -n 1 || true)
if [ -z "$SECRET" ]; then
  echo "stripe-cli : secret introuvable dans la réponse."
  printf '%s\n' "$RAW"
  exit 1
fi

printf '%s\n' "$SECRET" > /secrets/stripe_webhook_secret
chmod 644 /secrets/stripe_webhook_secret
echo "stripe-cli : secret écrit pour l'API. Transfert vers http://api:4000/api/stripe/webhook"

exec /bin/stripe listen \
  --api-key "$KEY" \
  --device-name coinlab \
  --skip-update \
  --events checkout.session.completed,payment_intent.succeeded \
  --forward-to http://api:4000/api/stripe/webhook
