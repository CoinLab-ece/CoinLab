# FAQ soutenance

**Pourquoi pas de nombres à virgule ?**
Parce que `0.1 + 0.2` n'est pas `0.3`. Les euros sont des centimes, les cryptos des unités 1e-8, en `BIGINT`. Le parseur est dans `api/src/money.js`.

**Le solde est-il une colonne mise à jour ?**
Non. Il est la somme des lignes du grand livre. On le recalcule dans la transaction, après avoir verrouillé les comptes.

**Comment est garantie l'égalité débit = crédit ?**
`assertBalanced` refuse l'écriture sinon. L'écran admin interroge `SUM(credit - debit)` par actif et doit afficher zéro.

**Le cours affiché peut-il changer entre le devis et l'ordre ?**
Le devis fige prix, frais et quantités pendant 10 secondes (`quotes.expires_at`). L'exécution rejoue ces entiers, pas le cours du moment. Passé le délai, statut `expired`.

**Pourquoi le webhook et pas la page de succès pour créditer ?**
La page de retour peut être rechargée ou jamais ouverte. Seul `checkout.session.completed` (et `payment_intent.succeeded`) avec signature valide crédite, une fois, grâce au statut du dépôt.

**Où est le secret `whsec_` ?**
Le service `stripe-cli` fait `stripe listen --print-secret` et écrit le secret dans le volume `stripe_secrets`. L'API le relit à chaque webhook. On peut aussi poser `STRIPE_WEBHOOK_SECRET` dans `.env`.

**Et si Stripe n'est pas configuré ?**
Le conteneur `stripe-cli` s'arrête avec le code 0. Le bouton « dépôt de démonstration » crédite le grand livre et l'interface dit que ce n'est pas Stripe.

**Le 2FA sans téléphone ?**
La page Sécurité affiche la clé manuelle. Les comptes `demo@` et `admin@` n'ont pas le 2FA, pour ouvrir la démo préparée. Le parcours jury (inscription) passe par le QR code.

**Une vente peut-elle créer de la monnaie ?**
Non. On vérifie le solde crypto dans la transaction. Le test d'intégration tente une vente trop grosse et contrôle que le livre reste à zéro.

**C'est une vraie plateforme d'échange ?**
Non. Aucun actif n'est acheté chez Binance : Binance ne sert que de cours. Les cryptos n'existent que dans le livre. MiCA exigerait un agrément pour le faire en vrai.
