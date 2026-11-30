import { notFound } from "next/navigation";
import PlatformEditView from "@/components/admin/platform-edit-view";
import { getPlatformType } from "@/lib/api/platform-types";

export default async function PlatformEditPage(
  props: PageProps<"/admin/platform/[id]">,
) {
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
