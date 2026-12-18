
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";

import api from "@/lib/axios";

interface User {
  id: number;
  name: string;
  email: string;
  role: string;
}

interface AdminAuthContextType {
  user: User | null;
  loading: boolean;
  refreshAdminUser: () => Promise<void>;
  logoutAdmin: () => Promise<void>;
}

const AdminAuthContext = createContext<
  AdminAuthContextType | undefined
>(undefined);

export function AdminAuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshAdminUser = useCallback(async () => {
    try {
      const response = await api.get("/auth/admin-me");

      if (response.data.user?.role !== "admin") {
        setUser(null);
        return;
      }

      setUser(response.data.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const logoutAdmin = useCallback(async () => {
    try {
      await api.post("/auth/admin-logout");
    } finally {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    refreshAdminUser();
  }, [refreshAdminUser]);

  return (
    <AdminAuthContext.Provider
      value={{
        user,
        loading,
        refreshAdminUser,
        logoutAdmin,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const context = useContext(AdminAuthContext);

  if (!context) {
    throw new Error(
      "useAdminAuth must be used inside AdminAuthProvider"
    );
  }

  return context;
}
