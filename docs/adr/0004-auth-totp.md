# ADR 0004: Session et TOTP

## Contexte

Il faut une session sûre, un 2FA TOTP, et un KYC simulé avant le premier achat. Deux rôles : utilisateur et admin.

## Décision

- Mot de passe hashé avec bcrypt (coût 10).
- Session : jeton aléatoire de 32 octets, seul son SHA-256 est en base. Le navigateur le reçoit dans un cookie `coinlab_session` `HttpOnly`, `SameSite=Lax`.
- Si le 2FA est actif, le login ne pose pas le cookie. Il renvoie un défi à usage court. Le code est vérifié avec otplib.
- Le secret TOTP est en base. En production il faudrait le chiffrer au repos ; on le documente comme suite, on ne fait pas un chiffrement maison.
- Les requêtes qui modifient l'état refusent une en-tête `Origin` inconnue (CSRF). Les appels sans `Origin` (curl, webhook) passent.
- Le KYC est un formulaire. Le statut `approved` est posé par l'admin. L'achat le vérifie. Le gel bloque dépôts et ordres, y compris dans la transaction SQL (`FOR UPDATE` sur l'utilisateur).

## Conséquences

Déconnexion = suppression de la ligne de session, le cookie ne suffit plus. Un compte admin ne peut pas être gelé, pour ne pas se bloquer pendant la démo.
