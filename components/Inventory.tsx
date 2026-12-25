"use client";

import { useEffect, useState, type FormEvent } from "react";

type LotStatus = "quality_hold" | "available" | "allocated" | "depleted" | "rejected" | "recalled" | "expired" | "disposed";
type QcStatus  = "pending" | "passed" | "failed" | "quarantined";
type OrderStatus = string;

type Lot = {
  id: string;
  lotCode: string;
  imageUrl: string | null;
  productName: string;
  supplierName: string;
  lotStatus: LotStatus;
  qcStatus: QcStatus;
  availableQuantity: number;
  reservedQuantity: number;
  sellableQuantity: number;
  expiryDate: string | null;
  storageLocation: string | null;
  receivedAt: string;
};

type StockRow = {
  productId: string;
  productName: string;
  imageUrl: string | null;
  sellableQuantity: number;
  reservedQuantity: number;
  onQualityHold: number;
};

type FulfilmentOrder = {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  customerName: string;
  deliveryDate: string | null;
  slotStart: string | null;
  slotEnd: string | null;
  itemCount: number;
};

type Exception = {
  id: string;
  type: string;
  description: string | null;
  status: string;
  orderNumber: string;
  orderId: string;
  createdAt: string;
};

type Tab = "stock" | "lots" | "orders" | "exceptions";

