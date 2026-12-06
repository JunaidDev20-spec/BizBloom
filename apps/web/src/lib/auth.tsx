import {
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import { api, setToken, clearToken } from "./api.js";
import { AuthContext, type AuthUser } from "./auth-context.js";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem("youthbiz_token")));

  const refresh = useCallback(async () => {
    const token = localStorage.getItem("youthbiz_token");
    if (!token) return;
    try {
      const me = await api.get<AuthUser>("/api/auth/me");
      setUser(me);
    } catch {
      clearToken();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => { void refresh(); }, 0);
    return () => clearTimeout(timer);
  }, [refresh]);

  useEffect(() => {
    const handleUnauthorized = () => {
      clearToken();
      setUser(null);
      setLoading(false);
    };
    window.addEventListener("youthbiz:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("youthbiz:unauthorized", handleUnauthorized);
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const data = await api.post<{ token: string; user: AuthUser }>(
      "/api/auth/login",
      { username, password },
    );
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(() => {
    clearToken();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}