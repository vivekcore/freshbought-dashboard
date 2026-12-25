"use client";

import { useEffect, useState } from "react";

type DeliveryStatus =
  | "pending"
  | "assigned"
  | "picked_up"
  | "in_transit"
  | "delivered"
  | "failed"
  | "returned_to_hub"
  | "cancelled";

type DeliveryTask = {
  delivery_task_id: string;
  order_id: string;
  order_number: string;
  customer_name: string;
  customer_phone: string | null;
  delivery_address: string;
  zone_name: string | null;
  scheduled_date: string | null;
  slot_start: string | null;
  slot_end: string | null;
  delivery_status: DeliveryStatus;
  route_sequence: number | null;
};

const statusText: Record<DeliveryStatus, string> = {
  pending: "Pending",
  assigned: "Assigned",
  picked_up: "Picked up",
  in_transit: "In transit",
  delivered: "Delivered",
  failed: "Failed",
  returned_to_hub: "Returned to hub",
  cancelled: "Cancelled",
};

const nextActions: Partial<Record<DeliveryStatus, { label: string; to: DeliveryStatus }>> = {
  assigned:   { label: "Mark picked up",  to: "picked_up" },
  picked_up:  { label: "Mark in transit", to: "in_transit" },
  in_transit: { label: "Mark delivered",  to: "delivered" },
};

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
  return isNaN(d.getTime())
    ? "—"
    : new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(d);
}

