"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  fetchCurrentUser,
  loginAccount,
  logoutAccount,
  registerAccount,
} from "@/lib/api";
import { configureSync, hydrateStore } from "@/lib/store";
import { isAuthRole, type AuthUser, type LoginInput, type RegisterInput } from "@/lib/auth";

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  refresh: () => Promise<void>;
  login: (input: LoginInput) => Promise<AuthUser>;
  register: (input: RegisterInput) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const PROFILE_KEY = "voyapro:offline-profile";
function saveProfile(user: AuthUser | null) {
  try {
    if (user) localStorage.setItem(PROFILE_KEY, JSON.stringify(user));
    else localStorage.removeItem(PROFILE_KEY);
  } catch {
    /* Storage may be disabled. */
  }
}
function offlineProfile(): AuthUser | null {
  try {
    const cached = JSON.parse(
      localStorage.getItem(PROFILE_KEY) ?? "null",
    ) as AuthUser | null;
    return cached && isAuthRole(cached.role) ? cached : null;
  } catch {
    return null;
  }
}
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const next = await fetchCurrentUser();
      saveProfile(next);
      setUser(next);
    } catch {
      setUser(offlineProfile());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(() => {
        const cached = offlineProfile();
        if (active && cached && !navigator.onLine) {
          setUser(cached);
          setLoading(false);
        }
        return fetchCurrentUser();
      })
      .then((next) => {
        if (active) {
          saveProfile(next);
          setUser(next);
        }
      })
      .catch(() => {
        if (active) setUser(offlineProfile());
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (input: LoginInput) => {
    const next = await loginAccount(input);
    saveProfile(next);
    setUser(next);
    return next;
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    const next = await registerAccount(input);
    saveProfile(next);
    setUser(next);
    return next;
  }, []);

  const logout = useCallback(async () => {
    // Clear the device profile only after the server invalidates the cookie.
    await logoutAccount();
    saveProfile(null);
    configureSync(null);
    setUser(null);
  }, []);

  useEffect(() => {
    window.addEventListener("online", refresh);
    return () => window.removeEventListener("online", refresh);
  }, [refresh]);

  useEffect(() => {
    if (loading) return;
    hydrateStore();
    configureSync(user);
  }, [user, loading]);

  const value = useMemo(
    () => ({ user, loading, refresh, login, register, logout }),
    [user, loading, refresh, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
