"use client";

import { useWorker } from "../../auth-context";
import OrdersReview from "@/components/OrdersReview";

export default function OrdersPage() {
  const { worker, permissions, loading } = useWorker();
  const canManageOrders = permissions.orders?.includes("update") ?? false;

  if (loading || !worker || !canManageOrders) return null;

  return <OrdersReview />;
}