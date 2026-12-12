import { apiFetch } from "@/lib/api/fetch";

export interface CustomerListItem {
  id: number;
  name: string;
  phone: string;
  // Profile photo URL ("" = none).
  image?: string;
  // Also ships goods for us (ฝากส่ง).
  isSupplier?: boolean;
  // Latest extras from their bills ("" = none): shop name / branch,
  // backup phone, delivery note (carrier, drop-off point…).
  shopBranch?: string;
  phone2?: string;
  note?: string;
  // Company customer (taxId set): registered name and 13-digit tax ID from
  // their latest company bill. "" = a general customer.
  companyName?: string;
  taxId?: string;
}

export interface CustomerDetail extends CustomerListItem {
  createdAt: string;
  updatedAt: string;
}

export interface CustomersPage {
  data: CustomerListItem[];
  page: number;
  totalPages: number;
  totalRows: number;
}

export interface CustomerAddressItem {
  id: number;
  address: string;
  isDefault: boolean;
}

export interface CustomerPhoneItem {
  id: number;
  phone: string;
  isDefault: boolean;
}

interface CustomersPageResponse {
  data: CustomerListItem[];
}

export async function searchCustomers(
  query: string,
): Promise<CustomerListItem[]> {
  const params = new URLSearchParams({
    search: query,
    searchBy: "name",
    limit: "8",
  });
  const res = await apiFetch(`/customers?${params.toString()}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`GET /customers failed with status ${res.status}`);
  }
  const page: CustomersPageResponse = await res.json();
  return page.data;
}

// Admin customer list: one page, optionally filtered by name or phone;
// excludeSuppliers leaves out ฝากส่ง customers (listed in their own zone).
export async function getCustomersPage(
  search: string,
  page: number,
  { excludeSuppliers = false }: { excludeSuppliers?: boolean } = {},
): Promise<CustomersPage> {
  const params = new URLSearchParams({ page: String(page), limit: "20" });
  if (search) params.set("search", search);
  if (excludeSuppliers) params.set("supplier", "exclude");
  const res = await apiFetch(`/customers?${params.toString()}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`GET /customers failed with status ${res.status}`);
  }
  return res.json();
}

export async function getCustomer(id: number): Promise<CustomerDetail> {
  const res = await apiFetch(`/customers/${id}`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`GET /customers/${id} failed with status ${res.status}`);
  }
  return res.json();
}

async function throwCustomerApiError(res: Response, fallback: string): Promise<never> {
  const body: { message?: string } | null = await res.json().catch(() => null);
  throw new Error(body?.message || fallback);
}

// Profile photo — admins (customer:update). Saves immediately.
export async function uploadCustomerImage(id: number, file: File): Promise<string> {
  const form = new FormData();
  form.set("image", file);
  const res = await apiFetch(`/customers/${id}/image`, { method: "PUT", body: form });
  if (!res.ok) await throwCustomerApiError(res, "อัปโหลดรูปไม่สำเร็จ");
  const body: { image: string } = await res.json();
  return body.image;
}

export async function deleteCustomerImage(id: number): Promise<void> {
  const res = await apiFetch(`/customers/${id}/image`, { method: "DELETE" });
  if (!res.ok) await throwCustomerApiError(res, "ลบรูปไม่สำเร็จ");
}

// Ordered default-first by the backend, so [0] is the address to prefill.
export async function getCustomerAddresses(
  id: number,
): Promise<CustomerAddressItem[]> {
  const res = await apiFetch(`/customers/${id}/addresses`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(
      `GET /customers/${id}/addresses failed with status ${res.status}`,
    );
  }
  return res.json();
}

// Where a company customer's goods were sent before (other than the bill
// address), most recent first.
export interface ShipOption {
  id: number;
  address: string;
}

// Saved ship-to addresses, most recent first.
export async function getCustomerShipAddresses(id: number): Promise<ShipOption[]> {
  const res = await apiFetch(`/customers/${id}/ship-addresses`, { cache: "no-store" });
  if (!res.ok) throw new Error(`GET /customers/${id}/ship-addresses failed with status ${res.status}`);
  return res.json();
}

export async function createCustomerShipAddress(id: number, address: string): Promise<ShipOption> {
  const res = await apiFetch(`/customers/${id}/ship-addresses`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ address }),
  });
  if (!res.ok) throw new Error(`POST /customers/${id}/ship-addresses failed with status ${res.status}`);
  return res.json();
}

export async function deleteCustomerShipAddress(id: number, addressId: number): Promise<void> {
  const res = await apiFetch(`/customers/${id}/ship-addresses/${addressId}`, { method: "DELETE" });
  if (!res.ok && res.status !== 404) {
    throw new Error(`DELETE /customers/${id}/ship-addresses/${addressId} failed with status ${res.status}`);
  }
}

// Ordered default-first by the backend, so [0] is the phone to prefill.
export async function getCustomerPhones(
  id: number,
): Promise<CustomerPhoneItem[]> {
  const res = await apiFetch(`/customers/${id}/phones`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(
      `GET /customers/${id}/phones failed with status ${res.status}`,
    );
  }
  return res.json();
}
