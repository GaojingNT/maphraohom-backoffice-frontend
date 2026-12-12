// Company customers (ลูกค้าบริษัท) on receipt bills: billed to the company
// (registered name + 13-digit tax ID), with a shop name, a receiver
// (customerName) and an optional separate ship-to address. General
// customers have just a name, address and phone. The shop isn't
// VAT-registered: a company bill is still a ใบเสร็จรับเงิน.

export interface PartyForm {
  company: boolean;
  companyName: string;
  taxId: string;
  // Ship to the bill's own (registered) address.
  shipSame: boolean;
  shipAddress: string;
}

export interface PartyErrors {
  companyName?: string;
  taxId?: string;
  shipAddress?: string;
}

export function taxDigits(s: string): string {
  return s.replace(/[\s-]/g, "");
}

// Thai 13-digit tax / ID number check digit.
export function validTaxId(s: string): boolean {
  const d = taxDigits(s);
  if (!/^\d{13}$/.test(d)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(d[i]) * (13 - i);
  return (11 - (sum % 11)) % 10 === Number(d[12]);
}

// 0-1055-61000-00-3
export function formatTaxId(s: string): string {
  const d = taxDigits(s);
  return /^\d{13}$/.test(d) ? `${d[0]}-${d.slice(1, 5)}-${d.slice(5, 10)}-${d.slice(10, 12)}-${d[12]}` : s;
}

export function emptyParty(): PartyForm {
  return { company: false, companyName: "", taxId: "", shipSame: true, shipAddress: "" };
}

export function partyFromBill(b: { customerCompanyName?: string; customerTaxId?: string; shipAddress?: string }): PartyForm {
  return {
    company: !!b.customerTaxId,
    companyName: b.customerCompanyName ?? "",
    taxId: b.customerTaxId ? formatTaxId(b.customerTaxId) : "",
    shipSame: !b.shipAddress,
    shipAddress: b.shipAddress ?? "",
  };
}

export function validateParty(p: PartyForm): PartyErrors {
  const e: PartyErrors = {};
  if (!p.company) return e;
  if (!p.companyName.trim()) e.companyName = "กรอกชื่อบริษัทตามที่จดทะเบียน";
  if (!validTaxId(p.taxId)) e.taxId = "เลขประจำตัวผู้เสียภาษีไม่ถูกต้อง ต้องมี 13 หลัก ตรวจอีกครั้ง";
  if (!p.shipSame && !p.shipAddress.trim()) e.shipAddress = "กรอกที่อยู่จัดส่ง";
  return e;
}

// The request body fields (general customer / payment bill: all "").
export function partyPayload(p: PartyForm, isPayment: boolean) {
  const company = p.company && !isPayment;
  return {
    customerCompanyName: company ? p.companyName.trim() : "",
    customerTaxId: company ? taxDigits(p.taxId) : "",
    shipAddress: company && !p.shipSame ? p.shipAddress.trim() : "",
  };
}

// Server field → PartyErrors key and message.
export function partyServerError(field: string): [keyof PartyErrors, string] | null {
  switch (field) {
    case "customerCompanyName":
      return ["companyName", "กรอกชื่อบริษัทตามที่จดทะเบียน"];
    case "customerTaxId":
      return ["taxId", "เลขประจำตัวผู้เสียภาษีไม่ถูกต้อง"];
    case "shipAddress":
      return ["shipAddress", "ที่อยู่จัดส่งยาวเกินไป"];
  }
  return null;
}
