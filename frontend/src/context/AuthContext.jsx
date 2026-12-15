import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api, setUnauthorizedHandler, tokenStore } from "../api/client";

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!tokenStore.get());

  const manual = useRef(false);
  const signOut = useCallback(() => { manual.current = true; tokenStore.clear(); setUser(null); }, []);
  const consumeSignOut = useCallback(() => { const v = manual.current; manual.current = false; return v; }, []);
  const logout = useCallback(() => { tokenStore.clear(); setUser(null); }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    if (!tokenStore.get()) return;
    api.me().then(setUser).catch(() => tokenStore.clear()).finally(() => setLoading(false));
  }, [logout]);

  const value = useMemo(() => ({
    user, loading, setUser, logout, signOut, consumeSignOut,
    login: async (email, password) => { const r = await api.login({ email, password }); tokenStore.set(r.token); setUser(r.user); return r.user; },
    register: async (name, email, password) => { const r = await api.register({ name, email, password }); tokenStore.set(r.token); setUser(r.user); return r.user; },
  }), [user, loading, logout, signOut, consumeSignOut]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
