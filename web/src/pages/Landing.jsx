import { Link } from 'react-router-dom';
import { Logo, PriceText, changeLabel, AssetIcon } from '../ui.jsx';
import { usePrices } from '../market.jsx';

export function LandingPage() {
  const prices = usePrices();
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <div className="flex gap-2">
          <Link className="btn-ghost" to="/connexion">Connexion</Link>
          <Link className="btn-primary" to="/inscription">Créer un compte</Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 pb-16 pt-8 md:pt-16">
        <p className="mb-4 inline-flex rounded-full border border-line bg-panel px-3 py-1 text-xs text-mist">
          Environnement de simulation · aucun argent réel
        </p>
        <h1 className="max-w-3xl text-4xl font-semibold tracking-tight md:text-6xl">
          Entraînez-vous à l'échange, au cours du marché.
        </h1>
        <p className="mt-5 max-w-xl text-lg text-mist">
          Déposez des euros de test, achetez Bitcoin, Ethereum ou Solana, et suivez votre plus-value en direct.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link className="btn-primary px-5 py-3" to="/inscription">Ouvrir un compte</Link>
          <Link className="btn-ghost px-5 py-3" to="/connexion">J'ai déjà un compte</Link>
        </div>
        <div className="mt-12 grid gap-3 md:grid-cols-3">
          {['BTC', 'ETH', 'SOL'].map((asset) => {
            const row = prices[asset];
            const change = changeLabel(row?.changeBps);
            return (
              <article key={asset} className="card flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <AssetIcon asset={asset} />
                  <div>
                    <p className="font-semibold">{asset}</p>
                    <p className="text-xs text-mist">{row?.source || 'cours en direct'}</p>
                  </div>
                </div>
                <div className="text-right">
                  <PriceText cents={row?.priceCents} className="text-lg font-semibold" />
                  {change && <p className={`text-sm ${change.up ? 'text-mint' : 'text-coral'}`}>{change.text} · 24 h</p>}
                </div>
              </article>
            );
          })}
        </div>
        <section className="mt-14 grid gap-4 md:grid-cols-3">
          {[
            ['Cours garanti', 'Le prix, les frais et le montant sont figés dix secondes avant l\'ordre.'],
            ['Grand livre', 'Chaque euro et chaque crypto sont des entiers. Débits et crédits s\'équilibrent.'],
            ['Alertes', 'Un seuil, une notification dans l\'application, un email dans la boîte de démo.'],
          ].map(([title, text]) => (
            <article key={title} className="rounded-2xl border border-line bg-panel/60 p-5">
              <h2 className="font-semibold">{title}</h2>
              <p className="mt-2 text-sm leading-6 text-mist">{text}</p>
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}
