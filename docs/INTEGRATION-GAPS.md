# Dashboard integration status

This document records the dashboard features that are connected to the current FreshBought backend and the gaps that require backend work. The dashboard repository is the only repository changed by this branch.

## Connected features

| Dashboard area | Backend routes used | Status |
| --- | --- | --- |
| Operations overview | `GET /admin/orders`, `GET /admin/stock`, `GET /admin/exceptions`, `GET /payments`, `GET /support/cases` | Connected using the current role permissions and API response shapes. |
| Order review | `GET /orders`, `GET /orders/review/:id`, `PATCH /orders/:id/adjust`, `PATCH /orders/:id/finalize` | Existing workflow retained. |
| Fulfilment queue | `GET /admin/orders` and the `/admin/orders/:id/*` actions | Existing inventory workspace retains queue, picking, preparation, weighing, packing, ready, substitution and exception operations. |
| Inventory | `GET /admin/stock`, `GET /admin/lots`, lot quality-check/adjust/recall routes | Existing workspace retained. |
| Procurement | `/admin/suppliers`, `/admin/purchase-orders`, `/admin/products` | Supplier directory, supplier creation, purchase-order creation and status transitions added. |
| Payments | `GET /payments` | Read-only payment records and totals. |
| Support | `GET /support/cases`, `GET /support/cases/:id`, management update and staff-message routes | Read routes aligned with the backend controller; management actions remain permission-gated. |
| Team access | `/workers/staff`, `/workers/invitations` | Existing staff and invitation workspace retained. |

## Backend changes required before enabling more operations

### 1. Delivery management

The connected backend does not currently register a delivery module/controller. The existing dashboard's former delivery component called routes that are not present in the backend:

- `GET /deliveries/tasks`
- `PATCH /deliveries/tasks/:id/status`

Dispatch also needs a documented assignment/availability API if admins should assign drivers. The dashboard now displays an explicit integration notice rather than presenting a broken or simulated workflow.

Recommended backend scope: delivery task read/list filters, driver assignment, allowed status transitions, proof-of-delivery/failure reason, timestamps, and audit events. Keep driver access limited to assigned tasks.

### 2. Refunds and payment reconciliation

The current payments controller exposes checkout, session verification, payment status and payment listing. It does not expose a refund endpoint. The Stripe documentation also states that refund webhook handling is not implemented. The dashboard therefore keeps payments read-only and does not offer a refund action.

Recommended backend scope: permission-protected refund creation, partial/full refund validation against captured minus refunded amount, Stripe idempotency, refund records, webhook handling for `charge.refunded`, and reconciliation status. Do not treat a submitted refund request as completed until Stripe confirms it.

### 3. Customer administration

The current users controller exposes the signed-in user's profile/access routes. There is no admin customer directory/search/detail endpoint in the connected backend contract. A useful customer CRM view needs scoped customer search, order history, address visibility, account status and safe customer-support context before it can be built against real data.

### 4. Reporting and audit viewer

RBAC seed permissions include `reports:read` and `audits:read`, and the backend writes audit events internally, but the connected module list does not expose reporting or audit-read controllers. The overview deliberately uses live endpoint snapshots rather than inventing lifetime revenue, conversion, cohort or audit metrics.

Recommended backend scope: aggregate reporting endpoints with date range, currency and timezone semantics; audit event list/detail endpoints with actor, action, entity, timestamp and safe filters.

## Frontend repository access

The customer-facing frontend repository reference supplied for this task returned GitHub 404 through the connected account. No customer-facing frontend files were read or changed. Please provide the correct repository URL if its current UI/API contract should be reviewed before designing customer-facing dashboard integrations.
