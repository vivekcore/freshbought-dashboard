import type { Metadata } from "next";
import type { ReactNode } from "react";
import { WorkerProvider } from "../auth-context";
import WorkerShell from "./worker-shell";

export const metadata: Metadata = {
  title: "FreshBought Team",
  description: "FreshBought staff and delivery workspace.",
};

export default function TeamLayout({ children }: { children: ReactNode }) {
  return (
    <WorkerProvider>
      <WorkerShell>{children}</WorkerShell>
    </WorkerProvider>
  );
}
