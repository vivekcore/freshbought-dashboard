"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useWorker } from "../app/auth-context";

type Supplier = { id: string; supplierName: string; contactName: string | null; email: string | null; phone: string | null; city: string | null; supplierStatus: string };
type PurchaseOrder = { id: string; number: string; supplierName: string; status: string; totalAmount: number; expectedDeliveryDate: string | null; orderDate: string };
type Product = { id: string; name: string; sku?: string; unit?: string };
type Line = { productId: string; orderedQuantity: string; unitCost: string };
async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/backend${path}`, { ...init, credentials: "include", headers: { "Content-Type": "application/json", ...init?.headers } });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.message ?? "Request failed.");
  return body as T;
}
const currency = (v: number) => new Intl.NumberFormat(undefined, { style: "currency", currency: "CAD" }).format(Number(v || 0));
const date = (v: string | null) => v ? new Date(v).toLocaleDateString() : "—";

export default function Procurement() {
  const { permissions } = useWorker();
  const canCreate = permissions.inventory?.includes("create") ?? false;
  const canUpdate = permissions.inventory?.includes("update") ?? false;
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showSupplierForm, setShowSupplierForm] = useState(false);
  const [showOrderForm, setShowOrderForm] = useState(false);
  const [supplierForm, setSupplierForm] = useState({ supplierName: "", contactName: "", email: "", phone: "", city: "", country: "Canada" });
  const [poForm, setPoForm] = useState({ supplierId: "", expectedDeliveryDate: "", notes: "" });
  const [lines, setLines] = useState<Line[]>([{ productId: "", orderedQuantity: "1", unitCost: "0" }]);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    const [s, p, productsResult] = await Promise.allSettled([
      api<Supplier[]>("/admin/suppliers"),
      api<PurchaseOrder[]>("/admin/purchase-orders"),
      api<{items: Product[]}>("/admin/products?limit=100&page=1"),
    ]);
    if (s.status === "fulfilled") setSuppliers(Array.isArray(s.value) ? s.value : []);
    else setError(s.reason instanceof Error ? s.reason.message : "Could not load suppliers.");
    if (p.status === "fulfilled") setPurchaseOrders(Array.isArray(p.value) ? p.value : []);
    else setError(current => current ? current + " · Purchase orders unavailable." : "Purchase orders could not be loaded.");
    if (productsResult.status === "fulfilled") setProducts(productsResult.value.items ?? []);
    else setError(current => current ? current + " · Product catalogue unavailable." : "Product catalogue could not be loaded.");
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function createSupplier(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await api("/admin/suppliers", { method: "POST", body: JSON.stringify({ supplierName: supplierForm.supplierName, contactName: supplierForm.contactName || undefined, email: supplierForm.email || undefined, phone: supplierForm.phone || undefined, city: supplierForm.city || undefined, country: supplierForm.country || undefined }) });
      setSupplierForm({ supplierName: "", contactName: "", email: "", phone: "", city: "", country: "Canada" });
      setShowSupplierForm(false); setNotice("Supplier created."); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not create supplier."); }
    finally { setBusy(false); }
  }
  async function createPurchaseOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    if (!poForm.supplierId || lines.some(x => !x.productId || Number(x.orderedQuantity) <= 0 || Number(x.unitCost) < 0)) {
      setError("Choose a supplier and complete every product line with a valid quantity and unit cost."); return;
    }
    setBusy(true); setError(""); setNotice("");
    try {
      await api("/admin/purchase-orders", { method: "POST", body: JSON.stringify({
        supplierId: poForm.supplierId,
        expectedDeliveryDate: poForm.expectedDeliveryDate || undefined,
        notes: poForm.notes || undefined,
        items: lines.map(x => ({ productId: x.productId, orderedQuantity: Number(x.orderedQuantity), unitCost: Number(x.unitCost) })),
      }) });
      setPoForm({ supplierId: "", expectedDeliveryDate: "", notes: "" });
      setLines([{ productId: "", orderedQuantity: "1", unitCost: "0" }]);
      setShowOrderForm(false); setNotice("Purchase order created as a draft."); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not create purchase order."); }
    finally { setBusy(false); }
  }
  async function changeStatus(id: string, status: string) {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try { await api(`/admin/purchase-orders/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }); setNotice(`Purchase order moved to ${status.replace(/_/g," ")}.`); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not update purchase order."); }
    finally { setBusy(false); }
  }
  const totalValue = purchaseOrders.filter(p => !["cancelled"].includes(p.status)).reduce((sum,p) => sum + Number(p.totalAmount || 0), 0);

  return <div className="worker-orders-page">
    <div className="worker-page-head"><div><p className="worker-eyebrow">SUPPLY CHAIN</p><h1>Procurement</h1><p>Manage suppliers, create purchase orders and track inbound stock commitments.</p></div><div className="fb-procurement-actions"><button className="worker-refresh" onClick={() => void load()} disabled={loading}>↻ Refresh</button>{canCreate && <><button className="worker-refresh" onClick={() => setShowSupplierForm(v => !v)}> {showSupplierForm ? "Close supplier form" : "+ Add supplier"}</button><button className="worker-primary-action" onClick={() => setShowOrderForm(v => !v)}>{showOrderForm ? "Close form" : "+ New purchase order"}</button></>}</div></div>
    {error && <p className="worker-error" role="alert">{error}</p>}{notice && <p className="worker-notice" role="status">{notice}</p>}
    <div className="worker-order-summary"><article><span>Suppliers</span><strong>{suppliers.length}</strong></article><article><span>Purchase orders</span><strong>{purchaseOrders.length}</strong></article><article><span>Open commitments</span><strong>{currency(totalValue)}</strong></article></div>
    {showSupplierForm && canCreate && <section className="worker-card"><div className="worker-card-head"><div><h2>New supplier</h2><p>Add a supplier to your FreshBought purchasing directory.</p></div></div><form className="fb-procurement-form" onSubmit={createSupplier}>
      <label>Supplier name<input required maxLength={150} value={supplierForm.supplierName} onChange={e => setSupplierForm(v => ({...v,supplierName:e.target.value}))} /></label>
      <label>Contact name<input value={supplierForm.contactName} onChange={e => setSupplierForm(v => ({...v,contactName:e.target.value}))} /></label>
      <label>Email<input type="email" value={supplierForm.email} onChange={e => setSupplierForm(v => ({...v,email:e.target.value}))} /></label>
      <label>Phone<input value={supplierForm.phone} onChange={e => setSupplierForm(v => ({...v,phone:e.target.value}))} /></label>
      <label>City<input value={supplierForm.city} onChange={e => setSupplierForm(v => ({...v,city:e.target.value}))} /></label>
      <label>Country<input value={supplierForm.country} onChange={e => setSupplierForm(v => ({...v,country:e.target.value}))} /></label>
      <button className="worker-primary-action" type="submit" disabled={busy}>{busy ? "Saving…" : "Create supplier"}</button>
    </form></section>}
    {showOrderForm && canCreate && <section className="worker-card"><div className="worker-card-head"><div><h2>Create purchase order</h2><p>Start with a draft. The backend validates supplier, products and quantities.</p></div></div><form onSubmit={createPurchaseOrder} className="fb-po-form">
      <div className="fb-procurement-form"><label>Supplier<select required value={poForm.supplierId} onChange={e => setPoForm(v => ({...v,supplierId:e.target.value}))}><option value="">Select supplier</option>{suppliers.filter(s => s.supplierStatus === "active").map(s => <option key={s.id} value={s.id}>{s.supplierName}</option>)}</select></label><label>Expected delivery date<input type="date" value={poForm.expectedDeliveryDate} onChange={e => setPoForm(v => ({...v,expectedDeliveryDate:e.target.value}))} /></label><label className="fb-notes-field">Notes<input value={poForm.notes} onChange={e => setPoForm(v => ({...v,notes:e.target.value}))} /></label></div>
      <div className="fb-po-lines"><div className="fb-po-line-head"><strong>Order items</strong><button type="button" className="worker-refresh" onClick={() => setLines(v => [...v,{productId:"",orderedQuantity:"1",unitCost:"0"}])}>+ Add line</button></div>
        {lines.map((line,i) => <div className="fb-po-line" key={i}><label>Product<select required value={line.productId} onChange={e => setLines(v => v.map((x,j) => j===i?{...x,productId:e.target.value}:x))}><option value="">Select product</option>{products.map(p => <option key={p.id} value={p.id}>{p.name}{p.sku ? ` · ${p.sku}` : ""}</option>)}</select></label><label>Quantity<input type="number" min="0.001" step="0.001" required value={line.orderedQuantity} onChange={e => setLines(v => v.map((x,j) => j===i?{...x,orderedQuantity:e.target.value}:x))} /></label><label>Unit cost (CAD)<input type="number" min="0" step="0.01" required value={line.unitCost} onChange={e => setLines(v => v.map((x,j) => j===i?{...x,unitCost:e.target.value}:x))} /></label>{lines.length>1 && <button type="button" className="fb-remove-line" onClick={() => setLines(v => v.filter((_,j)=>j!==i))} aria-label="Remove item">×</button>}</div>)}
      </div><button type="submit" className="worker-primary-action" disabled={busy || !suppliers.length || !products.length}>{busy ? "Creating…" : "Create draft purchase order"}</button>
    </form></section>}
    <section className="worker-card"><div className="worker-card-head"><div><h2>Purchase orders</h2><p>{purchaseOrders.length} recent purchase orders · value excludes cancelled orders.</p></div></div>
      {loading ? <p className="worker-empty">Loading procurement records…</p> : purchaseOrders.length === 0 ? <p className="worker-empty">No purchase orders yet. Create one when you are ready to replenish stock.</p> : <div className="worker-table-wrap"><table className="worker-table"><thead><tr><th>PO number</th><th>Supplier</th><th>Status</th><th>Expected delivery</th><th>Total</th><th>Next action</th></tr></thead><tbody>{purchaseOrders.map(po => <tr key={po.id}><td><strong>{po.number}</strong></td><td>{po.supplierName}</td><td><span className={`worker-payment-status status-${po.status}`}>{po.status.replace(/_/g," ")}</span></td><td>{date(po.expectedDeliveryDate)}</td><td>{currency(po.totalAmount)}</td><td>{canUpdate && po.status === "draft" ? <button className="worker-primary-action" disabled={busy} onClick={() => void changeStatus(po.id,"submitted")}>Submit</button> : canUpdate && po.status === "submitted" ? <button className="worker-primary-action" disabled={busy} onClick={() => void changeStatus(po.id,"confirmed")}>Confirm</button> : canUpdate && ["draft","submitted","confirmed"].includes(po.status) ? <button className="worker-refresh" disabled={busy} onClick={() => void changeStatus(po.id,"cancelled")}>Cancel</button> : "—"}</td></tr>)}</tbody></table></div>}
    </section>
    <section className="worker-card"><div className="worker-card-head"><div><h2>Supplier directory</h2><p>Active and inactive supplier records.</p></div></div>
      {loading ? <p className="worker-empty">Loading suppliers…</p> : suppliers.length === 0 ? <p className="worker-empty">No suppliers have been added yet.</p> : <div className="fb-supplier-grid">{suppliers.map(s => <article className="fb-supplier-card" key={s.id}><div><strong>{s.supplierName}</strong><span className={`worker-payment-status status-${s.supplierStatus}`}>{s.supplierStatus}</span></div><p>{[s.contactName,s.city].filter(Boolean).join(" · ") || "No contact details"}</p><small>{s.email || "No email"}{s.phone ? ` · ${s.phone}` : ""}</small></article>)}</div>}
    </section>
  </div>;
}
