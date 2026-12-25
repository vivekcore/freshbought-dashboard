"use client";

import { useWorker } from "../../auth-context";

export default function DeliveriesPage() {
  const { worker, permissions, loading } = useWorker();
  const canDeliver = permissions.deliveries?.includes("update") ?? false;
  if (loading || !worker || !canDeliver) return null;

  return (
    <section className="worker-card fb-integration-card">
      <p className="worker-eyebrow">DELIVERY OPERATIONS</p>
      <h1>Delivery management</h1>
      <p>The connected FreshBought backend does not currently expose the delivery-task API used by this workspace.</p>
      <div className="fb-integration-status"><span /> Waiting for backend integration</div>
      <h2>Backend work required</h2>
      <ul>
        <li><code>GET /deliveries/tasks</code> — list delivery tasks with status, route, customer and slot filters.</li>
        <li><code>PATCH /deliveries/tasks/:id/status</code> — validate driver status transitions and record delivery outcomes.</li>
        <li>Assignment and driver-availability endpoints, if dispatch is to be managed from this workspace.</li>
      </ul>
      <p className="fb-integration-footnote">No sample delivery records or simulated status changes are shown. Once these endpoints are implemented, the delivery workspace can be connected without changing the rest of the portal.</p>
    </section>
  );
}
