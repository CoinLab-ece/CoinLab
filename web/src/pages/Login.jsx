import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { AuthLayout } from './AuthLayout.jsx';

export function LoginPage() {
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [challengeToken, setChallengeToken] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  async function onSubmit(event) {
    event.preventDefault();
    setError('');
    try {
      if (!challengeToken) {
        const data = await api('/api/auth/login', { method: 'POST', body: { email, password } });
        if (data.totpRequired) {
          setChallengeToken(data.challengeToken);
          return;
        }
        setUser(data.user);
      } else {
        const data = await api('/api/auth/totp', { method: 'POST', body: { challengeToken, code } });
        setUser(data.user);
      }
      navigate('/');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <AuthLayout
      title={challengeToken ? 'Code de vérification' : 'Connexion'}
      subtitle={challengeToken ? 'Saisissez les 6 chiffres de votre application.' : 'Plateforme d\'entraînement. Rien ici n\'est un vrai ordre de marché.'}
      footer={<Link className="text-gold" to="/inscription">Créer un compte</Link>}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        {!challengeToken ? (
          <>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" className="field" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <label className="label" htmlFor="password">Mot de passe</label>
            <input id="password" className="field" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </>
        ) : (
          <>
            <label className="label" htmlFor="code">Code à 6 chiffres</label>
            <input id="code" className="field tabular text-center text-2xl tracking-[0.4em]" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} required />
          </>
        )}
        {error && <p className="text-sm text-coral">{error}</p>}
        <button className="btn-primary w-full" type="submit">{challengeToken ? 'Valider le code' : 'Se connecter'}</button>
      </form>
    </AuthLayout>
  );
}
