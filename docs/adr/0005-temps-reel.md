# ADR 0005: Temps réel

## Contexte

Les cours et les alertes doivent arriver sans recharger la page. Le sujet demande un WebSocket ou du SSE, et une tâche de fond.

## Décision

- WebSocket sur `/ws`, même processus que l'API. À la connexion on envoie les cours, puis à chaque rafraîchissement (15 s).
- Les alertes sont dans un second processus (`src/worker.js`) pour que l'arrêt du poll de marché ne soit pas le même code que l'envoi d'emails. Il lit `price_cache`, passe les seuils, insère une notification et fait `NOTIFY coinlab_events`.
- L'API écoute ce canal Postgres et pousse la notification au WebSocket de l'utilisateur. L'email part vers Mailpit (SMTP 1025, interface 8025).
- Le front recharge aussi les notifications au chargement : si le WebSocket décroche, l'alerte reste visible.

## Conséquences

Le worker et l'API partagent la base, pas la mémoire. C'est le point à montrer si on demande « comment le worker parle au front ».
