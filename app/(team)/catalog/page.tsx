"use client";

import { useWorker } from "../../auth-context";
import Inventory from "@/components/Inventory";

export default function CatalogPage() {
  const { worker, permissions, loading } = useWorker();
  const canManageCatalog = permissions.products?.includes("update") ?? false;

  if (loading || !worker || !canManageCatalog) return null;

  return <Inventory />;
}