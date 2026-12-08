import { createContext, useContext, useState, type ReactNode } from 'react';
import { authRequest, type User, type AuthResponse } from './api';

type AuthState = {
  user: User | null;
  token: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthState | null>(null);

function loadSaved(): AuthResponse | null {
  try {
    const raw = localStorage.getItem('auth');
    return raw ? (JSON.parse(raw) as AuthResponse) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<AuthResponse | null>(() => loadSaved());

  const save = (data: AuthResponse) => {
    setAuth(data);
    localStorage.setItem('auth', JSON.stringify(data));
  };

  const login = async (email: string, password: string) => {
    save(await authRequest('login', { email, password }));
  };

  const register = async (name: string, email: string, password: string) => {
    save(await authRequest('register', { name, email, password }));
  };

  const logout = () => {
    setAuth(null);
    localStorage.removeItem('auth');
  };

  return (
    <AuthContext.Provider
      value={{ user: auth?.user ?? null, token: auth?.token ?? null, login, register, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}