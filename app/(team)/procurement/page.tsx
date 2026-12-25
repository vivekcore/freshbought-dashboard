"use client";

import { useWorker } from "../../auth-context";
import Procurement from "@/components/Procurement";

export default function ProcurementPage() {
  const { worker, permissions, loading } = useWorker();
  const canReadInventory = permissions.inventory?.includes("read") ?? false;
  if (loading || !worker || !canReadInventory) return null;
  return <Procurement />;
}
