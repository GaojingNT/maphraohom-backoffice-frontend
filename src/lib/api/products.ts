import { apiFetch } from "@/lib/api/fetch";

export interface ProductListItem {
  id: number;
  name: string;
  unit: string;
  // "all": usable on any bill (the coconut catalog). "payment": an item
  // typed in on a payment bill, payment bills only. Optional so an older
  // backend that doesn't send it reads as "all".
  billScope?: "all" | "payment";
  // Where its sales land on the agent dashboard; only coconut_meat (in กก.)
  // counts toward a target.
  reportGroup?: ReportGroup;
  // Litres in one unit (decimal string), null when not measured in litres.
  litersPerUnit?: string | null;
}

export type ReportGroup = "coconut_meat" | "coconut_water" | "other";

export const REPORT_GROUP_LABEL: Record<ReportGroup, string> = {
  coconut_meat: "เนื้อมะพร้าว (นับเข้าเป้า กก.)",
  coconut_water: "น้ำมะพร้าว (นับเป็นลิตร)",
  other: "อื่นๆ",
};

export interface SaveProductInput {
  name: string;
  unit: string;
  billScope: "all" | "payment";
  reportGroup: ReportGroup;
  litersPerUnit: string | null;
}

async function throwProductError(res: Response, fallback: string): Promise<never> {
  const body: { message?: string; errors?: { field: string; tag: string }[] } | null =
    await res.json().catch(() => null);
  const tags = (body?.errors ?? []).map((e) => `${e.field}:${e.tag}`);
  if (tags.some((t) => t.startsWith("name:unique"))) throw new Error("มีสินค้าชื่อนี้อยู่แล้ว");
  if (tags.some((t) => t.includes("required_for_coconut_water")))
    throw new Error("น้ำมะพร้าวต้องระบุลิตรต่อหน่วย");
  if (tags.some((t) => t.includes("coconut_meat_must_be_kg")))
    throw new Error("เนื้อมะพร้าวต้องขายเป็น กก.");
  if (tags.some((t) => t.startsWith("litersPerUnit")))
    throw new Error("ลิตรต่อหน่วยต้องเป็นตัวเลขไม่ติดลบ ทศนิยมไม่เกิน 3 ตำแหน่ง");
  if (tags.length) throw new Error("กรอกข้อมูลให้ครบและถูกต้อง");
  throw new Error(body?.message || fallback);
}

export async function getProduct(id: number): Promise<ProductListItem> {
  const res = await apiFetch(`/products/${id}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`GET /products/${id} failed with status ${res.status}`);
  return res.json();
}

export async function createProduct(input: SaveProductInput): Promise<ProductListItem> {
  const res = await apiFetch(`/products`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) await throwProductError(res, "เพิ่มสินค้าไม่สำเร็จ");
  return res.json();
}

export async function updateProduct(id: number, input: SaveProductInput): Promise<ProductListItem> {
  const res = await apiFetch(`/products/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) await throwProductError(res, "บันทึกสินค้าไม่สำเร็จ");
  return res.json();
}

// Units the payment-bill form offers first — matches models.CommonUnits on
// the backend. The first is the default. Any other unit can be typed in, up
// to MAX_UNIT_LENGTH characters (the backend enforces that).
export const COMMON_UNITS = [
  "รายการ",
  "ครั้ง",
  "ชิ้น",
  "ถุง",
  "ลัง",
  "กล่อง",
  "แพ็ค",
  "กก.",
  "ขวด",
  "ลิตร",
  "เที่ยว",
  "วัน",
];
export const MAX_UNIT_LENGTH = 20;

// COMMON_UNITS plus any other unit a product already uses (typed on an
// earlier bill), so a once-typed unit is offered in the dropdown next time.
export function unitOptions(products: ProductListItem[]): string[] {
  const extra = products
    .map((p) => p.unit)
    .filter((u) => !COMMON_UNITS.includes(u));
  return [...COMMON_UNITS, ...new Set(extra)];
}

// Same rule as the backend's models.NormalizeProductName: trim and collapse
// inner whitespace, so "ค่า  ขนส่ง " matches "ค่า ขนส่ง".
export function normalizeProductName(name: string): string {
  return name.trim().split(/\s+/).filter(Boolean).join(" ");
}

// Receipt bills only list the coconut catalog; payment bills list
// everything, including items typed in on earlier payment bills.
export function productsForBillType(
  products: ProductListItem[],
  type: "receipt" | "payment",
): ProductListItem[] {
  return type === "receipt"
    ? products.filter((p) => p.billScope !== "payment")
    : products;
}

export async function getProducts(): Promise<ProductListItem[]> {
  const res = await apiFetch(`/products`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`GET /products failed with status ${res.status}`);
  }
  return res.json();
}
