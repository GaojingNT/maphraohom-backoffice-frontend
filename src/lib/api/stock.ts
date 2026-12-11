import { apiFetch } from "@/lib/api/fetch";
import { ApiError, type ApiFieldError } from "@/lib/api/bills";

// The warehouse (คลัง) and suppliers (ฝากส่ง) — admin-only (stock:manage;
// listing suppliers also works with bill.fulfillment:update). Amounts are
// decimal strings in kilograms.

export interface StockBalance {
  productId: number;
  productName: string;
  inKg: string;
  adjustKg: string;
  outKg: string;
  // May be negative (sold from stock before the goods were recorded).
  balanceKg: string;
}

export interface StockMovement {
  kind: "in" | "adjust" | "sale";
  id: number | null; // manual movements only (to delete)
  billId: number | null; // sales only
  bookNo: number | null;
  receiptNo: number | null;
  customerName: string | null;
  productId: number;
  productName: string;
  quantityKg: string; // sales negative
  date: string; // YYYY-MM-DD
  note: string;
  createdBy: string | null;
}

export interface Supplier {
  id: number;
  name: string;
  // ชื่อร้าน-สาขา ("" = none). Show suppliers through supplierName().
  shopBranch?: string;
  phone: string;
  // Profile photo URL ("" = none).
  image?: string;
  // Baht per shipment (bills whose shipping fee isn't 0).
  shippingRate?: string;
}

// What a supplier is called on screen: their shop name, else their own
// name. A payment bill to them still carries the person's name.
export function supplierName(s: { name: string; shopBranch?: string }): string {
  return s.shopBranch?.trim() || s.name;
}

export interface StatementBill {
  id: number;
  bookNo: number;
  receiptNo: number;
  createdAt: string;
  customerName: string;
  total: string;
  shippingFee: string;
}

// Shipments on a statement: bills with a shipping fee other than 0 are
// charged at the supplier's rate; 0-fee bills are not counted.
export interface ShippingSummary {
  rate: string;
  withFee: number;
  withoutFee: number;
  amount: string;
}

export interface SupplierStatement {
  supplier: Supplier;
  // "YYYY-MM" when the statement is one whole month, else "".
  period: string;
  from: string; // YYYY-MM-DD, inclusive
  to: string;
  // What a payment bill stores to settle it ("YYYY-MM" or "from..to").
  settleKey: string;
  shipping: ShippingSummary;
  items: { productId: number; productName: string; unit: string; quantity: string }[];
  totalKg: string;
  billCount: number;
  bills: StatementBill[];
  payments: StatementBill[];
  paid: boolean;
}

async function throwStockError(res: Response, fallback: string): Promise<never> {
  const body: { message?: string; errors?: ApiFieldError[] } | null = await res.json().catch(() => null);
  throw new ApiError(body?.message || fallback, body?.errors ?? []);
}

export async function getStock(): Promise<StockBalance[]> {
  const res = await apiFetch(`/stock`, { cache: "no-store" });
  if (!res.ok) await throwStockError(res, "GET /stock failed");
  return res.json();
}

export async function getStockMovements(period: string, productId?: number): Promise<StockMovement[]> {
  const q = new URLSearchParams({ period });
  if (productId) q.set("productId", String(productId));
  const res = await apiFetch(`/stock/movements?${q.toString()}`, { cache: "no-store" });
  if (!res.ok) await throwStockError(res, "GET /stock/movements failed");
  return res.json();
}

export interface CreateStockMovementInput {
  productId: number;
  kind: "in" | "adjust";
  quantityKg: string;
  movedOn: string; // YYYY-MM-DD
  note: string;
}

export async function createStockMovement(input: CreateStockMovementInput): Promise<void> {
  const res = await apiFetch(`/stock/movements`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) await throwStockError(res, "บันทึกไม่สำเร็จ");
}

export async function deleteStockMovement(id: number): Promise<void> {
  const res = await apiFetch(`/stock/movements/${id}`, { method: "DELETE" });
  if (!res.ok) await throwStockError(res, "ลบไม่สำเร็จ");
}

export async function getSuppliers(): Promise<Supplier[]> {
  const res = await apiFetch(`/suppliers`, { cache: "no-store" });
  if (!res.ok) await throwStockError(res, "GET /suppliers failed");
  return res.json();
}

export async function setSupplier(customerId: number, isSupplier: boolean): Promise<void> {
  const res = await apiFetch(`/suppliers/${customerId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ isSupplier }),
  });
  if (!res.ok) await throwStockError(res, "บันทึกไม่สำเร็จ");
}

// Baht per shipment for this supplier (≥ 0; "0" = no shipping charge).
export async function setSupplierShippingRate(customerId: number, shippingRate: string): Promise<void> {
  const res = await apiFetch(`/suppliers/${customerId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ shippingRate }),
  });
  if (!res.ok) await throwStockError(res, "บันทึกค่าส่งไม่สำเร็จ");
}

// A month ({ period }) or an inclusive date range ({ from, to }).
export type StatementRange = { period: string } | { from: string; to: string };

export async function getSupplierStatement(customerId: number, range: StatementRange): Promise<SupplierStatement> {
  const query = new URLSearchParams(range).toString();
  const res = await apiFetch(`/suppliers/${customerId}/statement?${query}`, {
    cache: "no-store",
  });
  if (!res.ok) await throwStockError(res, "GET statement failed");
  return res.json();
}

// "12.5 กก." — up to 3 decimals.
export function formatKg(value: string | number): string {
  const n = typeof value === "number" ? value : Number(value);
  return `${(Number.isFinite(n) ? n : 0).toLocaleString("en-US", { maximumFractionDigits: 3 })} กก.`;
}

// What the bill form's channel picker needs (admins). A failed stock read
// just means no stock warnings.
export async function loadFulfillmentOptions(): Promise<{ suppliers: Supplier[]; stock: StockBalance[] }> {
  const [suppliers, stock] = await Promise.all([getSuppliers(), getStock().catch(() => [])]);
  return { suppliers, stock };
}
