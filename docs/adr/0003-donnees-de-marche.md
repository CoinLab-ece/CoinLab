# ADR 0003: Cours

## Contexte

Il faut un cours réel, un historique en chandeliers, et une démo qui ne tombe pas si l'API publique limite les appels.

## Décision

Pour chaque actif, l'API interroge d'abord le ticker public Binance (`BTCEUR`, `ETHEUR`, `SOLEUR`), puis CoinGecko si Binance ne répond pas. Le résultat est converti tout de suite en centimes et gardé en mémoire et dans `price_cache`.

Si les deux sources échouent, on garde le dernier cours, sinon les valeurs de secours insérées au seed (BTC 85 000 €, ETH 3 200 €, SOL 180 €).

Les chandeliers viennent de Binance (`/api/v3/klines`), puis de l'OHLC CoinGecko si Binance répond 451 ou coupe. En dernier recours on fabrique une série déterministe autour du dernier cours (`source: simule`). Le cache mémoire dure 5 minutes.

Le front reçoit les cours par WebSocket (`/ws`), avec un repli HTTP `GET /api/market/prices`.

## Conséquences

Le graphique `lightweight-charts` n'accepte que des nombres : la conversion centimes → euros est faite à l'affichage seulement. Le grand livre ne voit jamais ces flottants.
