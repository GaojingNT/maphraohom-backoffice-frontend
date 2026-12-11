import type { CustomerDetail } from "@/lib/api/customers";
import type { SupplierStatement } from "@/lib/api/stock";
import { formatBaht } from "@/lib/format";
import { toNumber } from "@/lib/money";
import { settleKeyLabel } from "@/lib/period";

// What the bill form starts with when a payment bill is issued from a
// supplier statement (คลัง › ฝากส่ง › ออกบิลจ่ายเงิน). Prices are left for
// the admin — there is no purchase price list.
export interface PaymentPrefill {
  customerId: number;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  // Saving a bill copies these to the customer, so they must start from the
  // customer's own values — empty would erase the supplier's shop name.
  shopBranch: string;
  phone2: string;
  customerNote: string;
  items: { productId: number; productName: string; unit: string; quantity: string }[];
  shippingFee: string;
  settlesPeriod: string;
  note: string;
}

const qty = (v: string) => toNumber(v).toLocaleString("en-US", { maximumFractionDigits: 3 });

// The summary printed on the payment bill, e.g.
// "ฝากส่ง ธันวาคม 2569: ส่ง 25 บิล · มีค่าส่ง 18 บิล × ฿200 = ฿3,600 · ค่าส่ง 0 บาท 7 บิล"
export function statementNote(s: SupplierStatement): string {
  const sh = s.shipping;
  const parts = [`ส่ง ${s.billCount} บิล`];
  if (toNumber(sh.rate)) {
    parts.push(`มีค่าส่ง ${sh.withFee} บิล × ${formatBaht(sh.rate)} = ${formatBaht(sh.amount)}`);
  } else {
    parts.push(`มีค่าส่ง ${sh.withFee} บิล`);
  }
  parts.push(`ค่าส่ง 0 บาท ${sh.withoutFee} บิล`);
  return `ฝากส่ง ${settleKeyLabel(s.settleKey)}: ${parts.join(" · ")}`;
}

export function paymentPrefill(s: SupplierStatement, customer: CustomerDetail, address: string): PaymentPrefill {
  return {
    customerId: s.supplier.id,
    customerName: s.supplier.name,
    customerPhone: s.supplier.phone ?? "",
    customerAddress: address,
    shopBranch: customer.shopBranch ?? "",
    phone2: customer.phone2 ?? "",
    customerNote: customer.note ?? "",
    items: s.items
      .filter((it) => toNumber(it.quantity) > 0)
      .map((it) => ({ productId: it.productId, productName: it.productName, unit: it.unit, quantity: qty(it.quantity).replace(/,/g, "") })),
    shippingFee: toNumber(s.shipping.amount) ? String(toNumber(s.shipping.amount)) : "",
    settlesPeriod: s.settleKey,
    note: statementNote(s),
  };
}
