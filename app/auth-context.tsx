"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";

type RoleAccess = { role_name: string; permissions: Record<string, string[]> };
type Worker = { id: string; name: string; email: string };

interface WorkerContextType {
  worker: Worker | null;
  permissions: Record<string, string[]>;
  isAdmin: boolean;
  loading: boolean;
  error: string | null;
  signOut: () => Promise<void>;
  refetch: () => Promise<void>;
}

const WorkerContext = createContext<WorkerContextType | null>(null);

export function WorkerProvider({ children }: { children: React.ReactNode }) {
  const [worker, setWorker] = useState<Worker | null>(null);
  const [permissions, setPermissions] = useState<Record<string, string[]>>({});
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  function mergePermissions(roles: RoleAccess[]) {
    return roles.reduce<Record<string, string[]>>((merged, role) => {
      for (const [resource, actions] of Object.entries(role.permissions ?? {})) {
        merged[resource] = [
          ...new Set([...(merged[resource] ?? []), ...actions]),
        ];
      }
      return merged;
    }, {});
  }

  function hasAdminRole(roles: RoleAccess[]) {
    return roles.some((role) => role.role_name?.trim().toLowerCase() === "admin");
  }

  async function load() {
    try {
      setLoading(true);
      const { data } = await authClient.getSession();
      if (!data?.user) {
        window.location.href = "/login";
        return;
      }
      const current: Worker = {
        id: data.user.id,
        name: data.user.name,
        email: data.user.email,
      };
      const roles = await fetch("/api/backend/users/me/access", {
        credentials: "include",
      }).then((r) => r.json() as Promise<RoleAccess[]>);
      const currentPermissions = mergePermissions(roles);
      setWorker(current);
      setPermissions(currentPermissions);
      setIsAdmin(hasAdminRole(roles));
      setError(null);
    } catch (e) {
      if ((e as { status?: number })?.status === 401) {
        window.location.href = "/login";
        return;
      }
      setError(e instanceof Error ? e.message : "Could not load workspace access.");
    } finally {
      setLoading(false);
    }
  }

  async function signOut() {
    await authClient.signOut();
    window.location.href = "/login";
    window.location.reload();
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <WorkerContext.Provider value={{ worker, permissions, isAdmin, loading, error, signOut, refetch: load }}>
      {children}
    </WorkerContext.Provider>
  );
}

export function useWorker() {
  const ctx = useContext(WorkerContext);
  if (!ctx) throw new Error("useWorker must be used within WorkerProvider");
  return ctx;
}