function ProductThumb({ src, name }: { src: string | null; name: string }) {
  const [failed, setFailed] = useState(!src);
  useEffect(() => setFailed(!src), [src]);
  return (
    <span className="worker-product-thumb" aria-hidden="true">
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} />
      ) : <span>✳</span>}
      <span className="worker-visually-hidden">{name}</span>
    </span>
  );
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/backend${path}`, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.message ?? "Request failed.");
  return body as T;
}

function dateText(value: string | null) {
  if (!value) return "—";
  const d = new Date(value);
  return isNaN(d.getTime()) ? "—" : new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(d);
}

const lotStatusColour: Record<LotStatus, string> = {
  quality_hold: "status-pending",
  available:    "status-open",
  allocated:    "status-in_progress",
  depleted:     "status-closed",
  rejected:     "status-failed",
  recalled:     "status-failed",
  expired:      "status-closed",
  disposed:     "status-closed",
};

const qcColour: Record<QcStatus, string> = {
  pending:     "status-pending",
  passed:      "status-open",
  failed:      "status-failed",
  quarantined: "status-waiting_for_customer",
};

export default function Inventory() {
  const [tab, setTab] = useState<Tab>("stock");
  const [stock, setStock]           = useState<StockRow[]>([]);
  const [lots, setLots]             = useState<Lot[]>([]);
  const [orders, setOrders]         = useState<FulfilmentOrder[]>([]);
  const [exceptions, setExceptions] = useState<Exception[]>([]);
  const [loading, setLoading]       = useState(false);
  const [busy, setBusy]             = useState(false);
  const [error, setError]           = useState("");
  const [notice, setNotice]         = useState("");

  // Lot filters
  const [lotStatusFilter, setLotStatusFilter] = useState("all");
  const [lotSearch, setLotSearch]             = useState("");

  // Order filter
  const [orderStatusFilter, setOrderStatusFilter] = useState("placed");

  // Exception filter
  const [exceptionFilter, setExceptionFilter] = useState("open");

  // Quality check form
  const [qcLotId, setQcLotId]     = useState<string | null>(null);
  const [qcResult, setQcResult]   = useState<"passed" | "failed" | "quarantined">("passed");
  const [qcTemp, setQcTemp]       = useState("");
  const [qcNotes, setQcNotes]     = useState("");

  // Order action
  const [actingOrder, setActingOrder] = useState<string | null>(null);

  async function loadTab(t: Tab) {
    setLoading(true);
    setError("");
    try {
      if (t === "stock") {
        const data = await api<StockRow[]>("/admin/stock");
        setStock(data);
      } else if (t === "lots") {
        const params = lotStatusFilter !== "all" ? `?status=${lotStatusFilter}` : "";
        const data = await api<Lot[]>(`/admin/lots${params}`);
        setLots(data);
      } else if (t === "orders") {
        const data = await api<{ items: FulfilmentOrder[] }>(`/admin/orders?status=${orderStatusFilter}&limit=50`);
        setOrders(data.items);
      } else {
        const params = exceptionFilter !== "all" ? `?status=${exceptionFilter}` : "";
        const data = await api<Exception[]>(`/admin/exceptions${params}`);
        setExceptions(data);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadTab(tab); }, [tab, lotStatusFilter, orderStatusFilter, exceptionFilter]);

  async function submitQc(event: FormEvent) {
    event.preventDefault();
    if (!qcLotId) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(`/admin/lots/${qcLotId}/quality-check`, {
        method: "POST",
        body: JSON.stringify({
          result: qcResult,
          temperatureCelsius: qcTemp ? Number(qcTemp) : undefined,
          notes: qcNotes || undefined,
        }),
      });
      setQcLotId(null);
      setQcTemp("");
      setQcNotes("");
      setNotice(`Quality check recorded — lot marked as ${qcResult}.`);
      await loadTab("lots");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save quality check.");
    } finally {
      setBusy(false);
    }
  }

  async function orderAction(orderId: string, action: string) {
    setActingOrder(orderId);
    setError("");
    setNotice("");
    try {
      await api(`/admin/orders/${orderId}/${action}`, { method: "POST", body: JSON.stringify({}) });
      setNotice(`Order ${action.replace(/-/g, " ")} recorded.`);
      await loadTab("orders");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update order.");
    } finally {
      setActingOrder(null);
    }
  }

  async function resolveException(id: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(`/admin/exceptions/${id}/resolve`, { method: "PATCH" });
      setNotice("Exception resolved.");
      await loadTab("exceptions");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not resolve exception.");
    } finally {
      setBusy(false);
    }
  }

  const filteredLots = lots.filter((lot) => {
    const q = lotSearch.trim().toLowerCase();
    return !q || `${lot.lotCode} ${lot.productName} ${lot.supplierName}`.toLowerCase().includes(q);
  });

  const tabs: { key: Tab; label: string; icon: string }[] = [
    { key: "stock",      label: "Stock overview",    icon: "◈" },
    { key: "lots",       label: "Lots & QC",         icon: "▤" },
    { key: "orders",     label: "Fulfilment queue",  icon: "↗" },
    { key: "exceptions", label: "Exceptions",        icon: "⚑" },
  ];
  const sellableTotal = stock.reduce((sum, row) => sum + Number(row.sellableQuantity || 0), 0);
  const holdTotal = stock.reduce((sum, row) => sum + Number(row.onQualityHold || 0), 0);
  const lowStockCount = stock.filter((row) => Number(row.sellableQuantity || 0) <= 10).length;

  return (
    <div>
      <div className="worker-page-head">
        <div>
          <p className="worker-eyebrow">OPERATIONS</p>
          <h1>Products &amp; inventory</h1>
          <p>Stock levels, lot quality checks, fulfilment queue and exceptions.</p>
        </div>
      </div>

      {error  && <p className="worker-error"  role="alert">{error}</p>}
      {notice && <p className="worker-notice" role="status">{notice}</p>}

      {/* Tab bar */}
      <nav className="worker-tab-bar" aria-label="Inventory sections">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            className={tab === t.key ? "worker-tab is-active" : "worker-tab"}
            onClick={() => { setTab(t.key); setError(""); setNotice(""); }}
          >
            <span>{t.icon}</span> {t.label}
          </button>
        ))}
      </nav>

      {/* ── STOCK OVERVIEW ─────────────────────────────────────────────── */}
      {tab === "stock" && (
        <section className="worker-card">
          <div className="worker-card-head">
            <div><h2>Live stock by product</h2><p>Sellable = available minus reserved. Quality hold is not for sale.</p></div>
            <button className="worker-refresh" type="button" onClick={() => void loadTab("stock")}>Refresh</button>
          </div>
          {loading ? <p className="worker-empty">Loading…</p> : stock.length === 0 ? (
            <p className="worker-empty">No stock data yet.</p>
          ) : (
            <>
            <div className="worker-stock-summary" aria-label="Inventory summary">
              <article><span>Products tracked</span><strong>{stock.length}</strong><small>Across active catalogue</small></article>
              <article><span>Sellable stock</span><strong>{sellableTotal.toFixed(2)} kg</strong><small>Available to customers</small></article>
              <article><span>Low / out of stock</span><strong>{lowStockCount}</strong><small>{holdTotal.toFixed(2)} kg held for quality</small></article>
            </div>
            <div className="worker-invitation-table">
              <div className="worker-invitation-row is-heading">
                <span>PRODUCT</span><span>SELLABLE (kg)</span><span>RESERVED (kg)</span><span>ON HOLD (kg)</span>
              </div>
              {stock.map((row) => (
                <div className="worker-invitation-row" key={row.productId}>
                  <div className="worker-product-identity"><ProductThumb src={row.imageUrl} name={row.productName} /><strong>{row.productName}</strong></div>
                  <span style={{ color: row.sellableQuantity <= 0 ? "var(--worker-danger)" : row.sellableQuantity <= 10 ? "var(--worker-warn)" : "inherit" }}>
                    {Number(row.sellableQuantity).toFixed(2)}
                  </span>
                  <span>{Number(row.reservedQuantity).toFixed(2)}</span>
                  <span>{Number(row.onQualityHold).toFixed(2)}</span>
                </div>
              ))}
            </div>
            </>
          )}
        </section>
      )}

      {/* ── LOTS & QC ──────────────────────────────────────────────────── */}
      {tab === "lots" && (
        <section className="worker-card">
          <div className="worker-card-head">
            <div><h2>Lots &amp; quality checks</h2><p>Record quality checks on incoming stock.</p></div>
            <select className="worker-filter" value={lotStatusFilter} onChange={(e) => setLotStatusFilter(e.target.value)} aria-label="Filter by lot status">
              <option value="all">All statuses</option>
              <option value="quality_hold">Quality hold</option>
              <option value="available">Available</option>
              <option value="depleted">Depleted</option>
              <option value="rejected">Rejected</option>
              <option value="recalled">Recalled</option>
            </select>
          </div>
          <div className="worker-toolbar">
            <input
              className="worker-search"
              type="search"
              placeholder="Search lot code, product, supplier…"
              value={lotSearch}
              onChange={(e) => setLotSearch(e.target.value)}
              aria-label="Search lots"
            />
          </div>
          {loading ? <p className="worker-empty">Loading…</p> : filteredLots.length === 0 ? (
            <p className="worker-empty">No lots match this filter.</p>
          ) : (
            <div className="worker-staff-list">
              {filteredLots.map((lot) => (
                <article className="worker-staff-row" key={lot.id}>
                  <div className="worker-staff-identity">
                    <div className="worker-product-identity"><ProductThumb src={lot.imageUrl} name={lot.productName} /><span><strong>{lot.lotCode}</strong><small>{lot.productName}</small></span></div>
                    <small>{lot.supplierName} · Received {dateText(lot.receivedAt)}{lot.expiryDate ? ` · Expires ${dateText(lot.expiryDate)}` : ""}</small>
                    {lot.storageLocation && <small>Location: {lot.storageLocation}</small>}
                  </div>
                  <div className="worker-staff-roles">
                    <span className={`worker-role-chip ${lotStatusColour[lot.lotStatus]}`}>{lot.lotStatus.replace(/_/g, " ")}</span>
                    <span className={`worker-role-chip ${qcColour[lot.qcStatus]}`}>QC: {lot.qcStatus}</span>
                  </div>
                  <div className="worker-staff-identity" style={{ textAlign: "right" }}>
                    <span>Sellable: <strong>{Number(lot.sellableQuantity).toFixed(2)} kg</strong></span>
                    <span>Reserved: {Number(lot.reservedQuantity).toFixed(2)} kg</span>
                  </div>
                  {lot.qcStatus === "pending" || lot.lotStatus === "quality_hold" ? (
                    qcLotId === lot.id ? (
                      <form className="worker-qc-form" onSubmit={(e) => void submitQc(e)}>
                        <select value={qcResult} onChange={(e) => setQcResult(e.target.value as typeof qcResult)} aria-label="QC result">
                          <option value="passed">Passed</option>
                          <option value="failed">Failed</option>
                          <option value="quarantined">Quarantined</option>
                        </select>
                        <input type="number" step="0.1" min="-50" max="50" placeholder="Temp °C (optional)" value={qcTemp} onChange={(e) => setQcTemp(e.target.value)} />
                        <input type="text" placeholder="Notes (optional)" maxLength={500} value={qcNotes} onChange={(e) => setQcNotes(e.target.value)} />
                        <div className="worker-fail-actions">
                          <button type="submit" className="worker-primary-action" disabled={busy}>{busy ? "Saving…" : "Save QC result"}</button>
                          <button type="button" onClick={() => setQcLotId(null)}>Cancel</button>
                        </div>
                      </form>
                    ) : (
                      <button type="button" className="worker-primary-action" onClick={() => setQcLotId(lot.id)}>Record QC check</button>
                    )
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ── FULFILMENT QUEUE ───────────────────────────────────────────── */}
      {tab === "orders" && (
        <section className="worker-card">
          <div className="worker-card-head">
            <div><h2>Fulfilment queue</h2><p>Accept, pick, and pack orders for dispatch.</p></div>
            <select className="worker-filter" value={orderStatusFilter} onChange={(e) => setOrderStatusFilter(e.target.value)} aria-label="Filter by order status">
              <option value="placed">Placed (new)</option>
              <option value="accepted">Accepted</option>
              <option value="picking">Picking</option>
              <option value="preparing">Preparing</option>
              <option value="weighed">Weighed</option>
              <option value="packed">Packed</option>
              <option value="ready_for_dispatch">Ready for dispatch</option>
            </select>
          </div>
          {loading ? <p className="worker-empty">Loading…</p> : orders.length === 0 ? (
            <p className="worker-empty">No orders with this status.</p>
          ) : (
            <div className="worker-staff-list">
              {orders.map((order) => {
                const action =
                  order.status === "placed"             ? { key: "accept",        label: "Accept order" }
                  : order.status === "accepted"         ? { key: "start-picking", label: "Start picking" }
                  : order.status === "picking"
                  || order.status === "preparing"       ? { key: "weigh",         label: "Go to weigh (use app)" }
                  : order.status === "weighed"          ? { key: "pack",          label: "Go to pack (use app)" }
                  : order.status === "packed"           ? { key: "ready",         label: "Mark ready for dispatch" }
                  : null;

                return (
                  <article className="worker-staff-row" key={order.id}>
                    <div className="worker-staff-identity">
                      <strong>#{order.orderNumber}</strong>
                      <span>{order.customerName}</span>
                      <small>
                        {order.deliveryDate ? dateText(order.deliveryDate) : "No date"}
                        {order.slotStart ? ` · ${order.slotStart}–${order.slotEnd}` : ""}
                        {" · "}{order.itemCount} item{order.itemCount !== 1 ? "s" : ""}
                      </small>
                    </div>
                    <div className="worker-staff-roles">
                      <span className="worker-role-chip">{order.status.replace(/_/g, " ")}</span>
                    </div>
                    {action && !["weigh", "pack"].includes(action.key) && (
                      <button
                        type="button"
                        className="worker-primary-action"
                        disabled={actingOrder === order.id}
                        onClick={() => void orderAction(order.id, action.key)}
                      >
                        {actingOrder === order.id ? "Saving…" : action.label}
                      </button>
                    )}
                    {action && ["weigh", "pack"].includes(action.key) && (
                      <span className="worker-admin-managed">{action.label}</span>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ── EXCEPTIONS ────────────────────────────────────────────────── */}
      {tab === "exceptions" && (
        <section className="worker-card">
          <div className="worker-card-head">
            <div><h2>Order exceptions</h2><p>Short weights, out-of-stock items, and other issues.</p></div>
            <select className="worker-filter" value={exceptionFilter} onChange={(e) => setExceptionFilter(e.target.value)} aria-label="Filter exceptions">
              <option value="open">Open</option>
              <option value="in_progress">In progress</option>
              <option value="resolved">Resolved</option>
              <option value="all">All</option>
            </select>
          </div>
          {loading ? <p className="worker-empty">Loading…</p> : exceptions.length === 0 ? (
            <p className="worker-empty">No exceptions with this status.</p>
          ) : (
            <div className="worker-staff-list">
              {exceptions.map((ex) => (
                <article className="worker-staff-row" key={ex.id}>
                  <div className="worker-staff-identity">
                    <strong>{ex.type.replace(/_/g, " ")}</strong>
                    <span>Order #{ex.orderNumber}</span>
                    {ex.description && <small>{ex.description}</small>}
                    <small>Raised {dateText(ex.createdAt)}</small>
                  </div>
                  <div className="worker-staff-roles">
                    <span className={`worker-role-chip ${ex.status === "resolved" ? "status-open" : "status-pending"}`}>
                      {ex.status.replace(/_/g, " ")}
                    </span>
                  </div>
                  {ex.status !== "resolved" && (
                    <button
                      type="button"
                      className="worker-primary-action"
                      disabled={busy}
                      onClick={() => void resolveException(ex.id)}
                    >
                      Resolve
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
