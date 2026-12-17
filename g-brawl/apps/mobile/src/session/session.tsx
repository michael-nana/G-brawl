import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { login as loginRequest, register as registerRequest, setAuthTokens, setTokenChangeListener, type AuthResponse, type SessionUser } from '@/src/api';

const TOKEN_KEY = 'gbrawl.access-token';
const REFRESH_TOKEN_KEY = 'gbrawl.refresh-token';
const USER_KEY = 'gbrawl.user';
type SessionContextValue = {
  hydrated: boolean; token: string | null; user: SessionUser | null;
  signIn(email: string, password: string): Promise<void>;
  signUp(email: string, password: string, nickname: string): Promise<void>;
  signOut(): Promise<void>;
  updateUser(data: Partial<SessionUser>): void;
};
const SessionContext = createContext<SessionContextValue | null>(null);

async function read(key: string) {
  if (Platform.OS === 'web') return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
  return SecureStore.getItemAsync(key);
}
async function write(key: string, value: string) {
  if (Platform.OS === 'web') { if (typeof localStorage !== 'undefined') localStorage.setItem(key, value); return; }
  await SecureStore.setItemAsync(key, value);
}
async function erase(key: string) {
  if (Platform.OS === 'web') { if (typeof localStorage !== 'undefined') localStorage.removeItem(key); return; }
  await SecureStore.deleteItemAsync(key);
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<SessionUser | null>(null);

  useEffect(() => {
    setTokenChangeListener((tokens) => {
      setToken(tokens?.accessToken ?? null);
      if (tokens) {
        void Promise.all([write(TOKEN_KEY, tokens.accessToken), write(REFRESH_TOKEN_KEY, tokens.refreshToken)]);
      } else {
        setUser(null);
        void Promise.all([erase(TOKEN_KEY), erase(REFRESH_TOKEN_KEY), erase(USER_KEY)]);
      }
    });
    return () => setTokenChangeListener(null);
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [savedToken, savedRefreshToken, savedUser] = await Promise.all([read(TOKEN_KEY), read(REFRESH_TOKEN_KEY), read(USER_KEY)]);
        if (!active) return;
        if (savedToken && savedUser) {
          const parsed = JSON.parse(savedUser) as SessionUser;
          setAuthTokens({ accessToken: savedToken, refreshToken: savedRefreshToken ?? savedToken }); setUser(parsed);
        }
      } catch { setAuthTokens(null); }
      finally { if (active) setHydrated(true); }
    })();
    return () => { active = false; };
  }, []);

  const accept = useCallback(async (auth: AuthResponse) => {
    setAuthTokens({ accessToken: auth.accessToken, refreshToken: auth.refreshToken }); setUser(auth.user);
    await Promise.all([write(TOKEN_KEY, auth.accessToken), write(REFRESH_TOKEN_KEY, auth.refreshToken), write(USER_KEY, JSON.stringify(auth.user))]);
  }, []);
  const signIn = useCallback(async (email: string, password: string) => accept(await loginRequest(email, password)), [accept]);
  const signUp = useCallback(async (email: string, password: string, nickname: string) => accept(await registerRequest(email, password, nickname)), [accept]);
  const signOut = useCallback(async () => {
    setAuthTokens(null);
  }, []);
  const updateUser = useCallback((data: Partial<SessionUser>) => {
    setUser((current) => {
      if (!current) return current;
      const next = { ...current, ...data };
      void write(USER_KEY, JSON.stringify(next));
      return next;
    });
  }, []);
  const value = useMemo(() => ({ hydrated, token, user, signIn, signUp, signOut, updateUser }), [hydrated, token, user, signIn, signUp, signOut, updateUser]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside SessionProvider');
  return value;
}


