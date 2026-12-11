import CreateBillGuard from "@/components/bills/create-bill-guard";
import { getStores } from "@/lib/api/stores";
import { getProducts } from "@/lib/api/products";
import { getPlatformTypes } from "@/lib/api/platform-types";
import { requireAnyPermission } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";
import { getSupplierStatement, loadFulfillmentOptions, type StatementRange } from "@/lib/api/stock";
import { getCustomer, getCustomerAddresses } from "@/lib/api/customers";
import { isValidDay, isValidPeriod } from "@/lib/period";
import { paymentPrefill, type PaymentPrefill } from "@/lib/supplier-payment";

function first(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

// ?type=payment&statement=<supplierId>&period=… (or &from=…&to=…): a
// payment bill prefilled from that supplier statement. Admins only.
async function loadPrefill(sp: Record<string, string | string[] | undefined>): Promise<PaymentPrefill | undefined> {
  const supplierId = Number(first(sp.statement));
  if (!Number.isInteger(supplierId) || supplierId <= 0) return undefined;
  const from = first(sp.from);
  const to = first(sp.to);
  const period = first(sp.period);
  const range: StatementRange | null =
    isValidDay(from) && isValidDay(to) && from <= to ? { from, to } : isValidPeriod(period) ? { period } : null;
  if (!range) return undefined;
  try {
    const [statement, customer, addresses] = await Promise.all([
      getSupplierStatement(supplierId, range),
      getCustomer(supplierId),
      getCustomerAddresses(supplierId).catch(() => []),
    ]);
    return paymentPrefill(statement, customer, addresses[0]?.address ?? "");
  } catch {
    return undefined;
  }
}

export default async function CreateBillPage(props: PageProps<"/create">) {
  const { access } = await requireAnyPermission(PERM.billCreate);
  const searchParams = await props.searchParams;
  const rawType = searchParams.type;
  // Users who can't choose (agents) always issue receipts.
  const initialType = access.showType
    ? Array.isArray(rawType)
      ? rawType[0]
      : rawType
    : "receipt";

  const canFulfill = access.can(PERM.billFulfillment);
  const [stores, products, platforms, fulfillment, prefill] = await Promise.all([
    access.showStore ? getStores() : Promise.resolve([]),
    getProducts(),
    access.showPlatform ? getPlatformTypes() : Promise.resolve([]),
    canFulfill ? loadFulfillmentOptions() : Promise.resolve(undefined),
    canFulfill && initialType === "payment" ? loadPrefill(searchParams) : Promise.resolve(undefined),
  ]);

  return (
    <CreateBillGuard
      initialType={initialType}
      stores={stores}
      products={products}
      platforms={platforms}
      lockStore={!access.showStore}
      lockPlatform={!access.showPlatform}
      fulfillment={fulfillment}
      prefill={prefill}
    />
  );
}
