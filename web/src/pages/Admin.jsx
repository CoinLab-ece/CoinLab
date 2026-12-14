import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { formatCrypto, formatEur } from '../format.js';
import { Badge, Empty, Skeleton } from '../ui.jsx';

function txLabel(row) {
  if (row.type === 'deposit') return 'Dépôt EUR';
  if (row.type === 'buy') return `Achat ${row.asset}`;
  if (row.type === 'sell') return `Vente ${row.asset}`;
  return row.type;
}

function kycTone(status) {
  if (status === 'approved') return 'ok';
  if (status === 'pending') return 'warn';
  if (status === 'rejected') return 'down';
  return 'neutral';
}

export function AdminPage() {
  const { user } = useAuth();
  const [users, setUsers] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [ledger, setLedger] = useState(null);
  const [error, setError] = useState('');

  async function load() {
    const [userData, txData, ledgerData] = await Promise.all([
      api('/api/admin/users'),
      api('/api/admin/transactions'),
      api('/api/admin/ledger'),
    ]);
    setUsers(userData.users);
    setTransactions(txData.transactions);
    setLedger(ledgerData);
  }

  useEffect(() => {
    if (user?.role !== 'admin') return;
    load().catch((err) => setError(err.message));
  }, [user]);

  if (user?.role !== 'admin') {
    return <p className="text-mist">Cette page est réservée aux administrateurs.</p>;
  }

  async function act(path) {
    setError('');
    try {
      await api(path, { method: 'POST', body: {} });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  const pending = (users || []).filter((row) => row.kycStatus === 'pending').length;
  const frozen = (users || []).filter((row) => row.frozen).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Back-office</h1>
        {ledger && (
          <span className={`rounded-full px-3 py-1 text-sm font-medium ${ledger.balanced ? 'bg-mint text-ink' : 'bg-coral text-white'}`}>
            {ledger.balanced ? 'Grand livre équilibré' : 'Grand livre déséquilibré'}
          </span>
        )}
      </div>
      {error && <p className="text-coral">{error}</p>}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Utilisateurs" value={users ? String(users.length) : '…'} />
        <Stat label="KYC en attente" value={users ? String(pending) : '…'} />
        <Stat label="Comptes gelés" value={users ? String(frozen) : '…'} />
        <Stat label="Transactions" value={users ? String(transactions.length) : '…'} />
      </section>
      <section className="card overflow-auto">
        <h2 className="mb-3 font-semibold">Utilisateurs</h2>
        {!users ? <Skeleton className="h-40 w-full" /> : (
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="text-mist">
              <tr><th className="py-2 font-medium">Nom</th><th className="font-medium">Email</th><th className="font-medium">Rôle</th><th className="font-medium">KYC</th><th className="font-medium">Gel</th><th /></tr>
            </thead>
            <tbody>
              {users.map((row) => (
                <tr key={row.id} className="border-t border-line">
                  <td className="py-3 font-medium">{row.displayName}</td>
                  <td className="text-mist">{row.email}</td>
                  <td><Badge>{row.role}</Badge></td>
                  <td><Badge tone={kycTone(row.kycStatus)}>{row.kycStatus}</Badge></td>
                  <td>{row.frozen ? <Badge tone="down">gelé</Badge> : <Badge tone="ok">actif</Badge>}</td>
                  <td className="space-x-2 py-3 text-right">
                    {row.kycStatus === 'pending' && (
                      <>
                        <button type="button" className="btn-primary" onClick={() => act(`/api/admin/kyc/${row.id}/approve`)}>Valider</button>
                        <button type="button" className="btn-ghost" onClick={() => act(`/api/admin/kyc/${row.id}/reject`)}>Refuser</button>
                      </>
                    )}
                    {row.role !== 'admin' && (
                      <button type="button" className="btn-ghost" onClick={() => act(`/api/admin/users/${row.id}/${row.frozen ? 'unfreeze' : 'freeze'}`)}>
                        {row.frozen ? 'Dégeler' : 'Geler'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section className="card overflow-auto">
        <h2 className="mb-3 font-semibold">Transactions</h2>
        {transactions.length === 0 ? <Empty title="Aucune transaction" text="Les dépôts et les ordres s'afficheront ici." /> : (
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-mist"><tr><th className="py-2 font-medium">Date</th><th className="font-medium">Utilisateur</th><th className="font-medium">Type</th><th className="font-medium">Montant</th></tr></thead>
            <tbody>
              {transactions.map((row) => (
                <tr key={`${row.type}-${row.id}`} className="border-t border-line">
                  <td className="py-3 text-mist">{new Date(row.createdAt).toLocaleString('fr-FR')}</td>
                  <td>{row.email}</td>
                  <td>{txLabel(row)}</td>
                  <td className="tabular">{row.type === 'deposit' ? formatEur(row.amountCents) : formatCrypto(row.cryptoAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <article className="card">
      <p className="text-xs uppercase tracking-wide text-mist">{label}</p>
      <p className="tabular mt-2 text-2xl font-semibold">{value}</p>
    </article>
  );
}
