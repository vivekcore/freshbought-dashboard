"use client";

import { useEffect, useState, type FormEvent } from "react";

type Payment = {
  payment_id: string;
  order_id: string;
  user_id: string;
  email: string;
  payment_provider: string;
  provider_payment_id: string | null;
  payment_status: string;
  authorized_amount: number;
  captured_amount: number;
  refunded_amount: number;
  currency: string;
  created_at: string;
};

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/backend${path}`, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok)
    throw Object.assign(new Error(body?.message ?? "Request failed."), {
      status: response.status,
    });
  return body as T;
}

export default function Payments({ canRefund }: { canRefund?: boolean }) {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refunding, setRefunding] = useState<string | null>(null);
  const [refundAmounts, setRefundAmounts] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");

  async function loadPayments() {
    setPayments(await api<Payment[]>("/payments?limit=100"));
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await api<Payment[]>("/payments?limit=100");
        if (active) setPayments(data);
      } catch (e: unknown) {
        if (active) setError(e instanceof Error ? e.message : "Could not load payments.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const remaining = (payment: Payment) =>
    Math.max(0, Number(payment.captured_amount ?? 0) - Number(payment.refunded_amount ?? 0));

  async function refreshPayments() {
    setRefreshing(true);
    setError("");
    try {
      await loadPayments();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not load payments.");
    } finally {
      setRefreshing(false);
    }
  }

  async function handleRefund(event: FormEvent<HTMLFormElement>, payment: Payment) {
    event.preventDefault();
    const amount = Number(refundAmounts[payment.payment_id] ?? remaining(payment).toFixed(2));
    if (!Number.isFinite(amount) || amount <= 0 || amount > remaining(payment)) {
      setError("Enter a refund amount within the available balance.");
      return;
    }
    setRefunding(payment.payment_id);
    setError("");
    setNotice("");
    try {
      await api("/refunds", {
        method: "POST",
        body: JSON.stringify({ paymentId: payment.payment_id, amount }),
      });
      setNotice("Refund submitted. Final payment totals update after Stripe confirms the refund.");
      await loadPayments();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Refund failed. Try again.");
    } finally {
      setRefunding(null);
    }
  }

  const visiblePayments = payments.filter((payment) => {
    const matchesQuery = `${payment.payment_id} ${payment.order_id} ${payment.email}`
      .toLowerCase().includes(query.toLowerCase());
    return matchesQuery && (status === "all" || payment.payment_status === status);
  });
  const totalCaptured = payments.reduce((sum, payment) => sum + Number(payment.captured_amount ?? 0), 0);
  const totalRefunded = payments.reduce((sum, payment) => sum + Number(payment.refunded_amount ?? 0), 0);

  if (loading) return <main className="worker-access"><p>Loading payments…</p></main>;

  return (
    <section>
      <div className="worker-page-heading">
        <div><h1>Payments</h1><p>Backend payment activity and refund management.</p></div>
        <button type="button" onClick={() => void refreshPayments()} disabled={refreshing}>{refreshing ? "Refreshing…" : "Refresh"}</button>
      </div>
      <div className="worker-stat-grid">
        <article className="worker-stat-card"><span>Transactions</span><strong>{payments.length}</strong></article>
        <article className="worker-stat-card"><span>Captured</span><strong>CAD {totalCaptured.toFixed(2)}</strong></article>
        <article className="worker-stat-card"><span>Refunded</span><strong>CAD {totalRefunded.toFixed(2)}</strong></article>
      </div>
      {error && <p className="worker-error" role="alert">{error}</p>}
      {notice && <p className="worker-notice" role="status">{notice}</p>}
      <div className="worker-payment-filters">
        <input aria-label="Search payments" placeholder="Search payment, order or customer" value={query} onChange={(event) => setQuery(event.target.value)} />
        <select aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="all">All statuses</option>
          {[...new Set(payments.map((payment) => payment.payment_status))].sort().map((item) => <option key={item} value={item}>{item.replaceAll("_", " ")}</option>)}
        </select>
      </div>
      <div className="worker-table-wrap">
        <table className="worker-table">
          <thead><tr><th>Payment ID</th><th>Order ID</th><th>Customer</th><th>Status</th><th>Captured</th><th>Refunded</th><th>Available</th><th>Action</th></tr></thead>
          <tbody>
            {visiblePayments.map((payment) => {
              const available = remaining(payment);
              const canRefundPayment = canRefund !== false && available > 0 && ["captured", "partially_refunded"].includes(payment.payment_status) && Boolean(payment.provider_payment_id);
              return (
                <tr key={payment.payment_id}>
                  <td title={payment.payment_id}>{payment.payment_id.slice(0, 8)}…</td>
                  <td title={payment.order_id}>{payment.order_id.slice(0, 8)}…</td>
                  <td>{payment.email}</td>
                  <td><span className={`worker-payment-status status-${payment.payment_status}`}>{payment.payment_status.replaceAll("_", " ")}</span></td>
                  <td>{payment.currency.toUpperCase()} {Number(payment.captured_amount ?? 0).toFixed(2)}</td>
                  <td>{payment.currency.toUpperCase()} {Number(payment.refunded_amount ?? 0).toFixed(2)}</td>
                  <td>{payment.currency.toUpperCase()} {available.toFixed(2)}</td>
                  <td>{canRefundPayment ? (
                    <form onSubmit={(event) => void handleRefund(event, payment)}>
                      <label>Refund amount
                        <input type="number" step="0.01" min="0.01" max={available} value={refundAmounts[payment.payment_id] ?? available.toFixed(2)} onChange={(event) => setRefundAmounts((current) => ({ ...current, [payment.payment_id]: event.target.value }))} required />
                      </label>
                      <button type="submit" disabled={refunding === payment.payment_id}>{refunding === payment.payment_id ? "Refunding…" : "Refund"}</button>
                    </form>
                  ) : <span>—</span>}</td>
                </tr>
              );
            })}
            {visiblePayments.length === 0 && <tr><td colSpan={8}>No payments match these filters.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
