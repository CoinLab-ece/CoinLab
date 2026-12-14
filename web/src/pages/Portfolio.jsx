import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { usePrices } from '../market.jsx';
import { formatCrypto, formatEur, pnlClass } from '../format.js';
import { AssetIcon, Badge, Empty, Skeleton } from '../ui.jsx';

export function PortfolioPage() {
  const prices = usePrices();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/api/portfolio').then(setData).catch((err) => setError(err.message));
  }, [prices]);

  if (error) return <p className="text-coral">{error}</p>;
  if (!data) return <Skeleton className="h-64 w-full" />;

  const held = data.positions.filter((row) => BigInt(row.amount) > 0n);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Portefeuille</h1>
      <section className="grid gap-4 md:grid-cols-3">
        <article className="card"><p className="text-xs uppercase tracking-wide text-mist">Valeur</p><p className="tabular mt-2 text-2xl font-semibold">{formatEur(data.totalValueCents)}</p></article>
        <article className="card"><p className="text-xs uppercase tracking-wide text-mist">Latente</p><p className={`tabular mt-2 text-2xl font-semibold ${pnlClass(data.unrealisedCents)}`}>{formatEur(data.unrealisedCents, { signed: true })}</p></article>
        <article className="card"><p className="text-xs uppercase tracking-wide text-mist">Réalisée</p><p className={`tabular mt-2 text-2xl font-semibold ${pnlClass(data.realisedCents)}`}>{formatEur(data.realisedCents, { signed: true })}</p></article>
      </section>
      <section className="card overflow-auto">
        <h2 className="mb-3 font-semibold">Positions</h2>
        {held.length === 0 ? <Empty title="Aucune crypto" text="Achetez du BTC, de l'ETH ou du SOL depuis le marché." /> : (
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-mist">
              <tr>
                <th className="py-2 font-medium">Actif</th>
                <th className="font-medium">Quantité</th>
                <th className="font-medium">Prix moyen</th>
                <th className="font-medium">Valeur</th>
                <th className="font-medium">Latente</th>
              </tr>
            </thead>
            <tbody>
              {data.positions.map((row) => (
                <tr key={row.asset} className="border-t border-line">
                  <td className="py-3">
                    <span className="flex items-center gap-2 font-medium"><AssetIcon asset={row.asset} size="sm" />{row.asset}</span>
                  </td>
                  <td className="tabular">{formatCrypto(row.amount)}</td>
                  <td className="tabular">{formatEur(row.avgPriceCents)}</td>
                  <td className="tabular">{formatEur(row.valueCents)}</td>
                  <td className={`tabular ${pnlClass(row.unrealisedCents)}`}>{formatEur(row.unrealisedCents, { signed: true })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section className="card overflow-auto">
        <h2 className="mb-3 font-semibold">Historique</h2>
        {data.history.length === 0 ? <Empty title="Pas encore de mouvement" text="Un dépôt ou un ordre apparaîtra ici." /> : (
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-mist"><tr><th className="py-2 font-medium">Date</th><th className="font-medium">Type</th><th className="font-medium">Détail</th></tr></thead>
            <tbody>
              {data.history.map((row) => (
                <tr key={row.id} className="border-t border-line">
                  <td className="py-3 text-mist">{new Date(row.createdAt).toLocaleString('fr-FR')}</td>
                  <td><Badge tone={row.type === 'sell' ? 'down' : row.type === 'buy' ? 'up' : 'warn'}>{label(row)}</Badge></td>
                  <td className="tabular">{detail(row)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function label(row) {
  if (row.type === 'deposit') return row.provider === 'stripe' ? 'Dépôt Stripe' : 'Dépôt';
  if (row.type === 'buy') return `Achat ${row.asset}`;
  return `Vente ${row.asset}`;
}

function detail(row) {
  if (row.type === 'deposit') return formatEur(row.amountCents);
  if (row.type === 'buy') return `${formatCrypto(row.cryptoAmount)} pour ${formatEur(row.cashEur)}`;
  return `${formatCrypto(row.cryptoAmount)}, net ${formatEur(row.netEur)}`;
}
