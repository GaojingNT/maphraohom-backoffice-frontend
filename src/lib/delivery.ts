import type { Delivery } from "@/lib/api/deliveries";
import { formatQuantity, unitLabel } from "@/lib/format";
import type { DeliveryStatus } from "@/lib/types";

// Delivery round (รอบจัดส่ง) helpers. Dates are calendar days "YYYY-MM-DD".

export const DELIVERY_LABEL: Record<DeliveryStatus, string> = {
  waiting: "รอจัดส่ง",
  shipped: "จัดส่งแล้ว",
  failed: "ส่งไม่สำเร็จ",
};

export const DELIVERY_STYLE: Record<DeliveryStatus, string> = {
  waiting: "bg-sand-100! text-sand-700!",
  shipped: "bg-receipt-100! text-receipt-600!",
  failed: "bg-error-100! text-error-700!",
};

export const WEEKDAYS = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
export const WEEKDAYS_SHORT = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

// Today in Bangkok, whatever the device's or server's time zone.
export function todayBangkok(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

// Read in UTC so no local time zone can move the day.
function parse(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

export function weekdayOf(day: string): number {
  return parse(day).getUTCDay();
}

export function addDays(day: string, n: number): string {
  const d = parse(day);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// "11 ธ.ค."
export function dayShort(day: string): string {
  const d = parse(day);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

// "วันศุกร์ที่ 11 ธ.ค."
export function dayFull(day: string): string {
  return `วัน${WEEKDAYS[weekdayOf(day)]}ที่ ${dayShort(day)}`;
}

export interface ClosedDays {
  closedWeekdays: number[];
  holidays: string[];
}

export function isClosedDay(day: string, closed: ClosedDays): boolean {
  return closed.closedWeekdays.includes(weekdayOf(day)) || closed.holidays.includes(day);
}

export function nextOpenDay(day: string, closed: ClosedDays): string {
  for (let i = 0; i < 366 && isClosedDay(day, closed); i++) day = addDays(day, 1);
  return day;
}

// The shop's name on the packing list, else the customer's.
export function deliveryTitle(d: { customerShopBranch?: string; customerName: string }): string {
  return d.customerShopBranch?.trim() || d.customerName;
}

// What's left to prepare: quantities per product and unit of the waiting
// bills, in the order they first appear.
export function prepareTotals(list: Delivery[]): { name: string; quantity: string }[] {
  const totals = new Map<string, { name: string; unit: string; milli: number }>();
  for (const d of list) {
    if (d.deliveryStatus !== "waiting") continue;
    for (const it of d.items) {
      const key = `${it.productId}|${it.unit}`;
      const row = totals.get(key) ?? { name: it.productName, unit: it.unit, milli: 0 };
      // Thousandths, so 0.1 + 0.2 stays exact (quantities have ≤ 3 decimals).
      row.milli += Math.round(Number(it.quantity) * 1000);
      totals.set(key, row);
    }
  }
  return [...totals.values()].map((r) => ({ name: r.name, quantity: formatQuantity(r.milli / 1000, r.unit) }));
}

const SEPARATOR = "_".repeat(28);

function copyUnit(unit: string): string {
  return unit === "กก" ? unitLabel("กก.") : unitLabel(unit);
}

// What one bill's delivery block needs — a Delivery or a full Bill.
export interface DeliveryCopySource {
  items: { productName: string; quantity: string; unit: string }[];
  customerNote?: string;
  customerShopBranch?: string;
  customerName: string;
  customerAddress: string;
  shipAddress?: string;
  customerPhone?: string;
  customerPhone2?: string;
}

// One bill as packing text: items, the note set apart by blank lines, then
// shop, receiver, ship-to address and phones. Empty lines are left out.
export function deliveryBlock(d: DeliveryCopySource): string {
  const t = (v?: string) => (v ?? "").trim();
  return [
    ...d.items.map((it) => `${it.productName} | ${formatQuantity(it.quantity, copyUnit(it.unit))}`),
    "",
    ...(t(d.customerNote) ? [`หมายเหตุ: ${t(d.customerNote)}`, ""] : []),
    ...[
      t(d.customerShopBranch),
      t(d.customerName),
      t(d.shipAddress) || t(d.customerAddress),
      t(d.customerPhone),
      t(d.customerPhone2),
    ].filter(Boolean),
  ].join("\n");
}

// The packing list as plain text, to paste into a chat with whoever packs
// (the warehouse or the supplier).
export function deliveryListText(list: Delivery[], day: string, today: string, channelLabel: string): string {
  const head = `รายการส่ง${day === today ? "วันนี้" : ""} ${dayShort(day)} ${channelLabel}`;
  const blocks = list.map((d, i) => [SEPARATOR, `รายการ ${i + 1}`, deliveryBlock(d)].join("\n"));
  return `${head}\n${blocks.join("\n\n")}`;
}
