"use client";

import { useWorker } from "../../auth-context";
import TeamAccess from "@/components/TeamAccess";

export default function TeamPage() {
  const { worker, permissions, loading } = useWorker();
  const canManagePeople = permissions.roles?.includes("assign") ?? false;

  if (loading || !worker || !canManagePeople) return null;

  return <TeamAccess />;
}