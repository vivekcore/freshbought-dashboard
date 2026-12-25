"use client";

import type { ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useWorker } from "../auth-context";

export default function WorkerShell({ children }: { children: ReactNode }) {
  const { worker, permissions, loading, signOut } = useWorker();
  const pathname = usePathname();
  const router = useRouter();

  const isTeamMember = (permissions.roles?.includes("assign") ?? false) || (permissions.orders?.includes("update") ?? false) || (permissions.inventory?.includes("update") ?? false) || (permissions.deliveries?.includes("update") ?? false) || (permissions.support?.includes("update") ?? false) || (permissions.products?.includes("update") ?? false);
  const navItems = [
    { key: "overview", label: "Operations overview", icon: "⌂", path: "/", enabled: isTeamMember },
    { key: "support", label: "Support inbox", icon: "▤", path: "/support", enabled: permissions.support?.includes("update") ?? false },
    { key: "deliveries", label: "Deliveries", icon: "⌖", path: "/deliveries", enabled: permissions.deliveries?.includes("update") ?? false },
    { key: "catalog", label: "Products & inventory", icon: "◈", path: "/catalog", enabled: (permissions.products?.includes("update") ?? false) || (permissions.inventory?.includes("read") ?? false) },
    { key: "procurement", label: "Procurement", icon: "▧", path: "/procurement", enabled: permissions.inventory?.includes("read") ?? false },
    { key: "payments", label: "Payments", icon: "₊", path: "/payments", enabled: isTeamMember && (permissions.payments?.includes("read") ?? false) },
    { key: "team", label: "Team & access", icon: "♙", path: "/team", enabled: permissions.roles?.includes("assign") ?? false },
    { key: "orders", label: "Orders", icon: "▤", path: "/orders", enabled: permissions.orders?.includes("update") ?? false },
  ].filter((item) => item.enabled);
  const activeItem = navItems.find((item) => pathname === item.path);

  if (loading) return <main className="worker-access"><p>Checking your FreshBought account…</p></main>;
  if (!worker) return null;

  const isWorker = navItems.length > 0;
  if (!isWorker) return <main className="worker-access"><span className="worker-brand-mark">✳</span><h1>This workspace is for FreshBought team members</h1><p>Your current account doesn’t have staff, admin, or delivery permissions. Ask an administrator if you think this is a mistake.</p><button className="worker-primary-action" onClick={() => void signOut()}>Sign out</button></main>;

  return (
    <main className="worker-app">
      <aside className="worker-sidebar">
        <div className="worker-brand"><span className="worker-brand-mark">✳</span><span>freshbought<small>TEAM WORKSPACE</small></span></div>
        <p className="worker-nav-label">WORKSPACE</p>
        <nav className="worker-nav" aria-label="Worker workspace">
          {navItems.map((item) => <button type="button" key={item.key} className={activeItem?.key === item.key ? "is-active" : ""} onClick={() => router.push(item.path)}><span>{item.icon}</span>{item.label}</button>)}
        </nav>
        <div className="worker-sidebar-bottom">
          <div className="worker-user"><span className="worker-avatar">{worker.name.trim().charAt(0).toUpperCase()}</span><span className="worker-user-info"><strong>{worker.name}</strong><small>{worker.email}</small></span></div>
          <button className="worker-signout" type="button" onClick={() => void signOut()}>Sign out ↗</button>
        </div>
      </aside>
      <section className="worker-main">
        <header className="worker-topbar"><span className="worker-breadcrumb">FreshBought / <strong>{activeItem?.label ?? "Workspace"}</strong></span><span className="worker-top-status">Workspace secure</span></header>
        <div className="worker-content">{children}</div>
      </section>
    </main>
  );
}
