import CreateBillGuard from "@/components/bills/create-bill-guard";
import { getStores } from "@/lib/api/stores";
import { getProducts } from "@/lib/api/products";
import { getPlatformTypes } from "@/lib/api/platform-types";
import { requireAnyPermission } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";
import { loadFulfillmentOptions } from "@/lib/api/stock";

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

  const [stores, products, platforms, fulfillment] = await Promise.all([
    access.showStore ? getStores() : Promise.resolve([]),
    getProducts(),
    access.showPlatform ? getPlatformTypes() : Promise.resolve([]),
    access.can(PERM.billFulfillment) ? loadFulfillmentOptions() : Promise.resolve(undefined),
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
    />
  );
}
