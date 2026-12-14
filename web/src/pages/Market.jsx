import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { usePrices } from '../market.jsx';
import { formatCrypto, formatEur, minorToInput } from '../format.js';
import { CandleChart } from '../Chart.jsx';
import { AssetIcon, Badge, CountdownRing, PriceText, Skeleton, changeLabel } from '../ui.jsx';

const ASSETS = ['BTC', 'ETH', 'SOL'];

export function MarketPage() {
  const { user } = useAuth();
  const prices = usePrices();
  const [asset, setAsset] = useState('BTC');
  const [interval, setInterval] = useState('1h');
  const [candles, setCandles] = useState(null);
  const [wallet, setWallet] = useState(null);
  const [side, setSide] = useState('buy');
  const [amount, setAmount] = useState('100.00');
  const [quote, setQuote] = useState(null);
  const [left, setLeft] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let stop = false;
    setCandles(null);
    api(`/api/market/candles?asset=${asset}&interval=${interval}`)
      .then((data) => { if (!stop) setCandles(data); })
      .catch((err) => setError(err.message));
    return () => { stop = true; };
  }, [asset, interval]);

  useEffect(() => {
    api('/api/portfolio').then(setWallet).catch(() => {});
  }, [message]);

  useEffect(() => {
    if (!quote) return undefined;
    const timer = setInterval(() => {
      const ms = new Date(quote.expiresAt).getTime() - Date.now();
      setLeft(Math.max(0, Math.ceil(ms / 1000)));
    }, 200);
    return () => clearInterval(timer);
  }, [quote]);

  const price = prices[asset];
  const change = changeLabel(price?.changeBps);
  const blocked = side === 'buy'
    ? !user.totpEnabled || user.kycStatus !== 'approved' || user.frozen
    : !user.totpEnabled || user.frozen;

  function fillRatio(ratio) {
    if (!wallet) return;
    if (side === 'buy') {
      const eur = wallet.balances.find((row) => row.asset === 'EUR')?.amount || '0';
      setAmount(minorToInput(((BigInt(eur) * BigInt(ratio)) / 100n).toString(), 2));
      return;
    }
    const qty = wallet.positions.find((row) => row.asset === asset)?.amount || '0';
    setAmount(minorToInput(((BigInt(qty) * BigInt(ratio)) / 100n).toString(), 8));
  }

  async function lockQuote(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    setQuote(null);
    try {
      const data = await api('/api/quotes', { method: 'POST', body: { side, asset, amount } });
      setQuote(data.quote);
    } catch (err) {
      setError(err.message);
    }
  }

  async function confirm() {
    setError('');
    try {
      const data = await api('/api/orders', { method: 'POST', body: { quoteId: quote.id } });
      setMessage(data.trade.side === 'buy'
        ? `Achat exécuté : ${formatCrypto(data.trade.cryptoAmount)} ${asset}`
        : `Vente exécutée : ${formatEur(data.trade.netEur)} nets`);
      setQuote(null);
    } catch (err) {
      setError(err.message);
      if (err.code === 'QUOTE_EXPIRED') setQuote(null);
    }
  }

  const available = side === 'buy'
    ? formatEur(wallet?.balances?.find((row) => row.asset === 'EUR')?.amount || '0')
    : `${formatCrypto(wallet?.positions?.find((row) => row.asset === asset)?.amount || '0')} ${asset}`;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <section className="card">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {ASSETS.map((code) => (
            <button key={code} type="button" className={code === asset ? 'btn-primary' : 'btn-ghost'} onClick={() => { setAsset(code); setQuote(null); }}>
              <AssetIcon asset={code} size="sm" /> {code}
            </button>
          ))}
          <div className="ml-auto flex gap-2">
            {[['15m', '15 min'], ['1h', '1 h'], ['1d', '1 j']].map(([value, label]) => (
              <button key={value} type="button" className={value === interval ? 'btn-primary' : 'btn-ghost'} onClick={() => setInterval(value)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <PriceText cents={price?.priceCents} className="text-4xl font-semibold" />
            <p className="mt-1 text-sm text-mist">
              Source : {price?.source || 'en attente'}
              {candles ? `. Chandeliers ${candles.source}.` : ''}
            </p>
          </div>
          {change && <Badge tone={change.up ? 'up' : 'down'}>{change.text} sur 24 h</Badge>}
        </div>
        {candles ? <CandleChart candles={candles.candles} /> : <Skeleton className="h-[360px] w-full" />}
      </section>

      <form onSubmit={lockQuote} className="card h-fit space-y-4">
        <h2 className="text-lg font-semibold">Ordre au marché</h2>
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-ink p-1">
          <button type="button" className={side === 'buy' ? 'btn-buy' : 'btn text-mist'} onClick={() => { setSide('buy'); setAmount('100.00'); setQuote(null); }}>Acheter</button>
          <button type="button" className={side === 'sell' ? 'btn-sell' : 'btn text-mist'} onClick={() => { setSide('sell'); setAmount('0.001'); setQuote(null); }}>Vendre</button>
        </div>
        <div className="flex items-center justify-between text-xs text-mist">
          <span>Disponible</span>
          <span className="tabular text-paper">{available}</span>
        </div>
        <label className="label" htmlFor="amount">{side === 'buy' ? 'Montant en euros' : `Quantité de ${asset}`}</label>
        <input id="amount" className="field tabular text-lg" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        <div className="flex gap-2">
          {[25, 50, 100].map((ratio) => (
            <button key={ratio} type="button" className="btn-ghost flex-1 px-2 py-1.5 text-xs" onClick={() => fillRatio(ratio)}>{ratio} %</button>
          ))}
        </div>
        <p className="text-xs text-mist">Frais 1 %. Le cours est verrouillé 10 secondes.</p>
        {blocked && (
          <p className="text-sm text-mist">
            {user.frozen && 'Compte gelé. '}
            {!user.totpEnabled && <Link className="text-gold" to="/securite">Activez le 2FA. </Link>}
            {side === 'buy' && user.kycStatus !== 'approved' && <Link className="text-gold" to="/kyc">KYC requis.</Link>}
          </p>
        )}
        {quote && (
          <div className="space-y-2 rounded-xl border border-line bg-ink p-3 text-sm">
            <div className="flex items-center justify-between">
              <p className="font-medium">Cours garanti</p>
              <CountdownRing left={left} />
            </div>
            <Row label="Cours" value={formatEur(quote.priceCents)} />
            <Row label={side === 'buy' ? 'Débit' : 'Brut'} value={formatEur(quote.cashEur)} />
            <Row label="Frais" value={formatEur(quote.feeEur)} />
            <Row label={side === 'buy' ? 'Crypto' : 'Net reçu'} value={side === 'buy' ? `${formatCrypto(quote.cryptoAmount)} ${asset}` : formatEur(quote.netEur)} />
          </div>
        )}
        {error && <p className="text-sm text-coral">{error}</p>}
        {message && <p className="text-sm text-mint">{message}</p>}
        {!quote && <button className="btn-primary w-full" type="submit" disabled={blocked}>Obtenir un cours garanti</button>}
        {quote && <button className={side === 'sell' ? 'btn-sell w-full' : 'btn-buy w-full'} type="button" disabled={left === 0 || blocked} onClick={confirm}>Confirmer l'ordre</button>}
      </form>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <p className="flex justify-between gap-3">
      <span className="text-mist">{label}</span>
      <span className="tabular">{value}</span>
    </p>
  );
}
