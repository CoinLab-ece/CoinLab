# Feuille de route

Livré en 1.0.0 : comptes, TOTP, KYC simulé, cours, dépôt Stripe test (et repli de démo), ordres au marché avec cours garanti 10 s, portefeuilles en entiers, grand livre, plus-values au coût moyen, alertes, back-office.

Non livré, dans l'ordre où on les prendrait ensuite. Les tailles sont des charges pour une équipe de 4, pas un calendrier de rendu.

| Ordre | Brique | Charge | Notes |
| --- | --- | --- | --- |
| 1 | Carnet d'ordres limité | L | Table d'ordres, appariement prix/temps, exécution partielle, annulation, diffusion du carnet en WebSocket. Le marché actuel reste le filet. |
| 2 | Stop-loss et take-profit | M | Réutiliser le worker d'alertes : à la place d'un email, poser un ordre au marché. |
| 3 | Retrait d'euros simulé | M | Plafond, statut en attente, validation admin, écriture inverse du dépôt. |
| 4 | Plafonds et journal d'audit | M | Niveaux de KYC, liste des actions admin, export. |
| 5 | Export fiscal CSV | S | Les plus-values réalisées sont déjà calculées. |
| 6 | Dépôt sur un réseau de test | L | Adresse par utilisateur, confirmation des blocs. Hors sujet tant que le grand livre interne n'est pas stable. |
| 7 | Bot sur l'historique | M | Stratégie paramétrable rejouée sur `candles`. |

On ne commence pas le carnet tant que les tests du grand livre ne sont pas verts sur la CI.
