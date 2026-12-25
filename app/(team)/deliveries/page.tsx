"use client";

import { useWorker } from "../../auth-context";
import Deliveries from "@/components/Deliveries";

export default function DeliveriesPage() {
  const { worker, permissions, loading } = useWorker();
  const isAdmin = permissions.roles?.some((r) => r === "admin") ?? false;
  const canDeliver = permissions.deliveries?.includes("update") ?? false;

  if (loading || !worker || !canDeliver) return null;

  return <Deliveries isAdmin={isAdmin} />;
}