export default function Deliveries({ isAdmin }: { isAdmin: boolean }) {
  const [tasks, setTasks] = useState<DeliveryTask[]>([]);
  const [selected, setSelected] = useState<DeliveryTask | null>(null);
  const [statusFilter, setStatusFilter] = useState("active");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [failReason, setFailReason] = useState("");
  const [showFail, setShowFail] = useState(false);

  async function load() {
    const params = statusFilter === "active"
      ? "status=assigned&status=picked_up&status=in_transit"
      : statusFilter !== "all"
      ? `status=${statusFilter}`
      : "";
    const data = await api<{ items: DeliveryTask[]; total: number }>(
      `/deliveries/tasks${params ? `?${params}` : ""}`,
    );
    setTasks(data.items ?? []);
  }

  useEffect(() => {
    setLoading(true);
    setError("");
    load()
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not load deliveries."))
      .finally(() => setLoading(false));
  }, [statusFilter]);

  async function advance(task: DeliveryTask, to: DeliveryStatus) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(`/deliveries/tasks/${task.delivery_task_id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: to }),
      });
      await load();
      const updated = tasks.find((t) => t.delivery_task_id === task.delivery_task_id);
      if (updated) setSelected({ ...updated, delivery_status: to });
      setNotice(`Delivery marked as ${statusText[to].toLowerCase()}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update delivery.");
    } finally {
      setBusy(false);
    }
  }

  async function markFailed(task: DeliveryTask) {
    if (!failReason.trim()) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(`/deliveries/tasks/${task.delivery_task_id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "failed", issue_description: failReason.trim() }),
      });
      await load();
      setShowFail(false);
      setFailReason("");
      setSelected(null);
      setNotice("Delivery marked as failed.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not mark delivery as failed.");
    } finally {
      setBusy(false);
    }
  }

  const activeCount = tasks.filter((t) =>
    ["assigned", "picked_up", "in_transit"].includes(t.delivery_status),
  ).length;

  return (
    <div>
      <div className="worker-page-head">
        <div>
          <p className="worker-eyebrow">DELIVERY OPERATIONS</p>
          <h1>Deliveries</h1>
          <p>Track and update deliveries for your assigned route.</p>
        </div>
        <span className="worker-head-date">{activeCount} active</span>
      </div>

      {error  && <p className="worker-error"  role="alert">{error}</p>}
      {notice && <p className="worker-notice" role="status">{notice}</p>}

      <div className="worker-workspace">
        <section className="worker-card">
          <div className="worker-card-head">
            <div>
              <h2>Delivery queue</h2>
              <p>{tasks.length} tasks loaded</p>
            </div>
            <select
              className="worker-filter"
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setSelected(null); }}
              aria-label="Filter by status"
            >
              <option value="active">Active (assigned / in transit)</option>
              <option value="pending">Pending assignment</option>
              <option value="delivered">Delivered</option>
              <option value="failed">Failed</option>
              <option value="all">All statuses</option>
            </select>
          </div>

          <div className="worker-case-list">
            {loading ? (
              <p className="worker-empty">Loading deliveries…</p>
            ) : tasks.length === 0 ? (
              <p className="worker-empty">No deliveries match this filter.</p>
            ) : (
              tasks.map((task) => (
                <button
                  key={task.delivery_task_id}
                  type="button"
                  className={selected?.delivery_task_id === task.delivery_task_id ? "worker-case-row is-selected" : "worker-case-row"}
                  onClick={() => { setSelected(task); setShowFail(false); setFailReason(""); }}
                  disabled={busy}
                >
                  <span className="worker-case-top">
                    <span className="worker-case-number">#{task.order_number}</span>
                    <span className={`worker-status status-${task.delivery_status}`}>
                      {statusText[task.delivery_status]}
                    </span>
                  </span>
                  <strong>{task.customer_name}</strong>
                  <span className="worker-case-meta">
                    <span>{task.delivery_address}</span>
                    <span>{task.scheduled_date ? dateText(task.scheduled_date) : "—"}</span>
                  </span>
                </button>
              ))
            )}
          </div>
        </section>

        <section className="worker-card">
          <div className="worker-card-head">
            <div>
              <h2>Delivery details</h2>
              <p>Select a task to update its status.</p>
            </div>
          </div>

          {selected ? (
            <div className="worker-detail">
              <div className="worker-detail-title">
                <div>
                  <span className="worker-detail-number">#{selected.order_number}</span>
                  <h3>{selected.customer_name}</h3>
                  {selected.customer_phone && <p>{selected.customer_phone}</p>}
                </div>
                <span className={`worker-status status-${selected.delivery_status}`}>
                  {statusText[selected.delivery_status]}
                </span>
              </div>

              <div className="worker-detail-meta">
                {selected.zone_name    && <span className="worker-pill">Zone: {selected.zone_name}</span>}
                {selected.scheduled_date && <span className="worker-pill">Date: {dateText(selected.scheduled_date)}</span>}
                {selected.slot_start   && <span className="worker-pill">Slot: {selected.slot_start}–{selected.slot_end}</span>}
                {selected.route_sequence != null && <span className="worker-pill">Stop #{selected.route_sequence}</span>}
              </div>

              <div className="worker-detail-address">
                <p className="worker-eyebrow">DELIVERY ADDRESS</p>
                <p>{selected.delivery_address}</p>
              </div>

              {/* Primary action button */}
              {nextActions[selected.delivery_status] && (
                <button
                  className="worker-primary-action"
                  disabled={busy}
                  onClick={() => void advance(selected, nextActions[selected.delivery_status]!.to)}
                >
                  {nextActions[selected.delivery_status]!.label} ↗
                </button>
              )}

              {/* Fail delivery */}
              {["assigned", "picked_up", "in_transit"].includes(selected.delivery_status) && (
                <>
                  {!showFail ? (
                    <button
                      className="worker-remove-access"
                      type="button"
                      onClick={() => setShowFail(true)}
                    >
                      Report delivery failure
                    </button>
                  ) : (
                    <div className="worker-fail-form">
                      <label htmlFor="fail-reason">Reason for failure</label>
                      <textarea
                        id="fail-reason"
                        rows={2}
                        value={failReason}
                        onChange={(e) => setFailReason(e.target.value)}
                        placeholder="e.g. Customer not home, address not found…"
                        maxLength={500}
                      />
                      <div className="worker-fail-actions">
                        <button
                          type="button"
                          className="worker-remove-access"
                          disabled={busy || !failReason.trim()}
                          onClick={() => void markFailed(selected)}
                        >
                          {busy ? "Saving…" : "Confirm failure"}
                        </button>
                        <button type="button" onClick={() => { setShowFail(false); setFailReason(""); }}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="worker-detail-empty">
              <span>⌖</span>
              <strong>Select a delivery task</strong>
              <p>Address, time slot, and status actions will appear here.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
