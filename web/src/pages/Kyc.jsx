import { useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';

const EMPTY = {
  firstName: '',
  lastName: '',
  birthDate: '',
  addressLine: '',
  postcode: '',
  city: '',
  country: 'France',
  docType: 'cni',
  docNumber: '',
};

export function KycPage() {
  const { user, refresh } = useAuth();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(user?.kycStatus === 'pending');
  const step = user?.kycStatus === 'approved' ? 3 : sent || user?.kycStatus === 'pending' ? 2 : 1;

  function set(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event) {
    event.preventDefault();
    setError('');
    try {
      await api('/api/kyc', { method: 'POST', body: form });
      setSent(true);
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Vérification d'identité</h1>
        <p className="mt-2 text-sm text-mist">Étape {step} sur 3. Simulation : aucune pièce n'est envoyée à un vrai prestataire.</p>
      </div>
      <ol className="grid grid-cols-3 gap-2 text-xs">
        {['Identité', 'Document', 'Décision'].map((label, index) => (
          <li key={label} className={`rounded-xl border px-3 py-2 ${step > index ? 'border-gold text-gold' : 'border-line text-mist'}`}>{index + 1}. {label}</li>
        ))}
      </ol>
      {user?.kycStatus === 'approved' && (
        <section className="card"><p className="font-medium text-mint">Identité vérifiée. Vous pouvez acheter.</p></section>
      )}
      {user?.kycStatus !== 'approved' && (sent || user?.kycStatus === 'pending') && (
        <section className="card">
          <h2 className="font-semibold">Dossier envoyé</h2>
          <p className="mt-2 text-sm text-mist">Un administrateur doit valider la pièce simulée avant le premier achat.</p>
        </section>
      )}
      {user?.kycStatus !== 'approved' && !sent && user?.kycStatus !== 'pending' && (
        <form onSubmit={onSubmit} className="card space-y-4">
          <p className="text-sm text-mist">Les champs servent à la démo du back-office.</p>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Prénom" value={form.firstName} onChange={(v) => set('firstName', v)} />
            <Field label="Nom" value={form.lastName} onChange={(v) => set('lastName', v)} />
            <label className="block">
              <span className="label">Date de naissance</span>
              <input className="field" type="date" value={form.birthDate} onChange={(e) => set('birthDate', e.target.value)} required />
            </label>
            <label className="block">
              <span className="label">Document</span>
              <select className="field" value={form.docType} onChange={(e) => set('docType', e.target.value)}>
                <option value="cni">Carte d'identité</option>
                <option value="passeport">Passeport</option>
              </select>
            </label>
            <Field label="Numéro de document" value={form.docNumber} onChange={(v) => set('docNumber', v)} />
            <Field label="Adresse" value={form.addressLine} onChange={(v) => set('addressLine', v)} />
            <Field label="Code postal" value={form.postcode} onChange={(v) => set('postcode', v)} />
            <Field label="Ville" value={form.city} onChange={(v) => set('city', v)} />
            <Field label="Pays" value={form.country} onChange={(v) => set('country', v)} />
          </div>
          {error && <p className="text-sm text-coral">{error}</p>}
          <button className="btn-primary" type="submit">Envoyer le dossier</button>
        </form>
      )}
    </div>
  );
}

function Field({ label, value, onChange }) {
  const id = label;
  return (
    <label className="block" htmlFor={id}>
      <span className="label">{label}</span>
      <input id={id} className="field" value={value} onChange={(e) => onChange(e.target.value)} required />
    </label>
  );
}
