# FreshBought Worker Portal

Separate Next.js app for FreshBought staff, administrators, and delivery workers.

## Run locally

The portal defaults to the backend at `http://localhost:5000` and runs on port
`3001`:

```powershell
npm install
npm run dev
```

To point at another backend, set `BACKEND_URL` before starting Next.js. The
browser uses same-origin `/api/auth` and `/api/backend` rewrites; credentials
and database access stay on the backend.

## Access

There is no worker self-signup route. Sign in with an existing FreshBought
account. The app reads that account's own roles and permissions from
`GET /users/me/access`. The support inbox appears only with `support:update`;
the backend also enforces permissions on case reads and staff actions. Delivery,
catalog, and team navigation is shown only when the account has the matching
permission. Those sections are workspace placeholders for future modules.

Administrators with `roles:assign` can invite staff or delivery workers from
the Team Access workspace. Invitations are single-use and expire after 48
hours. Invitees create or sign into an account, verify the invited email, then
accept the invitation before the backend grants the role. Admin is intentionally
not an invitation option; bootstrap administrators by assigning the admin role
through SQL. Public customer signup does not grant worker roles.

Apply `freshbought-backend/src/database/sql_quries/10_worker_invitations.sql`
before using invitations. Set `WORKER_PORTAL_URL` in the backend environment
to the deployed portal origin so email links open the correct app.
