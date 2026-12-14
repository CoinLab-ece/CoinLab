import { Link } from 'react-router-dom';
import { Logo } from '../ui.jsx';

export function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="hidden flex-col justify-between border-r border-line bg-panel p-10 lg:flex">
        <Logo />
        <div>
          <p className="text-3xl font-semibold tracking-tight">Le marché, sans l'argent réel.</p>
          <p className="mt-3 max-w-sm text-mist">BTC, ETH et SOL au cours public. Les euros viennent de Stripe en mode test.</p>
        </div>
        <p className="text-xs text-mist">CoinLab · projet ECE · simulation</p>
      </aside>
      <div className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden"><Logo /></div>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-2 text-sm text-mist">{subtitle}</p>
          <div className="mt-6">{children}</div>
          <p className="mt-6 text-sm text-mist">{footer} <Link className="text-gold" to="/accueil">Retour à l'accueil</Link></p>
        </div>
      </div>
    </div>
  );
}
