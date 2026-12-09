import { notFound } from "next/navigation";
import BillFormView from "@/components/bills/bill-form-view";
import { getBill } from "@/lib/api/bills";
import { getProducts } from "@/lib/api/products";
import { getStores } from "@/lib/api/stores";
import { getPlatformTypes } from "@/lib/api/platform-types";
import { requireAnyPermission } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";
import { loadFulfillmentOptions } from "@/lib/api/stock";

export default async function EditBillPage(
  props: PageProps<"/bills/[id]/edit">,
) {
  const { access } = await requireAnyPermission(
    PERM.billUpdateAny,
    PERM.billUpdateOwn,
  );
  const { id } = await props.params;
  const billId = Number(id);
  if (!Number.isInteger(billId)) notFound();

  let bill;
  try {
    bill = await getBill(billId);
  } catch {
    notFound();
  }
  // A cancelled bill (visible to bill:view_deleted) can't be edited.
  if (bill.deletedAt) notFound();

  const [stores, products, platforms, fulfillment] = await Promise.all([
    access.showStore ? getStores() : Promise.resolve([]),
    getProducts(),
    access.showPlatform ? getPlatformTypes() : Promise.resolve([]),
    access.can(PERM.billFulfillment) ? loadFulfillmentOptions() : Promise.resolve(undefined),
  ]);

  return (
    <BillFormView
      type={bill.type}
      stores={stores}
      products={products}
      platforms={platforms}
      editingBill={bill}
      lockStore={!access.showStore}
      lockPlatform={!access.showPlatform}
      fulfillment={fulfillment}
    />
  );
}
