# CoinLab

Plateforme d'entraînement à l'achat et à la vente de crypto-actifs. L'utilisateur dépose des euros, achète et revend BTC, ETH ou SOL au cours du marché, et suit la valeur de son portefeuille.

Rien n'est réel : les cryptos n'existent que dans le grand livre, et les euros viennent de Stripe en **mode test** (ou d'un dépôt de démonstration si Stripe n'est pas configuré).

Slides : lien à ajouter avant la soutenance.

## Installation

Prérequis : Docker avec Compose. Pas besoin de Node sur la machine pour la démo.

```bash
docker compose up --build
```

Aucun `.env` n'est obligatoire. Les valeurs par défaut sont dans `docker-compose.yml` et rappelées dans `.env.example`.

| Service | URL |
| --- | --- |
| Application | http://localhost:8080 |
| API | http://localhost:4000 |
| Swagger | http://localhost:8080/api/docs |
| Emails (Mailpit) | http://localhost:8025 |

La base écoute aussi sur le port 5432 (`coinlab` / `coinlab`, base `coinlab`) pour regarder les tables pendant la démo.

## Comptes de démo

| Rôle | Email | Mot de passe | Détail |
| --- | --- | --- | --- |
| Admin | admin@coinlab.fr | Admin1234! | Back-office, pas de 2FA |
| Utilisateur | demo@coinlab.fr | Demo1234! | KYC déjà validé, 2 500 € déposés, un peu de BTC et d'ETH. Pas de 2FA |

Le parcours complet (inscription, QR code, KYC, dépôt, achat) se fait avec un nouveau compte. Les comptes ci-dessus servent à montrer le portefeuille et l'admin sans refaire le parcours.

## Stripe, sans installer la CLI

Le service `stripe-cli` (image `stripe/stripe-cli`) est dans Compose. Il ne réclame pas d'installation sur Windows.

1. Créer une clé secrète de **test** dans le tableau de bord Stripe (elle commence par `sk_test_`).
2. Copier `.env.example` vers `.env` et renseigner :

```bash
STRIPE_SECRET_KEY=sk_test_...
```

`STRIPE_API_KEY` est accepté comme alias.

3. Relancer :

```bash
docker compose up --build
```

Au démarrage, le conteneur :

- refuse une clé `sk_live_` ;
- lance `stripe listen --print-secret` et écrit le `whsec_...` dans le volume partagé `stripe_secrets` ;
- forward les événements `checkout.session.completed` et `payment_intent.succeeded` vers `http://api:4000/api/stripe/webhook`.

L'API relit ce fichier à chaque webhook (`/secrets/stripe_webhook_secret`). Inutile de copier le secret à la main. On peut quand même forcer `STRIPE_WEBHOOK_SECRET` dans `.env` : il a la priorité sur le fichier.

Sans clé, le conteneur `stripe-cli` affiche un message et s'arrête avec le code 0. Les autres services continuent. L'écran Dépôt propose alors un **dépôt de démonstration**, clairement séparé du paiement Stripe : il crédite le grand livre sans carte et sans webhook.

Carte de test, une fois Stripe branché : `4242 4242 4242 4242`, une date future, un CVC quelconque. Le solde ne bouge pas au retour sur le site, seulement quand le webhook signé arrive. Le vérifier dans les logs :

```bash
docker compose logs stripe-cli
```

Si le secret n'a pas été repris automatiquement, la ligne `whsec_...` de ces logs peut être collée dans `STRIPE_WEBHOOK_SECRET`.

Dépôt minimum 10 €, maximum 5 000 €. Frais de trading : 1 %.

## Scénario de démo

1. Inscription, puis Sécurité : scanner le QR code (ou saisir la clé) et confirmer le code à 6 chiffres.
2. Envoyer le formulaire KYC.
3. Fenêtre privée : `admin@coinlab.fr`, Back-office, bouton Valider. Le badge « Grand livre équilibré » doit être vert.
4. Revenir sur le compte : Dépôt de 1 000 € (Stripe si la clé est là, sinon le bouton de démo).
5. Marché, Bitcoin, Acheter, montant, « Obtenir un cours garanti », confirmer avant la fin des 10 secondes.
6. Vendre une partie. Portefeuille : plus-value réalisée et latente.
7. Alertes : condition « au-dessus », bouton « juste à côté du cours » (seuil un euro sous le cours). En moins de 10 secondes, notification en bas de l'écran et email dans Mailpit.

Un compte gelé ne peut plus déposer ni trader.

## Architecture

```mermaid
flowchart LR
  navigateur[Navigateur]
  web[Nginx et React]
  api[API Express]
  worker[Worker alertes]
  db[(PostgreSQL)]
  mail[Mailpit]
  stripe[Stripe Checkout]
  cli[stripe-cli]
  binance[Binance et CoinGecko]

  navigateur --> web
  web -->|/api et /ws| api
  api --> db
  worker --> db
  worker --> mail
  api --> binance
  navigateur --> stripe
  stripe --> cli
  cli -->|webhook signé| api
```

```mermaid
erDiagram
  users ||--o{ sessions : ouvre
  users ||--o{ kyc_requests : depose
  users ||--o{ ledger_accounts : possede
  ledger_accounts ||--o{ ledger_lines : mouvement
  ledger_tx ||--|{ ledger_lines : regroupe
  users ||--o{ trades : passe
  users ||--o{ deposits : alimente
  users ||--o{ alerts : regle
  users ||--o{ notifications : recoit
```

Le code de l'API est monté dans le conteneur : modifier `api/src`, puis `docker compose restart api`.

## Fonctionnalités

Livré :

- comptes, session, TOTP, KYC simulé, rôles ;
- cours temps réel, chandeliers, historique ;
- dépôt Stripe test, crédit uniquement sur webhook signé, repli de démo ;
- ordre au marché, frais et montant affichés, cours garanti 10 s ;
- soldes en entiers, grand livre en partie double ;
- valeur, répartition, plus-values coût moyen, historique ;
- alertes email et in-app ;
- back-office : utilisateurs, transactions, KYC, gel.

Pas livré : carnet d'ordres, stop-loss, take-profit, retrait, blockchain de test. Détail et ordre dans `docs/roadmap.md`.

## Développement

Les tests d'intégration visent une base `coinlab_test` (ils effacent le schéma).

```bash
cd api
npm ci
DATABASE_URL=postgres://coinlab:coinlab@localhost:5432/coinlab_test npm test
npm run lint
```

```bash
cd web
npm ci
npm run lint
npm run build
```

La CI (`.github/workflows/ci.yml`) lance le lint, les tests et le build des deux images sur les pull requests et sur `main`.

Décisions : `docs/adr/`. Questions probables : `docs/faq.md`. API : `docs/openapi.yaml`.

## Module Financier (Maxime)
- **Montants en entiers** : stockage en centimes (EUR) et unit�s 1e-8 (BTC, ETH, SOL) via BIGINT.
- **Grand livre en partie double** : �quilibre d�bit = cr�dit garanti par transaction SQL.
- **Ordres & Devis** : verrouillage des cours pendant 10 secondes avant ex�cution.
- **D�p�t Stripe & Portefeuille** : cr�dit d�clench� uniquement sur webhook Stripe sign�.

