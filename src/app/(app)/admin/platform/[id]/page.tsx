import { notFound } from "next/navigation";
import PlatformEditView from "@/components/admin/platform-edit-view";
import { getPlatformType } from "@/lib/api/platform-types";
import { requireAnyPermission } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";

export default async function PlatformEditPage(
  props: PageProps<"/admin/platform/[id]">,
) {
  await requireAnyPermission(PERM.platformManage);
  const { id } = await props.params;
  const platformId = Number(id);
  if (!Number.isInteger(platformId)) notFound();

  let platform;
  try {
    platform = await getPlatformType(platformId);
  } catch {
    notFound();
  }

  return <PlatformEditView platform={platform} />;
}
