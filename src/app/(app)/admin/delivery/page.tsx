import DeliverySettingsView from "@/components/delivery/settings-view";
import TopBar, { PageHeading } from "@/components/ui/top-bar";
import { getDeliverySettings } from "@/lib/api/deliveries";
import { requireAnyPermission } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";

export default async function DeliverySettingsPage() {
  await requireAnyPermission(PERM.deliveryManage);
  const settings = await getDeliverySettings();
  return (
    <div className="flex flex-1 flex-col pb-24">
      <TopBar backHref="/admin" />
      <div className="flex flex-col gap-4 px-4">
        <PageHeading eyebrow="การจัดส่ง" title="ตั้งค่ารอบส่ง" />
        <DeliverySettingsView settings={settings} />
      </div>
    </div>
  );
}
