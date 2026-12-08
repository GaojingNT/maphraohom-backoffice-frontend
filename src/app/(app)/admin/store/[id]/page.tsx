import { notFound } from "next/navigation";
import StoreEditView from "@/components/admin/store-edit-view";
import { getStore } from "@/lib/api/stores";
import { requireAnyPermission } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";

export default async function StoreEditPage(
  props: PageProps<"/admin/store/[id]">,
) {
  await requireAnyPermission(PERM.storeManage);
  const { id } = await props.params;
  const storeId = Number(id);
  if (!Number.isInteger(storeId)) notFound();

  let store;
  try {
    store = await getStore(storeId);
  } catch {
    notFound();
  }

  return <StoreEditView store={store} />;
}
