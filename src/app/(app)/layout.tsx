import { redirect } from "next/navigation";
import BottomNav from "@/components/bottom-nav";
import { getAccess } from "@/lib/auth/access";
import { getPendingCount } from "@/lib/api/bills";
import { getDeliveryCount } from "@/lib/api/deliveries";
import { hasMenu, PERM, reportMenuOf } from "@/lib/permissions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // The nav shows only what the user's role may open (GET /auth/profile
  // role.menus + permissions); the backend enforces it either way.
  const { profile, access, menuKeys } = await getAccess();
  // Agents accept the agent agreement before anything else.
  if (profile.agreementRequired) redirect("/agreement");
  const [pendingCount, deliveryCount] = await Promise.all([
    access.can(PERM.billApprove) ? getPendingCount() : 0,
    access.can(PERM.deliveryManage) ? getDeliveryCount() : 0,
  ]);
  return (
    <>
      <div className="flex min-h-dvh justify-center bg-frame">
        <div className="mk relative flex min-h-dvh w-full max-w-[430px] flex-col bg-bg shadow-[0_0_0_1px_rgba(31,26,20,0.06)]">
          {children}
        </div>
      </div>
      <BottomNav
        showCreate={access.can(PERM.billCreate)}
        reportHref={reportMenuOf(access, menuKeys).href}
        showStock={hasMenu(menuKeys, "stock") && access.can(PERM.stockManage)}
        canPickType={access.showType}
        pendingCount={pendingCount}
        deliveryCount={deliveryCount}
      />
    </>
  );
}
