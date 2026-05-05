import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { setAuthTokenGetter, setBaseUrl } from "@workspace/api-client-react";

export interface User {
  id: string;
  email: string;
  name?: string | null;
  streakCurrent: number;
  streakLongest: number;
  lastActive?: string | null;
  morningReminderTime: string;
  eveningReminderTime: string;
  notificationsEnabled: boolean;
  createdAt: string;
}

interface AuthState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  isLoading: boolean;
}

interface AuthContextValue extends AuthState {
  login: (user: User, accessToken: string, refreshToken: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const STORAGE_KEY = "auth_data";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    accessToken: null,
    refreshToken: null,
    isLoading: true,
  });

  useEffect(() => {
    setAuthTokenGetter(() => state.accessToken);
  }, [state.accessToken]);

  useEffect(() => {
    loadAuth();
  }, []);

  async function loadAuth() {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        const data = JSON.parse(raw) as { user: User; accessToken: string; refreshToken: string };
        setState({ user: data.user, accessToken: data.accessToken, refreshToken: data.refreshToken, isLoading: false });
        return;
      }
    } catch {}
    setState((s) => ({ ...s, isLoading: false }));
  }

  const login = useCallback(async (user: User, accessToken: string, refreshToken: string) => {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ user, accessToken, refreshToken }));
    setState({ user, accessToken, refreshToken, isLoading: false });
  }, []);

  const logout = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        const data = JSON.parse(raw) as { refreshToken: string };
        if (data.refreshToken) {
          const baseUrl = `https://${process.env.EXPO_PUBLIC_DOMAIN}`;
          await fetch(`${baseUrl}/api/auth/logout`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ refreshToken: data.refreshToken }),
          }).catch(() => {});
        }
      }
    } catch {}
    await AsyncStorage.removeItem(STORAGE_KEY);
    setState({ user: null, accessToken: null, refreshToken: null, isLoading: false });
  }, []);

  const updateUser = useCallback((user: User) => {
    setState((s) => {
      const newState = { ...s, user };
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ user, accessToken: s.accessToken, refreshToken: s.refreshToken })).catch(() => {});
      return newState;
    });
  }, []);

  return (
    <AuthContext.Provider value={{ ...state, login, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
