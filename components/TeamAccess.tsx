"use client";

import { useEffect, useState, type FormEvent } from "react";

type WorkerRole = "staff" | "driver";
type TeamRole = WorkerRole | "admin";
type Invitation = {
  invitation_id: string;
  email: string;
  role: WorkerRole;
  status: "pending" | "expired" | "accepted";
  expires_at: string;
  created_at: string;
  accepted_at?: string | null;
};
type StaffMember = {
  id: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  status: string | null;
  roles: TeamRole[];
  created_at: string | null;
};

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/backend${path}`, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(body?.message ?? "Could not load team access.");
  return body as T;
}

function date(value: string | null) {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? "—"
    : new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(parsed);
}

function currentWorkerRole(member: StaffMember): WorkerRole {
  return member.roles.includes("driver") ? "driver" : "staff";
}

export default function TeamAccess() {
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [roleChoices, setRoleChoices] = useState<Record<string, WorkerRole>>(
    {},
  );
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<WorkerRole>("staff");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [actingOn, setActingOn] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    const [invitationItems, staffItems] = await Promise.all([
      api<Invitation[]>("/workers/invitations"),
      api<StaffMember[]>("/workers/staff"),
    ]);
    setInvitations(invitationItems);
    setStaff(staffItems);
    setRoleChoices(
      Object.fromEntries(
        staffItems.map((member) => [member.id, currentWorkerRole(member)]),
      ),
    );
  }

  useEffect(() => {
    let active = true;
    void Promise.all([
      api<Invitation[]>("/workers/invitations"),
      api<StaffMember[]>("/workers/staff"),
    ])
      .then(([invitationItems, staffItems]) => {
        if (!active) return;
        setInvitations(invitationItems);
        setStaff(staffItems);
        setRoleChoices(
          Object.fromEntries(
            staffItems.map((member) => [member.id, currentWorkerRole(member)]),
          ),
        );
      })
      .catch((e: unknown) => {
        if (active)
          setError(e instanceof Error ? e.message : "Could not load the team.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function invite(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const created = await api<Invitation>("/workers/invitations", {
        method: "POST",
        body: JSON.stringify({ email: email.trim().toLowerCase(), role }),
      });
      await load();
      setEmail("");
      setNotice(`Invitation sent to ${created.email}. It expires in 48 hours.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send invitation.");
    } finally {
      setBusy(false);
    }
  }

  async function updateRole(member: StaffMember) {
    const nextRole = roleChoices[member.id] ?? currentWorkerRole(member);
    setActingOn(member.id);
    setError("");
    setNotice("");
    try {
      await api(`/workers/staff/${member.id}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role: nextRole }),
      });
      await load();
      setNotice(`${member.full_name} is now assigned to the ${nextRole} role.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update this role.");
    } finally {
      setActingOn(null);
    }
  }

  async function removeAccess(member: StaffMember) {
    if (
      !window.confirm(
        `Remove worker portal access for ${member.full_name}? Their customer account will remain active.`,
      )
    )
      return;
    setActingOn(member.id);
    setError("");
    setNotice("");
    try {
      await api(`/workers/staff/${member.id}/role`, { method: "DELETE" });
      await load();
      setNotice(`Worker portal access was removed for ${member.full_name}.`);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not remove worker access.",
      );
    } finally {
      setActingOn(null);
    }
  }

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not refresh the team.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="worker-team-page">
      <div className="worker-page-head">
        <div>
          <p className="worker-eyebrow">ADMINISTRATION</p>
          <h1>Team &amp; access</h1>
          <p>Invite team members and manage worker roles.</p>
        </div>
      </div>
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
      <div className="worker-team-grid">
        <section className="worker-card worker-invite-card">
          <div className="worker-card-head">
            <div>
              <h2>Invite a team member</h2>
              <p>Each invitation is single-use and expires after 48 hours.</p>
            </div>
            <span className="worker-count">EMAIL INVITE</span>
          </div>
          <form className="worker-invite-form" onSubmit={(e) => void invite(e)}>
            <label>
              Work email
              <input
                type="email"
                autoComplete="email"
                placeholder="person@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>
            <label>
              Workspace role
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as WorkerRole)}
              >
                <option value="staff">Staff · support and operations</option>
                <option value="driver">Delivery · driver workspace</option>
              </select>
            </label>
            <div className="worker-invite-security">
              <span aria-hidden="true">◇</span>
              <p>
                Staff can read and update support cases. Drivers can read and
                update assigned delivery work. Admin access stays SQL-managed.
              </p>
            </div>
            <button className="worker-primary-action" disabled={busy}>
              {busy ? "Sending invitation…" : "Send invitation"}
              <span aria-hidden="true"> ↗</span>
            </button>
          </form>
        </section>
        <section className="worker-card worker-invitation-list">
          <div className="worker-card-head">
            <div>
              <h2>Recent invitations</h2>
              <p>{invitations.length} most recent</p>
            </div>
            <button
              className="worker-refresh"
              type="button"
              onClick={() => void refresh()}
            >
              Refresh
            </button>
          </div>
          {loading ? (
            <p className="worker-empty">Loading invitations…</p>
          ) : invitations.length === 0 ? (
            <p className="worker-empty">
              No invitations yet. Invite a team member to get started.
            </p>
          ) : (
            <div className="worker-invitation-table">
              <div className="worker-invitation-row is-heading">
                <span>TEAM MEMBER</span>
                <span>ROLE</span>
                <span>STATUS</span>
                <span>EXPIRES</span>
              </div>
              {invitations.map((item) => (
                <div className="worker-invitation-row" key={item.invitation_id}>
                  <strong>{item.email}</strong>
                  <span className="worker-role-label">{item.role}</span>
                  <span
                    className={`worker-invite-status invite-${item.status}`}
                  >
                    {item.status}
                  </span>
                  <time>
                    {item.status === "accepted"
                      ? `Joined ${date(item.accepted_at ?? item.created_at)}`
                      : date(item.expires_at)}
                  </time>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section
        className="worker-card worker-staff-directory"
        aria-labelledby="worker-staff-title"
      >
        <div className="worker-card-head">
          <div>
            <h2 id="worker-staff-title">Staff directory</h2>
            <p>{staff.length} staff, admin, and delivery accounts</p>
          </div>
          <span className="worker-count">ROLE MANAGEMENT</span>
        </div>
        {loading ? (
          <p className="worker-empty">Loading staff directory…</p>
        ) : staff.length === 0 ? (
          <p className="worker-empty">
            No worker accounts yet. Accepted invitations will appear here.
          </p>
        ) : (
          <div className="worker-staff-list">
            {staff.map((member) => {
              const isAdmin = member.roles.includes("admin");
              const initials =
                member.full_name.trim().slice(0, 1).toUpperCase() || "?";
              return (
                <article className="worker-staff-row" key={member.id}>
                  <span className="worker-staff-avatar" aria-hidden="true">
                    <span>{initials}</span>
                    {member.avatar_url && (
                      <img
                        src={member.avatar_url}
                        alt=""
                        loading="lazy"
                        onError={(event) => {
                          event.currentTarget.style.display = "none";
                        }}
                      />
                    )}
                  </span>
                  <div className="worker-staff-identity">
                    <strong>{member.full_name}</strong>
                    <span>{member.email}</span>
                    <small>
                      {member.status ?? "Status unavailable"} · Joined{" "}
                      {date(member.created_at)}
                    </small>
                  </div>
                  <div
                    className="worker-staff-roles"
                    aria-label="Assigned roles"
                  >
                    {member.roles.map((memberRole) => (
                      <span
                        className={`worker-role-chip role-${memberRole}`}
                        key={memberRole}
                      >
                        {memberRole === "driver" ? "Delivery" : memberRole}
                      </span>
                    ))}
                  </div>
                  {isAdmin ? (
                    <span className="worker-admin-managed">SQL managed</span>
                  ) : (
                    <div className="worker-staff-actions">
                      <label
                        className="worker-visually-hidden"
                        htmlFor={`role-${member.id}`}
                      >
                        Role for {member.full_name}
                      </label>
                      <select
                        id={`role-${member.id}`}
                        value={
                          roleChoices[member.id] ?? currentWorkerRole(member)
                        }
                        onChange={(e) =>
                          setRoleChoices({
                            ...roleChoices,
                            [member.id]: e.target.value as WorkerRole,
                          })
                        }
                        disabled={actingOn === member.id}
                      >
                        <option value="staff">Staff</option>
                        <option value="driver">Delivery</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => void updateRole(member)}
                        disabled={
                          actingOn === member.id ||
                          (roleChoices[member.id] ??
                            currentWorkerRole(member)) ===
                            currentWorkerRole(member)
                        }
                      >
                        {actingOn === member.id ? "Saving…" : "Save role"}
                      </button>
                      <button
                        className="worker-remove-access"
                        type="button"
                        onClick={() => void removeAccess(member)}
                        disabled={actingOn === member.id}
                      >
                        Remove access
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
