# ADR 0001: Stack

## Contexte

CoinLab doit tourner sur la machine du jury avec une seule commande, et chaque membre doit pouvoir expliquer le code. Le sujet laisse la stack libre, à justifier.

## Décision

- API en Node.js 22 et Express, en JavaScript (modules ESM), sans étape de compilation.
- Front React avec Vite et Tailwind.
- PostgreSQL 16.
- Tout est décrit dans `docker-compose.yml` : base, API, worker, front nginx, Mailpit, et Stripe CLI si une clé de test est présente.

## Conséquences

Le JavaScript se relit tel quel. Après une modification de `api/src`, `docker compose restart api` suffit grâce au volume monté. Le front de production est l'image nginx ; en local, `npm run dev` dans `web/` passe par le proxy Vite.

On n'a pas pris TypeScript : une modification en soutenance n'aurait pas dû dépendre d'une recompilation.
