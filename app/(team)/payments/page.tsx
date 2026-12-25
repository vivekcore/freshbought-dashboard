"use client";

import { useWorker } from "../../auth-context";
import Payments from "@/components/Payments";

export default function PaymentsPage() {
  const { worker, permissions, loading } = useWorker();
  const canViewPayments = permissions.payments?.includes("read") ?? false;
  const canRefund = permissions.refunds?.includes("create") ?? false;

  if (loading || !worker || !canViewPayments) return null;

  return <Payments canRefund={canRefund} />;
}