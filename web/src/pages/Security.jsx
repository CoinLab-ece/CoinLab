import { useState } from 'react';
import { useAuth } from '../auth.jsx';
import { api } from '../api.js';

export function SecurityPage() {
  const { user, refresh } = useAuth();
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const step = user?.totpEnabled || done ? 3 : setup ? 2 : 1;

  async function start() {
    setError('');
    try {
      setSetup(await api('/api/totp/setup', { method: 'POST', body: {} }));
    } catch (err) {
      setError(err.message);
    }
  }

  async function confirm(event) {
    event.preventDefault();
    setError('');
    try {
      await api('/api/totp/confirm', { method: 'POST', body: { code } });
      setDone(true);
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Double authentification</h1>
        <p className="mt-2 text-sm text-mist">Étape {step} sur 3. Sans ce code, les dépôts et les ordres restent bloqués.</p>
      </div>
      <ol className="grid grid-cols-3 gap-2 text-xs">
        {['Compte', 'QR code', 'Code'].map((label, index) => (
          <li key={label} className={`rounded-xl border px-3 py-2 ${step > index ? 'border-gold text-gold' : 'border-line text-mist'}`}>{index + 1}. {label}</li>
        ))}
      </ol>
      {step === 3 ? (
        <div className="card">
          <p className="font-medium text-mint">Activée. Les dépôts et les ordres sont maintenant autorisés.</p>
        </div>
      ) : (
        <div className="card space-y-4">
          <p className="text-sm text-mist">
            Scannez le QR code avec une application (Google Authenticator, Aegis, 1Password) puis saisissez le code à 6 chiffres.
          </p>
          {!setup && <button className="btn-primary" type="button" onClick={start}>Générer le QR code</button>}
          {setup && (
            <form onSubmit={confirm} className="space-y-4">
              <img src={setup.qrDataUrl} alt="QR code TOTP CoinLab" className="h-48 w-48 rounded-2xl bg-white p-2" />
              <p className="text-sm text-mist">Clé manuelle : <span className="tabular text-paper">{setup.secret}</span></p>
              <label className="label" htmlFor="code">Code</label>
              <input id="code" className="field tabular text-center text-2xl tracking-[0.4em]" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} required />
              <button className="btn-primary" type="submit">Confirmer</button>
            </form>
          )}
          {error && <p className="text-sm text-coral">{error}</p>}
        </div>
      )}
    </section>
  );
}
