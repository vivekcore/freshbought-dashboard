"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import TeamAccess from "@/components/TeamAccess";

type RoleAccess = { role_name: string; permissions: Record<string, string[]> };
type Worker = { id: string; name: string; email: string };
type Status =
  "open" | "in_progress" | "waiting_for_customer" | "resolved" | "closed";
type SupportCase = {
  support_case_id: string;
  case_number: string;
  user_name: string;
  user_email: string;
  case_type: string;
  priority: string;
  subject: string;
  description: string;
  case_status: Status;
  opened_at: string | null;
  updated_at: string | null;
  message_count: number;
  order_number: string | null;
};
type Message = {
  message_id: string;
  sender_name: string | null;
  sender_email: string | null;
  message: string;
  attachment_url: string | null;
  sent_at: string | null;
};
type CaseDetails = SupportCase & { messages: Message[] };
type Page = "support" | "deliveries" | "catalog" | "team";

const statusText: Record<Status, string> = {
  open: "Open",
  in_progress: "In progress",
  waiting_for_customer: "Waiting for customer",
  resolved: "Resolved",
  closed: "Closed",
};
const statusOptions: Status[] = [
  "open",
  "in_progress",
  "waiting_for_customer",
  "resolved",
  "closed",
];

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

function dateText(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(date);
}

function mergePermissions(roles: RoleAccess[]) {
  return roles.reduce<Record<string, string[]>>((merged, role) => {
    for (const [resource, actions] of Object.entries(role.permissions ?? {}))
      merged[resource] = [
        ...new Set([...(merged[resource] ?? []), ...actions]),
      ];
    return merged;
  }, {});
}

function hasAdminRole(roles: RoleAccess[]) {
  return roles.some((role) => role.role_name?.trim().toLowerCase() === "admin");
}

