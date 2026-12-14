# ADR 0002: Entiers et partie double

## Contexte

Un solde crypto en nombre à virgule flottante finit par être faux (0,1 + 0,2). Le sujet impose la plus petite unité de chaque actif, et un grand livre équilibré.

## Décision

- L'euro est stocké en centimes (`BIGINT`).
- BTC, ETH et SOL sont stockés avec 8 décimales (1 coin = 100 000 000). ETH et SOL ont plus de décimales sur leur réseau, mais la plateforme est simulée : 1e-8 suffit et un seul facteur sert pour les trois.
- Les montants traversent l'API en texte, parsés chiffre par chiffre dans `api/src/money.js`. On ne fait pas `parseFloat`.
- Chaque mouvement passe par `postLedger` (`api/src/ledger.js`). Pour chaque actif, la somme crédits moins débits de l'écriture vaut zéro. Le solde d'un compte est `SUM(credit - debit)`.
- L'écriture est refusée si elle n'est pas équilibrée. L'admin affiche le contrôle sur toute la base.

Convention de signe : créditer le compte utilisateur augmente son solde. Un dépôt débite `external:stripe:EUR` et crédite `user:{id}:EUR`.

## Conséquences

Les divisions entières tronquent le reliquat (poussière) au profit de la plateforme. C'est voulu et visible dans les tests. Les frais (1 %) sont une ligne vers `fees:EUR`, pas un champ oublié à côté du solde.
