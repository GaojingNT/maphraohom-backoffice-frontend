import PlatformEditView from "@/components/admin/platform-edit-view";
import { requireAnyPermission } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";

export default async function NewPlatformPage() {
  await requireAnyPermission(PERM.platformManage);
  return <PlatformEditView />;
}
