export const ASSETS = {
  EUR: { code: 'EUR', name: 'Euro', decimals: 2, fiat: true },
  BTC: {
    code: 'BTC',
    name: 'Bitcoin',
    decimals: 8,
    fiat: false,
    coingeckoId: 'bitcoin',
    binance: 'BTCEUR',
  },
  ETH: {
    code: 'ETH',
    name: 'Ethereum',
    decimals: 8,
    fiat: false,
    coingeckoId: 'ethereum',
    binance: 'ETHEUR',
  },
  SOL: {
    code: 'SOL',
    name: 'Solana',
    decimals: 8,
    fiat: false,
    coingeckoId: 'solana',
    binance: 'SOLEUR',
  },
};

export const CRYPTO_CODES = ['BTC', 'ETH', 'SOL'];

export const FALLBACK_CENTS = {
  BTC: 8500000n,
  ETH: 320000n,
  SOL: 18000n,
};
