"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  ApiClientError,
  loginRequest,
  logoutRequest,
  meRequest,
} from "@/lib/api/client";
import {
  canManageNewsletters,
  hasNewsletterAccess,
  type AuthSession,
} from "@/lib/edu/schemas";

type SessionState = {
  status: "loading" | "authenticated" | "anonymous" | "forbidden";
  session: AuthSession | null;
  canManage: boolean;
  login: (input: { email: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionState["status"]>("loading");
  const [session, setSession] = useState<AuthSession | null>(null);

  const applySession = useCallback((next: AuthSession | null) => {
    if (!next) {
      setSession(null);
      setStatus("anonymous");
      return;
    }
    if (!hasNewsletterAccess(next.permissions)) {
      setSession(next);
      setStatus("forbidden");
      return;
    }
    setSession(next);
    setStatus("authenticated");
  }, []);

  const refresh = useCallback(async () => {
    try {
      const next = await meRequest();
      applySession(next);
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        applySession(null);
        return;
      }
      applySession(null);
    }
  }, [applySession]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = useCallback(
    async (input: { email: string; password: string }) => {
      const next = await loginRequest(input);
      applySession(next);
    },
    [applySession],
  );

  const logout = useCallback(async () => {
    try {
      await logoutRequest();
    } finally {
      applySession(null);
    }
  }, [applySession]);

  return (
    <SessionContext.Provider
      value={{
        status,
        session,
        canManage: session ? canManageNewsletters(session.permissions) : false,
        login,
        logout,
        refresh,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionState {
  const value = useContext(SessionContext);
  if (!value) {
    throw new Error("useSession must be used within SessionProvider");
  }
  return value;
}
