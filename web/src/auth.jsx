import { createContext, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined);

  async function refresh() {
    try {
      const data = await api('/api/me');
      setUser(data.user);
    } catch {
      setUser(null);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function logout() {
    await api('/api/auth/logout', { method: 'POST', body: {} });
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, setUser, refresh, logout, loading: user === undefined }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
