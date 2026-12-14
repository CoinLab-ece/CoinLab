import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { usePrices } from '../market.jsx';
import { formatEur, minorToInput } from '../format.js';
import { AssetIcon, Badge, Empty } from '../ui.jsx';

export function AlertsPage() {
  const prices = usePrices();
  const [alerts, setAlerts] = useState([]);
  const [asset, setAsset] = useState('BTC');
  const [direction, setDirection] = useState('above');
  const [threshold, setThreshold] = useState('');
  const [error, setError] = useState('');

  async function load() {
    const data = await api('/api/alerts');
    setAlerts(data.alerts);
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, []);

  function nearPrice() {
    const row = prices[asset];
    if (!row) return;
    const cents = BigInt(row.priceCents);
    const next = direction === 'above' ? cents - 100n : cents + 100n;
    setThreshold(minorToInput(next > 0n ? next : cents, 2));
  }

  async function create(event) {
    event.preventDefault();
    setError('');
    try {
      await api('/api/alerts', { method: 'POST', body: { asset, direction, threshold } });
      setThreshold('');
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function remove(id) {
    await api(`/api/alerts/${id}`, { method: 'DELETE' });
    await load();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form onSubmit={create} className="card space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">Alerte de prix</h1>
        <p className="text-sm text-mist">
          Le worker vérifie les cours toutes les 10 secondes. Pour la démo, choisissez « au-dessus » et un seuil juste sous le cours actuel. L'alerte part tout de suite.
        </p>
        <label className="label" htmlFor="asset">Actif</label>
        <select id="asset" className="field" value={asset} onChange={(e) => setAsset(e.target.value)}>
          <option>BTC</option>
          <option>ETH</option>
          <option>SOL</option>
        </select>
        <label className="label" htmlFor="direction">Condition</label>
        <select id="direction" className="field" value={direction} onChange={(e) => setDirection(e.target.value)}>
          <option value="above">Au-dessus de</option>
          <option value="below">En dessous de</option>
        </select>
        <label className="label" htmlFor="threshold">Seuil en euros</label>
        <input id="threshold" className="field tabular" value={threshold} onChange={(e) => setThreshold(e.target.value)} placeholder={prices[asset] ? minorToInput(prices[asset].priceCents, 2) : '85000'} required />
        <button type="button" className="btn-ghost" onClick={nearPrice}>Pré-remplir juste à côté du cours</button>
        {error && <p className="text-sm text-coral">{error}</p>}
        <button className="btn-primary" type="submit">Créer l'alerte</button>
      </form>
      <section className="card">
        <h2 className="mb-3 font-semibold">Mes alertes</h2>
        {alerts.length === 0 ? <Empty title="Aucune alerte" text="Choisissez un actif et un seuil." /> : (
          <ul className="space-y-3">
            {alerts.map((alert) => (
              <li key={alert.id} className="flex items-center justify-between gap-3 border-b border-line py-3 text-sm">
                <span className="flex items-center gap-3">
                  <AssetIcon asset={alert.asset} size="sm" />
                  <span>
                    {alert.asset} {alert.direction === 'above' ? 'au-dessus de' : 'en dessous de'} {formatEur(alert.thresholdCents)}
                    <span className="mt-1 block"><Badge tone={alert.triggeredAt ? 'ok' : 'warn'}>{alert.triggeredAt ? 'Déclenchée' : 'Active'}</Badge></span>
                  </span>
                </span>
                {!alert.triggeredAt && (
                  <button type="button" className="btn-ghost" onClick={() => remove(alert.id)}>Supprimer</button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
