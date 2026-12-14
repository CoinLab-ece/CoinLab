import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import { usePrices } from './market.jsx';
import { api } from './api.js';
import { Logo, PriceText, changeLabel } from './ui.jsx';

const LINKS = [
  ['/', 'Tableau de bord'],
  ['/marche', 'Marché'],
  ['/portefeuille', 'Portefeuille'],
  ['/depot', 'Dépôt'],
  ['/alertes', 'Alertes'],
];

export function Layout() {
  const { user, logout } = useAuth();
  const prices = usePrices();
  const navigate = useNavigate();
  const [notes, setNotes] = useState([]);
  const [openNotes, setOpenNotes] = useState(false);
  const [openMenu, setOpenMenu] = useState(false);
  const [toast, setToast] = useState(null);

  async function loadNotes() {
    const data = await api('/api/notifications');
    setNotes(data.notifications);
  }

  useEffect(() => {
    loadNotes().catch(() => {});
    const onNote = (event) => {
      setNotes((current) => [event.detail, ...current]);
      setToast(event.detail);
    };
    window.addEventListener('coinlab-notif', onNote);
    return () => window.removeEventListener('coinlab-notif', onNote);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  async function markRead() {
    await api('/api/notifications/read', { method: 'POST', body: {} });
    setNotes((current) =>
      current.map((note) => ({ ...note, readAt: note.readAt || new Date().toISOString() })),
    );
  }

  const unread = notes.filter((note) => !note.readAt).length;
  const links = user?.role === 'admin' ? [...LINKS, ['/admin', 'Back-office']] : LINKS;

  return (
    <div className="min-h-screen md:grid md:grid-cols-[240px_1fr]">
      <aside className="hidden border-r border-line bg-panel md:flex md:min-h-screen md:flex-col">
        <div className="px-5 py-6">
          <Logo />
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {links.map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `block rounded-xl px-3 py-2.5 text-sm ${isActive ? 'bg-ink font-medium text-gold' : 'text-mist hover:text-paper'}`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="pb-20 md:pb-0">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-ink/90 px-4 py-3 backdrop-blur md:px-8">
          <div className="md:hidden">
            <Logo compact />
          </div>
          <div className="hidden flex-1 items-center gap-4 overflow-auto lg:flex">
            {Object.entries(prices).map(([asset, row]) => {
              const change = changeLabel(row.changeBps);
              return (
                <span key={asset} className="flex items-center gap-2 text-sm">
                  <span className="text-mist">{asset}</span>
                  <PriceText cents={row.priceCents} className="font-medium" />
                  {change && (
                    <span className={change.up ? 'text-mint' : 'text-coral'}>{change.text}</span>
                  )}
                </span>
              );
            })}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <div className="relative">
              <button
                className="btn-ghost relative"
                type="button"
                onClick={() => {
                  setOpenNotes((value) => !value);
                  setOpenMenu(false);
                  markRead().catch(() => {});
                }}
              >
                Alertes
                {unread > 0 && (
                  <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-coral px-1 text-[11px] text-white">
                    {unread}
                  </span>
                )}
              </button>
              {openNotes && (
                <div className="absolute right-0 z-30 mt-2 w-80 rounded-2xl border border-line bg-panel p-3 shadow-card">
                  {notes.length === 0 && (
                    <p className="px-2 py-4 text-sm text-mist">Aucune notification.</p>
                  )}
                  <ul className="max-h-80 space-y-2 overflow-auto">
                    {notes.slice(0, 6).map((note) => (
                      <li key={note.id} className="rounded-xl bg-ink px-3 py-2">
                        <p className="text-sm font-medium">{note.title}</p>
                        <p className="mt-1 text-xs leading-5 text-mist">{note.body}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <div className="relative">
              <button
                type="button"
                className="btn-ghost max-w-[10rem] truncate"
                onClick={() => {
                  setOpenMenu((value) => !value);
                  setOpenNotes(false);
                }}
              >
                {user.displayName}
              </button>
              {openMenu && (
                <div className="absolute right-0 z-30 mt-2 w-56 rounded-2xl border border-line bg-panel p-2 shadow-card">
                  <p className="px-3 py-2 text-xs text-mist">{user.email}</p>
                  <NavLink
                    className="block rounded-lg px-3 py-2 text-sm hover:bg-ink"
                    to="/securite"
                    onClick={() => setOpenMenu(false)}
                  >
                    Sécurité
                  </NavLink>
                  <NavLink
                    className="block rounded-lg px-3 py-2 text-sm hover:bg-ink"
                    to="/kyc"
                    onClick={() => setOpenMenu(false)}
                  >
                    Identité
                  </NavLink>
                  <button
                    type="button"
                    className="block w-full rounded-lg px-3 py-2 text-left text-sm text-coral hover:bg-ink"
                    onClick={async () => {
                      await logout();
                      navigate('/accueil');
                    }}
                  >
                    Déconnexion
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="px-4 py-6 md:px-8">
          <Outlet />
        </main>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-panel md:hidden">
        {links.slice(0, 5).map(([to, label]) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `px-1 py-3 text-center text-[11px] ${isActive ? 'text-gold' : 'text-mist'}`
            }
          >
            {label.split(' ')[0]}
          </NavLink>
        ))}
      </nav>
      {toast && (
        <div className="fixed bottom-20 right-4 z-40 max-w-sm rounded-2xl border border-gold bg-panel p-4 shadow-card md:bottom-6">
          <p className="font-semibold text-gold">{toast.title}</p>
          <p className="mt-1 text-sm text-mist">{toast.body}</p>
        </div>
      )}
    </div>
  );
}
