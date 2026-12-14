# Notes de version

## 1.0.0 (2026-12-14)

Première version montrable au jury.

### Ajouté

- Inscription, session par cookie `HttpOnly`, rôles utilisateur et admin.
- Double authentification TOTP (QR code) et KYC simulé avant l'achat.
- Cours BTC, ETH et SOL (Binance, repli CoinGecko, puis cours de secours), chandeliers, WebSocket.
- Dépôt en euros par Stripe Checkout en mode test. Le crédit part du webhook signé.
- Service `stripe-cli` dans Compose : pas besoin d'installer la CLI sur Windows. Sans clé, il s'arrête et le dépôt de démonstration reste disponible.
- Ordre au marché avec devis garanti 10 secondes, frais de 1 %.
- Portefeuilles en entiers et grand livre en partie double.
- Valeur du portefeuille, répartition, plus-values réalisées et latentes (coût moyen), historique.
- Alertes de prix : notification in-app et email (Mailpit).
- Back-office : utilisateurs, transactions, validation KYC, gel de compte, contrôle du livre.
- CI : lint, tests, build des images.
- OpenAPI servi sur `/api/docs`.

### Non inclus

Carnet d'ordres, stop-loss, take-profit, retrait, réseau de test, export fiscal. Voir `docs/roadmap.md`.
