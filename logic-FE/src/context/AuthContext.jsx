import { createContext, useContext, useEffect, useState, useCallback } from "react";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

const TOKEN_STORAGE_KEY = "ll-customer-token";
const USER_STORAGE_KEY = "ll-customer-user";

const AuthContext = createContext({
  user: null,
  token: null,
  loading: true,
  isAuthenticated: false,
  login: async () => {},
  loginWithTenantKey: async () => {},
  register: async () => {},
  setSession: () => {},
  logout: () => {},
  refreshUser: async () => {},
});

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    if (typeof window === "undefined") return null;
    try {
      const savedUser = localStorage.getItem(USER_STORAGE_KEY);
      return savedUser ? JSON.parse(savedUser) : null;
    } catch {
      localStorage.removeItem(USER_STORAGE_KEY);
      return null;
    }
  });
  const [token, setToken] = useState(() => {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  });
  const [loading, setLoading] = useState(() => {
    if (typeof window === "undefined") return false;
    return Boolean(localStorage.getItem(TOKEN_STORAGE_KEY));
  });

  const setSession = useCallback((nextToken, nextUser) => {
    if (nextToken && nextUser) {
      localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(nextUser));
      setToken(nextToken);
      setUser(nextUser);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(USER_STORAGE_KEY);
      setToken(null);
      setUser(null);
    }
  }, []);

  const logout = useCallback(() => {
    setSession(null, null);
  }, [setSession]);

  const refreshUser = useCallback(
    async (explicitToken) => {
      const activeToken = explicitToken ?? localStorage.getItem(TOKEN_STORAGE_KEY);
      if (!activeToken) {
        setLoading(false);
        return null;
      }

      try {
        const res = await fetch(`${API_BASE_URL}/api/v1/auth/me`, {
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${activeToken}`,
          },
        });

        if (!res.ok) {
          setSession(null, null);
          return null;
        }

        const data = await res.json();
        if (data?.user) {
          setSession(activeToken, data.user);
          return data.user;
        }
        return null;
      } catch {
        // Keep cached user if backend is temporarily unreachable
        return null;
      } finally {
        setLoading(false);
      }
    },
    [setSession]
  );

  useEffect(() => {
    const savedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!savedToken) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) refreshUser(savedToken);
    });
    return () => {
      active = false;
    };
  }, [refreshUser]);

  const login = async (email, password) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ email: email.trim(), password }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || "Invalid email or password");
    }

    setSession(data.token, data.user);
    return data;
  };

  const loginWithTenantKey = async (tenantKey) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ tenant_key: tenantKey.trim() }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || "Invalid Tenant License Key");
    }

    setSession(data.token, data.user);
    return data;
  };

  const register = async (payload) => {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const firstError = data.errors
        ? Object.values(data.errors).flat()[0]
        : null;
      throw new Error(firstError || data.message || "Registration failed");
    }

    setSession(data.token, data.user);
    return data;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(token && user),
        login,
        loginWithTenantKey,
        register,
        setSession,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
