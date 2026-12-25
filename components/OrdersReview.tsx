"use client";

import { useEffect, useState, type FormEvent } from "react";

type OrderItem = {
  cart_item_id: string;
  product_id: string;
  product_name: string;
  sku: string | null;
  image_url: string | null;
  variant_name: string | null;
  prep_name: string | null;
  quantity: number;
  unit: string;
  unit_price: number;
  line_estimate: number;
  stock_kg: number;
};

type OrderDetail = {
  order_id: string;
  order_number: string;
  order_status: string;
  estimated_subtotal: number;
  final_subtotal: number | null;
  delivery_fee: number;
  tax_amount: number;
  total_amount: number;
  currency: string;
  customer_consent: boolean;
  consent_at: string | null;
  placed_at: string;
  updated_at: string;
  address_id: string | null;
  slot_id: string | null;
  customer_email: string;
  customer_name: string | null;
  items: OrderItem[];
};

type OrderListItem = {
  order_id: string;
  order_number: string;
  order_status: string;
  total_amount: number | string;
  currency: string;
  placed_at: string;
  customer_email: string;
};

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/backend${path}`, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(body?.message ?? "Request failed.");
  return body as T;
}

function money(value: number | string | null, currency: string) {
  return `${currency} ${Number(value ?? 0).toFixed(2)}`;
}

function dateText(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

export default function OrdersReview() {
  const [orders, setOrders] = useState<OrderListItem[]>([]);
  const [selected, setSelected] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [adjustments, setAdjustments] = useState<Array<{ itemId: string; newWeightKg: number; newAmount: number }>>([]);
  const [finalTotal, setFinalTotal] = useState(0);

  async function loadOrders() {
    const data = await api<OrderListItem[]>("/orders?limit=100");
    if (!Array.isArray(data)) throw new Error("The orders API returned an invalid response.");
    setOrders(data);
  }

  useEffect(() => {
    let active = true;
    void api<OrderListItem[]>("/orders?limit=100")
      .then((data) => {
        if (!Array.isArray(data)) throw new Error("The orders API returned an invalid response.");
        if (active) setOrders(data);
      })
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : "Failed to load orders.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  function chooseOrder(order: OrderDetail) {
    setSelected(order);
    setAdjustments(order.items.map((item) => ({
      itemId: item.cart_item_id,
      newWeightKg: Number(item.quantity),
      newAmount: Number(item.line_estimate),
    })));
    setFinalTotal(Number(order.total_amount));
    setError("");
    setNotice("");
  }

  async function openReview(orderId: string) {
    setBusy(true);
    setError("");
    try {
      chooseOrder(await api<OrderDetail>(`/orders/review/${orderId}`));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not load this order.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAdjust() {
    if (!selected || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(`/orders/${selected.order_id}/adjust`, {
        method: "PATCH",
        body: JSON.stringify({ adjustments }),
      });
      chooseOrder(await api<OrderDetail>(`/orders/review/${selected.order_id}`));
      await loadOrders();
      setNotice("Order line changes saved. Review the final price before finalizing.");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Adjustment failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleFinalize(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(`/orders/${selected.order_id}/finalize`, {
        method: "PATCH",
        body: JSON.stringify({ finalTotal }),
      });
      chooseOrder(await api<OrderDetail>(`/orders/review/${selected.order_id}`));
      await loadOrders();
      setNotice("Final price saved. The order is ready for customer payment.");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Finalization failed.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <section className="worker-card worker-orders-loading" aria-live="polite">Loading orders…</section>;

  return (
    <div className="worker-orders-page">
      {selected ? (
        <>
          <div className="worker-page-head">
            <div><p className="worker-eyebrow">ORDER REVIEW</p><h1>{selected.order_number}</h1><p>{selected.customer_name || selected.customer_email} · placed {dateText(selected.placed_at)}</p></div>
            <button className="worker-refresh" type="button" onClick={() => { setSelected(null); setError(""); setNotice(""); }}>Back to orders</button>
          </div>
          {error && <p className="worker-error" role="alert">{error}</p>}
          {notice && <p className="worker-notice" role="status">{notice}</p>}
          <div className="worker-order-summary">
            <article><span>Status</span><strong className="worker-order-status">{selected.order_status.replace(/_/g, " ")}</strong></article>
            <article><span>Estimated subtotal</span><strong>{money(selected.estimated_subtotal, selected.currency)}</strong></article>
            <article><span>Order total</span><strong>{money(selected.total_amount, selected.currency)}</strong></article>
          </div>
          <section className="worker-card">
            <div className="worker-card-head"><div><h2>Items in this order</h2><p>Adjust packed weight and line amount before setting the final price.</p></div><span className="worker-count">{selected.items.length} items</span></div>
            <div className="worker-table-wrap">
              <table className="worker-table">
                <thead><tr><th>Product</th><th>Requested</th><th>Estimate</th><th>Final weight</th><th>Line amount</th></tr></thead>
                <tbody>
                  {selected.items.map((item, index) => (
                    <tr key={item.cart_item_id}>
                      <td><div className="worker-order-product">
                        {item.image_url ? <img src={item.image_url} alt="" loading="lazy" /> : <span aria-hidden="true">✳</span>}
                        <div><strong>{item.product_name}</strong><small>{[item.variant_name, item.prep_name].filter(Boolean).join(" · ") || item.sku || "Seafood"}</small></div>
                      </div></td>
                      <td>{Number(item.quantity)} {item.unit}</td>
                      <td>{money(item.line_estimate, selected.currency)}</td>
                      <td><label className="worker-order-input"><span className="worker-visually-hidden">Final weight for {item.product_name}</span><input type="number" step="0.01" min="0.01" value={adjustments[index]?.newWeightKg ?? item.quantity} onChange={(event) => setAdjustments((current) => current.map((value, i) => i === index ? { ...value, newWeightKg: Number(event.target.value) } : value))} /><small>{item.unit}</small></label></td>
                      <td><label className="worker-order-input"><span className="worker-visually-hidden">Final line amount for {item.product_name}</span><input type="number" step="0.01" min="0.01" value={adjustments[index]?.newAmount ?? item.line_estimate} onChange={(event) => setAdjustments((current) => current.map((value, i) => i === index ? { ...value, newAmount: Number(event.target.value) } : value))} /><small>{selected.currency}</small></label></td>
                    </tr>
                  ))}
                  {selected.items.length === 0 && <tr><td colSpan={5}>This order has no saved item details.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="worker-order-actions">
              <button type="button" className="worker-refresh" onClick={() => void handleAdjust()} disabled={busy || selected.items.length === 0}>{busy ? "Saving…" : "Save line changes"}</button>
              <form onSubmit={(event) => void handleFinalize(event)}>
                <label htmlFor="worker-final-total">Final order total</label>
                <div><span>{selected.currency}</span><input id="worker-final-total" type="number" step="0.01" min="0.01" value={finalTotal} onChange={(event) => setFinalTotal(Number(event.target.value))} required /><button type="submit" className="worker-primary-action" disabled={busy || selected.order_status !== "price_adjusted"}>{busy ? "Saving…" : "Finalize order"}</button></div>
                {selected.order_status !== "price_adjusted" && <small>Save line changes first to enable finalization.</small>}
              </form>
            </div>
          </section>
        </>
      ) : (
        <>
          <div className="worker-page-head"><div><p className="worker-eyebrow">CUSTOMER ORDERS</p><h1>Order review</h1><p>Check requested items, adjust packed weights and confirm final prices.</p></div><button className="worker-refresh" type="button" onClick={() => { setLoading(true); void loadOrders().catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not refresh orders.")).finally(() => setLoading(false)); }}>Refresh</button></div>
          {error && <p className="worker-error" role="alert">{error}</p>}
          {notice && <p className="worker-notice" role="status">{notice}</p>}
          <section className="worker-card">
            <div className="worker-card-head"><div><h2>Orders to review</h2><p>{orders.length} recent orders</p></div></div>
            {orders.length === 0 ? <p className="worker-empty">No orders yet. Reserved customer orders will appear here.</p> : <div className="worker-table-wrap"><table className="worker-table"><thead><tr><th>Order</th><th>Customer</th><th>Status</th><th>Total</th><th>Placed</th><th>Action</th></tr></thead><tbody>{orders.map((order) => <tr key={order.order_id}><td><strong>{order.order_number}</strong></td><td>{order.customer_email}</td><td><span className={`worker-payment-status status-${order.order_status}`}>{order.order_status.replace(/_/g, " ")}</span></td><td>{money(order.total_amount, order.currency)}</td><td>{dateText(order.placed_at)}</td><td>{["pending_review", "price_adjusted"].includes(order.order_status) ? <button className="worker-primary-action" type="button" disabled={busy} onClick={() => void openReview(order.order_id)}>{busy ? "Loading…" : "Review order"}</button> : <span>—</span>}</td></tr>)}</tbody></table></div>}
          </section>
        </>
      )}
    </div>
  );
}
