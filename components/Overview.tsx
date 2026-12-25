"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useWorker } from "../app/auth-context";

type Order = {
  id: string; orderNumber: string; status: string; totalAmount: number | string;
  placedAt: string; customerName: string; deliveryDate: string | null; zone: string | null;
};
type Stock = { productId: string; productName: string; sellableQuantity: number; reservedQuantity: number; onQualityHold: number };
type Payment = { payment_id: string; order_id: string; email: string; payment_status: string; authorized_amount: number; captured_amount: number; refunded_amount: number; currency: string; created_at: string };
type Exception = { id: string; type: string; description: string | null; status: string; orderNumber: string; createdAt: string };
type SupportCase = { support_case_id: string; case_number: string; subject: string; case_status: string; priority: string; user_name: string | null; updated_at: string };
type Snapshot = { orders: Order[]; stock: Stock[]; payments: Payment[]; exceptions: Exception[]; support: SupportCase[] };

async function api<T>(path: string): Promise<T> {
  const response = await fetch(`/api/backend${path}`, { credentials: "include", cache: "no-store" });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.message ?? `Request failed (${response.status})`);
  return body as T;
}
const money = (n: number | string | null | undefined, currency = "CAD") =>
  new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 }).format(Number(n ?? 0));
const dateTime = (v?: string | null) => v ? new Date(v).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "—";
const label = (s: string) => s.replace(/_/g, " ");

