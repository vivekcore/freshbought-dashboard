"use client";

import { useWorker } from "../auth-context";
import Overview from "@/components/Overview";

export default function TeamHome() {
  const { worker, loading } = useWorker();
  if (loading || !worker) return null;
  return <Overview />;
}
