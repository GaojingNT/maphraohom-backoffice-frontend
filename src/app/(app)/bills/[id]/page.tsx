import { notFound } from "next/navigation";
import BillDetailView from "@/components/bills/bill-detail-view";
import { getBill } from "@/lib/api/bills";
import { getSuppliers } from "@/lib/api/stock";
import { approvalOf } from "@/lib/types";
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

  // Without bill:approve (agents) a bill can be changed only while it
  // waits or was sent back; the backend enforces the same (409).
  const canApprove = access.can(PERM.billApprove);
  const status = approvalOf(bill);
  const ownerMayChange = canApprove || status === "pending" || status === "returned";
  const approval =
    canApprove && !bill.deletedAt && (status === "pending" || status === "returned")
      ? { suppliers: await getSuppliers().catch(() => []) }
      : undefined;

  return (
    <BillDetailView
      // The view keeps the bill in state (slips change it in place), so a
      // newer copy from the server — after an edit or a decision —
      // remounts it instead of being ignored.
      key={`${bill.updatedAt}|${bill.approvalStatus ?? ""}|${bill.deliveryStatus ?? ""}|${bill.shipDate ?? ""}`}
      bill={bill}
      view={{
        showStore: access.showStore,
        showPlatform: access.showPlatform,
        showFulfillment: access.can(PERM.billFulfillment),
        approval,
        canManageDelivery: access.can(PERM.deliveryManage),
        canEdit:
          !bill.deletedAt &&
          ownerMayChange &&
          (access.can(PERM.billUpdateAny) || access.can(PERM.billUpdateOwn)),
        canDelete:
          !bill.deletedAt &&
          ownerMayChange &&
          (access.can(PERM.billDeleteAny) || access.can(PERM.billDeleteOwn)),
      }}
    />
  );
}
