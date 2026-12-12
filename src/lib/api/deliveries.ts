import { apiFetch } from "@/lib/api/fetch";
import { ApiError, type ApiFieldError } from "@/lib/api/bills";
import type { DeliveryStatus } from "@/lib/types";

// Delivery rounds (รอบจัดส่ง) — admins only (delivery:manage). Days are
// "YYYY-MM-DD" in Bangkok.

export interface DeliveryItem {
  productId: number;
  productName: string;
  quantity: string;
  unit: string;
}

// One bill of a round.
export interface Delivery {
  id: number;
  bookNo: number;
  receiptNo: number;
  customerName: string;
  customerShopBranch: string;
  customerAddress: string;
  customerPhone: string;
  customerPhone2: string;
  customerNote: string;
  // Where it goes: the bill's ship-to, else customerAddress (absent from an
  // older backend).
  shipAddress?: string;
  items: DeliveryItem[];
  deliveryStatus: DeliveryStatus;
  shipDate: string;
  deliveryNote: string;
  shippedAt: string | null;
  // A DeliveryChannel key.
  channel: string;
  createdBy: string;
}

// "stock" or "supplier:<id>"; a supplier's label is their shop name.
export interface DeliveryChannel {
  key: string;
  label: string;
}

export interface DeliveryRound {
  today: string;
  date: string;
  closed: boolean;
  // Today and the next 3 days.
  days: { date: string; closed: boolean; count: number }[];
  channels: DeliveryChannel[];
  items: Delivery[];
  // Earlier rounds' bills still waiting, or failed without a new date.
  overdue: Delivery[];
}

export interface DeliverySettings {
  supplierCutoff: string; // "HH:MM"
  stockCutoff: string;
  closedWeekdays: number[]; // 0 = Sunday
  holidays: string[];
}

export interface ShipProposal {
  shipDate: string;
  cutoff: string;
  reason: "in_time" | "after_cutoff" | "closed_day";
}

// When a bill approved right now would ship, per channel.
export interface ShipProposals {
  today: string;
  stock: ShipProposal;
  supplier: ShipProposal;
  closedWeekdays: number[];
  holidays: string[];
}

async function read<T>(res: Response, fallback: string): Promise<T> {
  if (res.ok) return res.json();
  if (res.status === 409) throw new ApiError("สถานะของบิลนี้เปลี่ยนไปแล้ว กรุณารีเฟรชหน้า");
  const body: { errors?: ApiFieldError[] } | null = await res.json().catch(() => null);
  throw new ApiError(fallback, body?.errors ?? []);
}

async function get<T>(path: string): Promise<T> {
  return read<T>(await apiFetch(path, { cache: "no-store" }), "โหลดข้อมูลการจัดส่งไม่สำเร็จ");
}

async function send<T>(path: string, body: unknown, method = "POST"): Promise<T> {
  const res = await apiFetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return read<T>(res, "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง");
}

export function getDeliveryRound(date?: string): Promise<DeliveryRound> {
  return get(`/deliveries${date ? `?date=${date}` : ""}`);
}

// Bills to ship now (today's and overdue) — 0 when it can't be read.
export async function getDeliveryCount(): Promise<number> {
  try {
    return (await get<{ count: number }>(`/deliveries/count`)).count;
  } catch {
    return 0;
  }
}

export function getShipProposals(): Promise<ShipProposals> {
  return get(`/deliveries/proposal`);
}

export function getDeliverySettings(): Promise<DeliverySettings> {
  return get(`/deliveries/settings`);
}

export function saveDeliverySettings(settings: DeliverySettings): Promise<DeliverySettings> {
  return send(`/deliveries/settings`, settings, "PUT");
}

// Marks today's waiting bills among `ids` shipped; returns those changed.
export async function shipToday(ids: number[]): Promise<number[]> {
  return (await send<{ ids: number[] }>(`/deliveries/ship-today`, { ids })).ids;
}

// Shipped back to waiting; returns those changed.
export async function reopenDeliveries(ids: number[]): Promise<number[]> {
  return (await send<{ ids: number[] }>(`/deliveries/reopen`, { ids })).ids;
}

export function shipDelivery(id: number): Promise<Delivery> {
  return send(`/deliveries/${id}/ship`, {});
}

export function failDelivery(id: number, note: string): Promise<Delivery> {
  return send(`/deliveries/${id}/fail`, { note });
}

export function rescheduleDelivery(id: number, shipDate: string, note: string): Promise<Delivery> {
  return send(`/deliveries/${id}/reschedule`, { shipDate, note });
}