export default function WorkerHomePage() {
  const router = useRouter();
  const [worker, setWorker] = useState<Worker | null>(null);
  const [permissions, setPermissions] = useState<Record<string, string[]>>({});
  const [cases, setCases] = useState<SupportCase[]>([]);
  const [selected, setSelected] = useState<CaseDetails | null>(null);
  const [page, setPage] = useState<Page>("support");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [reply, setReply] = useState("");
  const [editStatus, setEditStatus] = useState<Status>("open");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const canSupport = permissions.support?.includes("update") ?? false;
  const canDeliver = permissions.deliveries?.includes("update") ?? false;
  const canManagePeople = permissions.roles?.includes("assign") ?? false;
  const canManageCatalog = permissions.products?.includes("update") ?? false;
  const isWorker =
    isAdmin || canSupport || canDeliver || canManagePeople || canManageCatalog;

  async function loadCases() {
    const result = await api<{ items: SupportCase[] }>(
      "/support/manage/cases?limit=100&offset=0",
    );
    setCases(result.items);
  }

  async function loadDetail(caseId: string) {
    const detail = await api<CaseDetails>(`/support/manage/cases/${caseId}`);
    setSelected(detail);
    setEditStatus(detail.case_status);
  }

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const { data } = await authClient.getSession();
        if (!data?.user) {
          router.replace("/login");
          return;
        }
        const current = {
          id: data.user.id,
          name: data.user.name,
          email: data.user.email,
        };
        const roles = await api<RoleAccess[]>("/users/me/access");
        const currentPermissions = mergePermissions(roles);
        if (!active) return;
        setWorker(current);
        setPermissions(currentPermissions);
        setIsAdmin(hasAdminRole(roles));
        if (currentPermissions.support?.includes("update")) await loadCases();
      } catch (e) {
        if (!active) return;
        if ((e as { status?: number })?.status === 401)
          router.replace("/login");
        else
          setError(
            e instanceof Error ? e.message : "Could not load workspace access.",
          );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [router]);

  const filteredCases = useMemo(
    () =>
      cases.filter((item) => {
        const matchesStatus =
          statusFilter === "all" || item.case_status === statusFilter;
        const query = search.trim().toLowerCase();
        return (
          matchesStatus &&
          (!query ||
            `${item.case_number} ${item.subject} ${item.user_name} ${item.user_email}`
              .toLowerCase()
              .includes(query))
        );
      }),
    [cases, search, statusFilter],
  );

  async function selectCase(item: SupportCase) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await loadDetail(item.support_case_id);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not load this support case.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function updateStatus(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(`/support/manage/cases/${selected.support_case_id}`, {
        method: "PATCH",
        body: JSON.stringify({ case_status: editStatus }),
      });
      await Promise.all([loadCases(), loadDetail(selected.support_case_id)]);
      setNotice("Case status updated.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update this case.");
    } finally {
      setBusy(false);
    }
  }

  async function sendReply(event: FormEvent) {
    event.preventDefault();
    if (!selected || !reply.trim()) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(`/support/manage/cases/${selected.support_case_id}/messages`, {
        method: "POST",
        body: JSON.stringify({ message: reply.trim() }),
      });
      await Promise.all([loadCases(), loadDetail(selected.support_case_id)]);
      setReply("");
      setNotice("Reply sent to the customer.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send the reply.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await authClient.signOut();
    router.replace("/login");
    router.refresh();
  }

  if (loading)
    return (
      <main className="worker-access">
        <p>Checking your FreshBought account…</p>
      </main>
    );
  if (!worker) return null;
  if (!isWorker)
    return (
      <main className="worker-access">
        <span className="worker-brand-mark">✳</span>
        <h1>This workspace is for FreshBought team members</h1>
        <p>
          Your current account doesn’t have staff, admin, or delivery
          permissions. Ask an administrator if you think this is a mistake.
        </p>
        <button
          className="worker-primary-action"
          onClick={() => void signOut()}
        >
          Sign out
        </button>
      </main>
    );

  const navItems: {
    key: Page;
    label: string;
    icon: string;
    enabled: boolean;
  }[] = [
    { key: "support", label: "Support inbox", icon: "▤", enabled: canSupport },
    { key: "deliveries", label: "Deliveries", icon: "⌖", enabled: canDeliver },
    {
      key: "catalog",
      label: "Products & inventory",
      icon: "◈",
      enabled: canManageCatalog,
    },
    {
      key: "team",
      label: "Team & access",
      icon: "♙",
      enabled: canManagePeople,
    },
  ];
  const shownCases = cases.filter(
    (item) =>
      item.case_status === "open" ||
      item.case_status === "in_progress" ||
      item.case_status === "waiting_for_customer",
  );
  const openCount = cases.filter((item) => item.case_status === "open").length;
  const progressCount = cases.filter(
    (item) => item.case_status === "in_progress",
  ).length;
  const waitingCount = cases.filter(
    (item) => item.case_status === "waiting_for_customer",
  ).length;
  const resolvedCount = cases.filter(
    (item) => item.case_status === "resolved" || item.case_status === "closed",
  ).length;
  const activeModule =
    navItems.find((item) => item.enabled && item.key === page) ??
    navItems.find((item) => item.enabled);

  return (
    <main className="worker-app">
      <aside className="worker-sidebar">
        <div className="worker-brand">
          <span className="worker-brand-mark">✳</span>
          <span>
            freshbought<small>TEAM WORKSPACE</small>
          </span>
        </div>
        <p className="worker-nav-label">WORKSPACE</p>
        <nav className="worker-nav" aria-label="Worker workspace">
          {navItems.map(
            (item) =>
              item.enabled && (
                <button
                  type="button"
                  key={item.key}
                  className={page === item.key ? "is-active" : ""}
                  onClick={() => {
                    setPage(item.key);
                    setSelected(null);
                    setError("");
                    setNotice("");
                  }}
                >
                  <span>{item.icon}</span>
                  {item.label}
                </button>
              ),
          )}
        </nav>
        <div className="worker-sidebar-bottom">
          <div className="worker-user">
            <span className="worker-avatar">
              {worker.name.trim().charAt(0).toUpperCase()}
            </span>
            <span className="worker-user-info">
              <strong>{worker.name}</strong>
              <small>{worker.email}</small>
            </span>
          </div>
          <button
            className="worker-signout"
            type="button"
            onClick={() => void signOut()}
          >
            Sign out ↗
          </button>
        </div>
      </aside>
      <section className="worker-main">
        <header className="worker-topbar">
          <span className="worker-breadcrumb">
            FreshBought / <strong>{activeModule?.label ?? "Workspace"}</strong>
          </span>
          <span className="worker-top-status">Workspace secure</span>
        </header>
        <div className="worker-content">
          {error && (
            <p className="worker-error" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="worker-notice" role="status">
              {notice}
            </p>
          )}
          {page === "support" && canSupport ? (
            <>
              <div className="worker-page-head">
                <div>
                  <p className="worker-eyebrow">CUSTOMER CARE</p>
                  <h1>Support inbox</h1>
                  <p>
                    Review customer requests and keep every conversation moving.
                  </p>
                </div>
                <span className="worker-head-date">Updated just now</span>
              </div>
              <div className="worker-stat-row">
                <article className="worker-stat">
                  <span className="worker-stat-label">
                    New requests <span className="worker-stat-icon">✳</span>
                  </span>
                  <strong>{openCount}</strong>
                </article>
                <article className="worker-stat">
                  <span className="worker-stat-label">
                    In progress <span className="worker-stat-icon">↗</span>
                  </span>
                  <strong>{progressCount}</strong>
                </article>
                <article className="worker-stat">
                  <span className="worker-stat-label">
                    Waiting on customer{" "}
                    <span className="worker-stat-icon">◷</span>
                  </span>
                  <strong>{waitingCount}</strong>
                </article>
                <article className="worker-stat">
                  <span className="worker-stat-label">
                    Resolved / closed{" "}
                    <span className="worker-stat-icon">✓</span>
                  </span>
                  <strong>{resolvedCount}</strong>
                </article>
              </div>
              <div className="worker-workspace">
                <section className="worker-card">
                  <div className="worker-card-head">
                    <div>
                      <h2>Customer requests</h2>
                      <p>{cases.length} cases visible to your role</p>
                    </div>
                    <span className="worker-count">
                      {shownCases.length} active
                    </span>
                  </div>
                  <div className="worker-toolbar">
                    <input
                      className="worker-search"
                      type="search"
                      placeholder="Search case, subject, customer…"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      aria-label="Search support cases"
                    />
                    <select
                      className="worker-filter"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      aria-label="Filter by status"
                    >
                      <option value="all">All statuses</option>
                      {statusOptions.map((status) => (
                        <option key={status} value={status}>
                          {statusText[status]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="worker-case-list">
                    {filteredCases.length ? (
                      filteredCases.map((item) => (
                        <button
                          type="button"
                          key={item.support_case_id}
                          className={
                            selected?.support_case_id === item.support_case_id
                              ? "worker-case-row is-selected"
                              : "worker-case-row"
                          }
                          onClick={() => void selectCase(item)}
                          disabled={busy}
                        >
                          <span className="worker-case-top">
                            <span className="worker-case-number">
                              {item.case_number}
                            </span>
                            <span
                              className={`worker-status status-${item.case_status}`}
                            >
                              {statusText[item.case_status]}
                            </span>
                          </span>
                          <strong>{item.subject}</strong>
                          <span className="worker-case-meta">
                            <span>{item.user_name}</span>
                            <span>{dateText(item.updated_at)}</span>
                          </span>
                        </button>
                      ))
                    ) : (
                      <p className="worker-empty">
                        No support requests match this filter.
                      </p>
                    )}
                  </div>
                </section>
                <section className="worker-card">
                  <div className="worker-card-head">
                    <div>
                      <h2>Case details</h2>
                      <p>Review the request and reply to the customer.</p>
                    </div>
                  </div>
                  {selected ? (
                    <div className="worker-detail">
                      <div className="worker-detail-title">
                        <div>
                          <span className="worker-detail-number">
                            {selected.case_number}
                          </span>
                          <h3>{selected.subject}</h3>
                          <p>
                            {selected.user_name} · {selected.user_email}
                          </p>
                        </div>
                        <span
                          className={`worker-status status-${selected.case_status}`}
                        >
                          {statusText[selected.case_status]}
                        </span>
                      </div>
                      <div className="worker-detail-meta">
                        <span className="worker-pill">
                          {selected.case_type.replaceAll("_", " ")}
                        </span>
                        <span className="worker-pill">
                          Priority: {selected.priority}
                        </span>
                        <span className="worker-pill">
                          Opened {dateText(selected.opened_at)}
                        </span>
                        {selected.order_number && (
                          <span className="worker-pill">
                            Order {selected.order_number}
                          </span>
                        )}
                      </div>
                      <form
                        className="worker-admin-controls"
                        onSubmit={(e) => void updateStatus(e)}
                      >
                        <select
                          value={editStatus}
                          onChange={(e) =>
                            setEditStatus(e.target.value as Status)
                          }
                          aria-label="Update case status"
                        >
                          {statusOptions.map((status) => (
                            <option value={status} key={status}>
                              {statusText[status]}
                            </option>
                          ))}
                        </select>
                        <button
                          type="submit"
                          disabled={busy || editStatus === selected.case_status}
                        >
                          Update status
                        </button>
                      </form>
                      <p className="worker-thread-title">
                        Conversation · {selected.messages.length} messages
                      </p>
                      <div className="worker-thread" aria-live="polite">
                        {selected.messages.map((message) => (
                          <article
                            className={
                              message.sender_email?.toLowerCase() ===
                              worker.email.toLowerCase()
                                ? "worker-message is-staff"
                                : "worker-message"
                            }
                            key={message.message_id}
                          >
                            <div className="worker-message-head">
                              <strong>
                                {message.sender_email?.toLowerCase() ===
                                worker.email.toLowerCase()
                                  ? "You · FreshBought support"
                                  : message.sender_name || "Customer"}
                              </strong>
                              <time>{dateText(message.sent_at)}</time>
                            </div>
                            <p>{message.message}</p>
                            {message.attachment_url && (
                              <a
                                href={message.attachment_url}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <img
                                  src={message.attachment_url}
                                  alt="Customer attachment"
                                />
                              </a>
                            )}
                          </article>
                        ))}
                      </div>
                      {selected.case_status !== "closed" && (
                        <form
                          className="worker-reply"
                          onSubmit={(e) => void sendReply(e)}
                        >
                          <label htmlFor="worker-reply-message">
                            Reply to customer
                          </label>
                          <textarea
                            id="worker-reply-message"
                            rows={3}
                            value={reply}
                            onChange={(e) => setReply(e.target.value)}
                            placeholder="Write a clear response…"
                            maxLength={5000}
                            required
                          />
                          <button disabled={busy || !reply.trim()}>
                            {busy ? "Sending…" : "Send reply"}
                          </button>
                        </form>
                      )}
                    </div>
                  ) : (
                    <div className="worker-detail-empty">
                      <span>▤</span>
                      <strong>Select a customer request</strong>
                      <p>
                        Case details, conversation history, attachments, and
                        staff actions will appear here.
                      </p>
                    </div>
                  )}
                </section>
              </div>
            </>
          ) : (
            <div>
              {page !== "team" ? (
                <div className=" worker-access">
                  <span className="worker-brand-mark">
                    {activeModule?.icon ?? "✳"}
                  </span>
                  <h1>{activeModule?.label ?? "Workspace"}</h1>
                  <p>
                    This section is reserved for the roles shown in your access
                    settings and is ready for its workflow to be added.
                  </p>
                </div>
              ) : (
                <></>
              )}
            </div>
          )}
          {page === "team" && canManagePeople && <TeamAccess />}
        </div>
      </section>
    </main>
  );
}
