import { notFound } from "next/navigation";
import BillDetailView from "@/components/bills/bill-detail-view";
import { getBill } from "@/lib/api/bills";
import { getAccess } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";

export default async function BillDetailPage(props: PageProps<"/bills/[id]">) {
  const { access } = await getAccess();
  const { id } = await props.params;
  const billId = Number(id);
  if (!Number.isInteger(billId)) notFound();

  let bill;
  try {
    bill = await getBill(billId);
  } catch {
    notFound();
  }

  return (
    <BillDetailView
      bill={bill}
      view={{
        showStore: access.showStore,
        showPlatform: access.showPlatform,
        showFulfillment: access.can(PERM.billFulfillment),
        canEdit:
          !bill.deletedAt &&
          (access.can(PERM.billUpdateAny) || access.can(PERM.billUpdateOwn)),
        canDelete:
          !bill.deletedAt &&
          (access.can(PERM.billDeleteAny) || access.can(PERM.billDeleteOwn)),
      }}
    />
  );
}