export default function Overview() {
  const { permissions } = useWorker();
  const canOrders = permissions.orders?.includes("read") ?? false;
  const canInventory = permissions.inventory?.includes("read") ?? false;
  const canPayments = permissions.payments?.includes("read") ?? false;
  const canSupport = permissions.support?.includes("read") ?? false;
  const [snapshot, setSnapshot] = useState<Snapshot>({ orders: [], stock: [], payments: [], exceptions: [], support: [] });
  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    const jobs: Array<Promise<void>> = [];
    const failures: string[] = [];
    const next: Snapshot = { orders: [], stock: [], payments: [], exceptions: [], support: [] };
    if (canOrders) {
      jobs.push(api<{items: Order[]}>("/admin/orders?limit=100&page=1").then(v => { next.orders = v.items ?? []; }).catch(e => failures.push(`Orders: ${e instanceof Error ? e.message : "unavailable"}`)));
      jobs.push(api<Exception[]>("/admin/exceptions?status=open").then(v => { next.exceptions = Array.isArray(v) ? v : []; }).catch(e => failures.push(`Exceptions: ${e instanceof Error ? e.message : "unavailable"}`)));
    }
    if (canInventory) jobs.push(api<Stock[]>("/admin/stock").then(v => { next.stock = Array.isArray(v) ? v : []; }).catch(e => failures.push(`Inventory: ${e instanceof Error ? e.message : "unavailable"}`)));
    if (canPayments) jobs.push(api<Payment[]>("/payments?limit=100").then(v => { next.payments = Array.isArray(v) ? v : []; }).catch(e => failures.push(`Payments: ${e instanceof Error ? e.message : "unavailable"}`)));
    if (canSupport) jobs.push(api<{items: SupportCase[]}>("/support/cases?status=open&limit=8&offset=0").then(v => { next.support = v.items ?? []; }).catch(e => failures.push(`Support: ${e instanceof Error ? e.message : "unavailable"}`)));
    await Promise.all(jobs);
    setSnapshot(next);
    setErrors(failures);
    setUpdatedAt(new Date());
    setLoading(false);
  }, [canOrders, canInventory, canPayments, canSupport]);

  useEffect(() => { void refresh(); }, [refresh]);

  const orderCounts = useMemo(() => {
    const counts = new Map<string, number>();
    snapshot.orders.forEach(o => counts.set(o.status, (counts.get(o.status) ?? 0) + 1));
    return counts;
  }, [snapshot.orders]);
  const lowStock = snapshot.stock.filter(s => Number(s.sellableQuantity) <= 0);
  const heldStock = snapshot.stock.filter(s => Number(s.onQualityHold) > 0);
  const captured = snapshot.payments.filter(p => p.payment_status === "captured");
  const capturedTotal = captured.reduce((sum, p) => sum + Number(p.captured_amount ?? 0), 0);
  const openExceptions = snapshot.exceptions.length;
  const queuedOrders = snapshot.orders.filter(o => ["placed", "accepted", "picking", "preparing", "weighed", "packed", "ready_for_dispatch"].includes(o.status));

  return (
    <div className="fb-overview">
      <div className="worker-page-head fb-overview-head">
        <div><p className="worker-eyebrow">FRESHBOUGHT OPERATIONS</p><h1>Good work starts here.</h1><p>Your live operating picture across orders, stock, payments and customer support.</p></div>
        <div className="fb-overview-tools"><span className="fb-updated">{updatedAt ? `Updated ${updatedAt.toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})}` : "Connecting…"}</span><button className="worker-refresh" type="button" onClick={() => void refresh()} disabled={loading}>{loading ? "Refreshing…" : "↻ Refresh data"}</button></div>
      </div>

      {errors.length > 0 && <div className="fb-data-warning" role="status"><strong>Some live data could not be loaded.</strong><ul>{errors.map(e => <li key={e}>{e}</li>)}</ul></div>}

      <div className="fb-section-heading"><div><h2>Today's control panel</h2><p>Live counts from the latest records returned by FreshBought APIs.</p></div><span className="fb-live-indicator"><i /> Live data</span></div>
      <div className="fb-kpi-grid">
        {canOrders && <article className="fb-kpi"><span className="fb-kpi-label">Orders in current queue</span><strong>{loading ? "—" : queuedOrders.length}</strong><small>Of {snapshot.orders.length} orders loaded</small><Link href="/orders">Open order review ↗</Link></article>}
        {canInventory && <article className="fb-kpi"><span className="fb-kpi-label">Out-of-stock products</span><strong>{loading ? "—" : lowStock.length}</strong><small>{heldStock.length} products with stock on quality hold</small><Link href="/catalog">Review inventory ↗</Link></article>}
        {canPayments && <article className="fb-kpi"><span className="fb-kpi-label">Captured payments loaded</span><strong>{loading ? "—" : captured.length}</strong><small>{loading ? "—" : money(capturedTotal)} captured in latest 100 records</small><Link href="/payments">Open payments ↗</Link></article>}
        {canOrders && <article className="fb-kpi fb-kpi-alert"><span className="fb-kpi-label">Open order exceptions</span><strong>{loading ? "—" : openExceptions}</strong><small>Operational issues needing resolution</small><Link href="/catalog?tab=exceptions">Review exceptions ↗</Link></article>}
        {canSupport && <article className="fb-kpi"><span className="fb-kpi-label">Open support cases</span><strong>{loading ? "—" : snapshot.support.length}</strong><small>Latest 8 open cases</small><Link href="/support">Open support inbox ↗</Link></article>}
      </div>

      <div className="fb-overview-columns">
        {canOrders && <section className="worker-card fb-panel">
          <div className="worker-card-head"><div><h2>Order pipeline</h2><p>Distribution across the latest 100 orders.</p></div><Link href="/orders">View orders ↗</Link></div>
          {snapshot.orders.length === 0 && !loading ? <p className="worker-empty">No orders in the returned queue.</p> : <div className="fb-pipeline">
            {["placed","accepted","picking","preparing","weighed","packed","ready_for_dispatch","out_for_delivery","delivered"].map(status => {
              const count = orderCounts.get(status) ?? 0;
              const max = Math.max(1, ...Array.from(orderCounts.values()));
              return <div className="fb-pipeline-row" key={status}><span>{label(status)}</span><div className="fb-bar-track"><i style={{width:`${count / max * 100}%`}} /></div><strong>{count}</strong></div>;
            })}
          </div>}
        </section>}

        {canOrders && <section className="worker-card fb-panel">
          <div className="worker-card-head"><div><h2>Needs attention</h2><p>Open exceptions from fulfilment.</p></div><Link href="/catalog">Manage queue ↗</Link></div>
          {snapshot.exceptions.length === 0 && !loading ? <p className="worker-empty">No open exceptions. Nice work.</p> : <div className="fb-activity-list">{snapshot.exceptions.slice(0,6).map(item => <div className="fb-activity-item" key={item.id}><span className="fb-activity-dot is-alert" /><div><strong>{label(item.type)} · {item.orderNumber}</strong><small>{item.description || "No additional description"} · {dateTime(item.createdAt)}</small></div><span className="fb-mini-status">{label(item.status)}</span></div>)}</div>}
        </section>}

        {canOrders && <section className="worker-card fb-panel">
          <div className="worker-card-head"><div><h2>Upcoming work</h2><p>Next orders moving through fulfilment.</p></div><Link href="/catalog">Open fulfilment ↗</Link></div>
          {queuedOrders.length === 0 && !loading ? <p className="worker-empty">No active fulfilment orders found.</p> : <div className="fb-activity-list">{queuedOrders.slice(0,6).map(order => <div className="fb-activity-item" key={order.id}><span className="fb-activity-dot" /><div><strong>{order.orderNumber} · {order.customerName || "Customer"}</strong><small>{label(order.status)} · {order.zone || "No delivery zone"} · {dateTime(order.placedAt)}</small></div><strong className="fb-activity-value">{money(order.totalAmount)}</strong></div>)}</div>}
        </section>}

        {canInventory && <section className="worker-card fb-panel">
          <div className="worker-card-head"><div><h2>Stock watch</h2><p>Products with no sellable quantity or stock on hold.</p></div><Link href="/catalog">Manage stock ↗</Link></div>
          {[...lowStock, ...heldStock.filter(s => !lowStock.some(x => x.productId === s.productId))].length === 0 && !loading ? <p className="worker-empty">No stock alerts from the current inventory snapshot.</p> : <div className="fb-activity-list">{[...lowStock, ...heldStock.filter(s => !lowStock.some(x => x.productId === s.productId))].slice(0,6).map(s => <div className="fb-activity-item" key={s.productId}><span className="fb-activity-dot is-alert" /><div><strong>{s.productName}</strong><small>{Number(s.onQualityHold) > 0 ? `${s.onQualityHold} on quality hold` : "No sellable stock"}</small></div><strong className="fb-activity-value">{s.sellableQuantity} available</strong></div>)}</div>}
        </section>}

        {canSupport && <section className="worker-card fb-panel">
          <div className="worker-card-head"><div><h2>Customer support</h2><p>Recently updated open cases.</p></div><Link href="/support">Open inbox ↗</Link></div>
          {snapshot.support.length === 0 && !loading ? <p className="worker-empty">No open support cases in the latest results.</p> : <div className="fb-activity-list">{snapshot.support.slice(0,6).map(c => <div className="fb-activity-item" key={c.support_case_id}><span className="fb-activity-dot" /><div><strong>{c.case_number} · {c.subject}</strong><small>{c.user_name || "Customer"} · {label(c.case_status)} · {dateTime(c.updated_at)}</small></div><span className={`fb-mini-status ${c.priority === "urgent" || c.priority === "high" ? "is-alert" : ""}`}>{c.priority}</span></div>)}</div>}
        </section>}
      </div>

      <section className="fb-quick-actions"><div><h2>Quick access</h2><p>Jump straight into the work that keeps FreshBought moving.</p></div><div className="fb-action-links">
        {canOrders && <Link href="/orders">Review orders <span>↗</span></Link>}
        {canInventory && <Link href="/catalog">Stock & lots <span>↗</span></Link>}
        {canPayments && <Link href="/payments">Payment records <span>↗</span></Link>}
        {canSupport && <Link href="/support">Customer cases <span>↗</span></Link>}
        {(permissions.roles?.includes("assign") ?? false) && <Link href="/team">Manage team <span>↗</span></Link>}
      </div></section>
      <p className="fb-footnote">This overview summarizes live API responses, not lifetime totals. Counts are limited by each endpoint's current pagination.</p>
    </div>
  );
}
