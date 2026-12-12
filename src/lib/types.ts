import type { BillType } from "@/lib/bill-type";

// Shape returned by GET /stores — see responses.StoreListItem. GET
// /stores/:id and PUT /stores/:id return the fuller StoreDetailResponse
// (address/phone/owners included); the list endpoint's items simply
// don't set those fields, so they come through as undefined.
export interface Store {
  id: number;
  name: string;
  logo: string;
  address?: string;
  phone?: string;
  owners?: StoreOwner[];
}

// One of a store's owners (a store can have several, and a user can own
// several stores).
export interface StoreOwner {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
}

// Shape returned by GET/PUT /auth/profile — the signed-in user.
export interface Profile {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  // Ready-to-use URL, or "" when unset. Printed on every receipt this user
  // exports (the signature used to belong to the store).
  signature: string;
  // Personal details. avatar is a ready-to-use URL or "". nationalId is
  // only ever sent to users allowed to edit identity details (admins) —
  // never to an agent.
  phone: string;
  address: string;
  avatar: string;
  nationalId?: string;
  // Empty for users who can't pick a store (agents) — the backend fills
  // their store in on every bill they issue.
  stores: ProfileStore[];
  // An agent who must accept the agent agreement (/agreement) before using
  // the app — the backend refuses every other request (403 AGR-1001).
  agreementRequired?: boolean;
  // null for a user without a role (older backend: full access).
  role?: ProfileRole | null;
}

export interface ProfileRole {
  id: number;
  name: string; // "admin" | "agent"
  label: string;
  permissions: { id: number; name: string }[];
  // Navigation tree the role may open, already filtered and ordered.
  menus: ProfileMenu[];
}

export interface ProfileMenu {
  id: number;
  keyName: string;
  label: string;
  icon: string;
  urlPath: string;
  subMenus?: ProfileMenu[];
}

export interface ProfileStore {
  id: number;
  name: string;
  logo: string;
}

export interface BillItem {
  id: number;
  productId: number;
  productName: string;
  // Snapshot of products.unit at issue time — 'กก.' or 'ขวด'.
  unit: string;
  // Decimal strings — the API sends money/quantity as strings so JS floats
  // never touch them in transit. Parse with lib/money's toNumber() only for
  // display-math; never for anything sent back to the server.
  quantity: string;
  price: string;
  subtotal: string;
}

// Shape returned by GET /bills (paginated list) — see
// responses.BillListItem in the backend. totalQuantity is gone: กก. and
// ขวด can't be summed together, so the backend no longer sends a combined
// figure.
export interface BillListItem {
  id: number;
  type: BillType;
  storeId: number;
  storeName: string;
  bookNo: number;
  receiptNo: number;
  customerName: string;
  customerAddress: string;
  // Company customer's shop name and company name ("" / absent otherwise).
  customerShopBranch?: string;
  customerCompanyName?: string;
  total: string;
  itemCount: number;
  hasSlip: boolean;
  createdAt: string;
  // Receipt bills only; null when none. Optional so an older backend that
  // doesn't send it still type-checks.
  platformType?: PlatformType | null;
  // Who issued it / who cancelled it (cancelled bills only). Optional so an
  // older backend still type-checks.
  createdBy?: BillCreator | null;
  deletedAt?: string | null;
  deletedBy?: BillCreator | null;
  // Admins only (absent/null for agents): how the goods go out.
  fulfillmentType?: FulfillmentType | null;
  fulfillmentSupplier?: { id: number; name: string; shopBranch?: string } | null;
  // Approval (agents' bills wait for an admin). bookNo/receiptNo are 0
  // until approved. Optional so an older backend still type-checks —
  // read it through approvalOf().
  approvalStatus?: ApprovalStatus;
  approvalNote?: string;
  // Delivery — null for a bill that isn't in a delivery round (payment
  // bills, not approved yet, or approved before rounds existed).
  deliveryStatus?: DeliveryStatus | null;
  // YYYY-MM-DD.
  shipDate?: string | null;
  // The latest postponement/failure reason ("" = none).
  deliveryNote?: string;
}

// waiting: to ship on shipDate; failed: needs a new ship date.
export type DeliveryStatus = "waiting" | "shipped" | "failed";

// One step of a bill's delivery history. fromDate is set on "rescheduled".
export interface DeliveryEvent {
  action: "scheduled" | "shipped" | "reopened" | "rescheduled" | "failed";
  fromDate: string | null;
  toDate: string | null;
  note: string;
  actor: BillCreator | null;
  createdAt: string;
}

// pending: waiting for an admin; returned: sent back to the agent to fix;
// rejected: final; approved: counts everywhere and can be printed.
export type ApprovalStatus = "pending" | "returned" | "rejected" | "approved";

// One step of a bill's approval history.
export interface ApprovalEvent {
  action: "submitted" | "resubmitted" | "approved" | "returned" | "rejected";
  note: string;
  actor: BillCreator | null;
  createdAt: string;
}

// A bill's approval status — "approved" for an older backend that doesn't
// send it (every bill was final then).
export function approvalOf(bill: { approvalStatus?: ApprovalStatus }): ApprovalStatus {
  return bill.approvalStatus ?? "approved";
}

// Thai labels for the statuses that need attention (approved has none).
export const APPROVAL_LABEL: Record<ApprovalStatus, string> = {
  pending: "รออนุมัติ",
  returned: "ส่งกลับแก้ไข",
  rejected: "ไม่อนุมัติ",
  approved: "อนุมัติแล้ว",
};

// A receipt bill's channel: from the warehouse, or shipped by a supplier.
export type FulfillmentType = "stock" | "supplier";

