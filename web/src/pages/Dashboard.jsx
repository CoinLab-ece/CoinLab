import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { usePrices } from '../market.jsx';
import { formatCrypto, formatEur, pnlClass } from '../format.js';
import { AssetIcon, Badge, Donut, PriceText, Skeleton, Sparkline, changeLabel } from '../ui.jsx';

const COLORS = { EUR: '#f0b90b', BTC: '#f7931a', ETH: '#8c8cff', SOL: '#14f195' };

export function DashboardPage() {
  const { user } = useAuth();
  const prices = usePrices();
  const [data, setData] = useState(null);
  const [series, setSeries] = useState({});
  const [error, setError] = useState('');

  useEffect(() => {
    let stop = false;
    api('/api/portfolio')
      .then((portfolio) => { if (!stop) setData(portfolio); })
      .catch((err) => setError(err.message));
    return () => { stop = true; };
  }, [prices]);

  useEffect(() => {
    Promise.all(['BTC', 'ETH', 'SOL'].map(async (asset) => {
      const candles = await api(`/api/market/candles?asset=${asset}&interval=1h`);
      return [asset, candles.candles.map((candle) => candle.close)];
    })).then((rows) => setSeries(Object.fromEntries(rows))).catch(() => {});
  }, []);

  if (error) return <p className="text-coral">{error}</p>;
  if (!data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-40 w-full" />
        <div className="grid gap-4 md:grid-cols-3"><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div>
      </div>
    );
  }

  const btcSeries = series.BTC || [];
  const btcUp = btcSeries.length < 2 || Number(btcSeries.at(-1)) >= Number(btcSeries[0]);

  return (
    <div className="space-y-6">
      <section className="card overflow-hidden">
        <p className="text-sm text-mist">Bonjour {user.displayName}</p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-xs uppercase tracking-wide text-mist">Valeur du portefeuille</p>
            <p className="tabular mt-1 text-4xl font-semibold tracking-tight md:text-5xl">{formatEur(data.totalValueCents)}</p>
            <p className={`mt-2 text-sm ${pnlClass(data.unrealisedCents)}`}>
              Latente {formatEur(data.unrealisedCents, { signed: true })}
              <span className="text-mist">. Réalisée {formatEur(data.realisedCents, { signed: true })}</span>
            </p>
          </div>
          <div className="w-full max-w-xs">
            <p className="mb-1 text-xs text-mist">Bitcoin, dernières heures</p>
            <Sparkline values={btcSeries} up={btcUp} />
          </div>
        </div>
      </section>

      <section className="grid gap-3 md:grid-cols-3">
        {['BTC', 'ETH', 'SOL'].map((asset) => {
          const row = prices[asset];
          const change = changeLabel(row?.changeBps);
          const values = series[asset] || [];
          const up = change ? change.up : true;
          return (
            <Link key={asset} to="/marche" className="card block transition hover:border-mist">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 font-semibold"><AssetIcon asset={asset} size="sm" />{asset}</span>
                {change ? <Badge tone={change.up ? 'up' : 'down'}>{change.text}</Badge> : <Badge>24 h</Badge>}
              </div>
              <PriceText cents={row?.priceCents} className="mt-3 block text-2xl font-semibold" />
              <Sparkline values={values} up={up} />
            </Link>
          );
        })}
      </section>

      <Checklist user={user} eur={data.balances.find((row) => row.asset === 'EUR')?.amount} />

      <section className="grid gap-4 lg:grid-cols-[1fr_280px]">
        <article className="card">
          <h2 className="mb-4 font-semibold">Soldes</h2>
          <ul className="space-y-3">
            {data.balances.map((row) => (
              <li key={row.asset} className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-3">
                  <AssetIcon asset={row.asset} size="sm" />
                  <span>
                    <span className="block font-medium">{row.name}</span>
                    <span className="text-xs text-mist">{row.asset}</span>
                  </span>
                </span>
                <span className="tabular text-right">
                  {row.asset === 'EUR' ? formatEur(row.amount) : `${formatCrypto(row.amount)} ${row.asset}`}
                  <span className="block text-sm text-mist">{formatEur(row.valueCents)}</span>
                </span>
              </li>
            ))}
          </ul>
        </article>
        <article className="card flex flex-col items-center">
          <h2 className="mb-4 self-start font-semibold">Répartition</h2>
          <Donut slices={data.balances.map((row) => ({ bps: row.allocationBps, color: COLORS[row.asset] }))} />
          <ul className="mt-4 w-full space-y-1 text-sm">
            {data.balances.map((row) => (
              <li key={row.asset} className="flex justify-between">
                <span className="text-mist">{row.asset}</span>
                <span className="tabular">{(Number(row.allocationBps) / 100).toFixed(1).replace('.', ',')} %</span>
              </li>
            ))}
          </ul>
        </article>
      </section>
    </div>
  );
}

function Checklist({ user, eur }) {
  const steps = [
    { ok: user.totpEnabled, label: 'Activer la double authentification', to: '/securite' },
    { ok: user.kycStatus === 'approved', label: "Faire valider l'identité simulée", to: '/kyc' },
    { ok: BigInt(eur || 0) > 0n, label: 'Déposer des euros', to: '/depot' },
  ];
  if (steps.every((step) => step.ok)) return null;
  return (
    <section className="card">
      <h2 className="font-semibold">Pour passer le premier ordre</h2>
      <ul className="mt-3 space-y-2">
        {steps.map((step) => (
          <li key={step.label} className="flex items-center justify-between gap-3 text-sm">
            <span className={step.ok ? 'text-mint' : ''}>{step.ok ? 'Fait' : 'À faire'}. {step.label}</span>
            {!step.ok && <Link className="text-gold" to={step.to}>Ouvrir</Link>}
          </li>
        ))}
      </ul>
    </section>
  );
}
