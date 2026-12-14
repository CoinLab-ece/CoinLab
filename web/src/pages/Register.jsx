import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { AuthLayout } from './AuthLayout.jsx';

export function RegisterPage() {
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const [form, setForm] = useState({ displayName: '', email: '', password: '' });
  const [error, setError] = useState('');

  function set(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event) {
    event.preventDefault();
    setError('');
    try {
      const data = await api('/api/auth/register', { method: 'POST', body: form });
      setUser(data.user);
      navigate('/securite');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <AuthLayout
      title="Créer un compte"
      subtitle="Trois étapes ensuite : double authentification, identité simulée, premier dépôt."
      footer={<Link className="text-gold" to="/connexion">Déjà inscrit ? Connexion</Link>}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <label className="label" htmlFor="name">Nom affiché</label>
        <input id="name" className="field" value={form.displayName} onChange={(e) => set('displayName', e.target.value)} required />
        <label className="label" htmlFor="email">Email</label>
        <input id="email" className="field" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} required />
        <label className="label" htmlFor="password">Mot de passe</label>
        <input id="password" className="field" type="password" value={form.password} onChange={(e) => set('password', e.target.value)} required />
        <p className="text-xs text-mist">8 caractères minimum, avec une lettre et un chiffre.</p>
        {error && <p className="text-sm text-coral">{error}</p>}
        <button className="btn-primary w-full" type="submit">Créer le compte</button>
      </form>
    </AuthLayout>
  );
}