// A sales platform (GET /platform-types) a receipt bill can be tagged with.
export interface PlatformType {
  id: number;
  code: string;
  name: string;
  // Ready-to-use "/api/v1/files/..." path, or "" when it has no logo.
  logoUrl: string;
}

// A platform as the settings page manages it (GET /platform-types?all=true) —
// includes inactive ones and the sort order.
export interface AdminPlatformType extends PlatformType {
  sortOrder: number;
  isActive: boolean;
}

// Shape returned by GET /bills/{id} — see responses.BillDetailResponse.
export interface Bill {
  id: number;
  type: BillType;
  storeId: number;
  storeName: string;
  storeLogo?: string;
  storeAddress?: string;
  storePhone?: string;
  customerId?: number;
  // The linked customer's profile photo URL ("" = none).
  customerImage?: string;
  // Receipt bills only; null when none (always on payment bills).
  platformTypeId?: number | null;
  platformType?: PlatformType | null;
  bookNo: number;
  receiptNo: number;
  customerName: string;
  customerAddress: string;
  customerPhone: string;
  discount: string;
  shippingFee: string;
  total: string;
  // The first of `slips`' URLs, or null when there are none — kept by the
  // backend for clients from before a bill could carry several slips.
  slipUrl: string | null;
  // Every slip in attach order (at most MAX_SLIPS_PER_BILL) — added/removed
  // only through POST/DELETE /bills/:id/slips, never by POST/PUT /bills.
  // Optional so an older backend that doesn't send it still type-checks;
  // read it through billSlips().
  slips?: BillSlip[];
  createdAt: string;
  updatedAt: string;
  // Audit fields — null when unknown: createdBy for bills from before it
  // was recorded, editedAt when never edited via PUT /bills/:id,
  // slipUploadedAt (the most recent slip's) when there's no slip. Optional so an older backend that
  // doesn't send them still type-checks as "unknown".
  createdBy?: BillCreator | null;
  // Receipt footer of a bill issued by an agent: the agent signs left as
  // ผู้รับเงิน, the admin who created that agent signs right as
  // ผู้มีอำนาจลงนาม (null when unknown — the space stays blank). Both null
  // on any other bill, whose footer is unchanged.
  agentSigner?: BillSigner | null;
  // Admins only (null for agents). Receipt: channel (+ supplier); payment:
  // the supplier month it pays ("YYYY-MM").
  fulfillmentType?: FulfillmentType | null;
  fulfillmentSupplier?: { id: number; name: string; shopBranch?: string } | null;
  settlesSupplierPeriod?: string | null;
  // Free text printed on the bill ("" = none).
  note?: string;
  // Optional counterparty extras ("" = none).
  customerShopBranch?: string;
  customerPhone2?: string;
  customerNote?: string;
  // Company customer: registered name + tax ID (both "" for a general
  // customer); shipAddress "" = ships to customerAddress.
  customerCompanyName?: string;
  customerTaxId?: string;
  shipAddress?: string;
  authorizer?: BillSigner | null;
  updatedBy?: number | null;
  deletedAt?: string | null;
  deletedBy?: BillCreator | null;
  editedAt?: string | null;
  slipUploadedAt?: string | null;
  items: BillItem[];
  // Approval — see BillListItem. approvalHistory is oldest first (empty for
  // bills that never needed approval).
  approvalStatus?: ApprovalStatus;
  approvalNote?: string;
  approvedAt?: string | null;
  approvedBy?: BillCreator | null;
  approvalHistory?: ApprovalEvent[];
  // Delivery — see BillListItem. deliveryHistory is oldest first.
  deliveryStatus?: DeliveryStatus | null;
  shipDate?: string | null;
  deliveryNote?: string;
  shippedAt?: string | null;
  deliveryHistory?: DeliveryEvent[];
}

// One slip image attached to a bill.
export interface BillSlip {
  id: number;
  // Ready-to-use "/api/v1/files/..." path.
  url: string;
  uploadedAt: string;
}

// Who issued a bill — name only (GET /bills/:id never sends their email).
export interface BillCreator {
  id: number;
  firstName: string;
  lastName: string;
}

// A receipt signatory: name and a ready-to-use signature URL ("" = none).
export interface BillSigner {
  id: number;
  name: string;
  signature: string;
}

// An agent as GET /agents returns it. nationalId only on the single-agent
// endpoints (admin-only).
export interface Agent {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: string;
  nationalId?: string;
  avatar: string;
  isActive: boolean;
  store: { id: number; name: string } | null;
  // The admin who created the agent — their authorised signatory on
  // receipts. null for agents created before this was recorded.
  createdBy: { id: number; name: string } | null;
  // Agent agreement state (lib/api/agreement.ts).
  agreementStatus?: AgreementStatus;
}

export type AgreementStatus = "none" | "signed" | "verified" | "reopened" | "outdated";

// One agent's target for a month, in kilograms (GET /agents/targets).
export interface AgentTargetRow {
  agentId: number;
  firstName: string;
  lastName: string;
  avatar: string;
  isActive: boolean;
  period: string;
  targetKg: string | null;
}

// One agent's month (GET /dashboard/agents). Decimal strings. Only
// coconutMeatKg is compared with targetKg; baht amounts are item subtotals
// before the bill discount, shipping excluded; coconut water is in litres.
export interface DashboardRow {
  agentId: number;
  firstName: string;
  lastName: string;
  avatar: string;
  isActive: boolean;
  targetKg: string | null;
  coconutMeatKg: string;
  coconutMeatAmount: string;
  coconutWaterLiters: string;
  coconutWaterAmount: string;
  otherAmount: string;
  billCount: number;
  achievementPercent: string | null;
}

export interface AgentDashboard {
  period: string;
  agents: DashboardRow[];
  totals: DashboardRow;
}
