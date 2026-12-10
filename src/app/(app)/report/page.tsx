import ReportView from "@/components/reports/report-view";
import ReportTabs from "@/components/reports/report-tabs";
import { getBills } from "@/lib/api/bills";
import { getStores } from "@/lib/api/stores";
import { redirect } from "next/navigation";
import { getAccess, requireAnyPermission } from "@/lib/auth/access";
import { PERM, reportMenuOf } from "@/lib/permissions";

// Totals are computed from GET /bills, which the backend already limits to
// the user's own bills for agents — so an agent's report is theirs only.
// Only approved bills count.
// Agents don't see the shop overview — /report (an old link or bookmark)
// takes them to their own target instead.
export default async function ReportPage() {
  const ctx = await getAccess();
  if (!ctx.access.can(PERM.reportView)) {
    const agentsHref = reportMenuOf(ctx.access, ctx.menuKeys).href;
    if (agentsHref) redirect(agentsHref);
  }
  const { access, menuKeys } = await requireAnyPermission(PERM.reportView);
  const [bills, stores] = await Promise.all([
    getBills({ approvalStatus: "approved" }),
    access.showStore ? getStores() : Promise.resolve([]),
  ]);
  return (
    <ReportView
      bills={bills}
      stores={stores}
      tabs={<ReportTabs active="overview" info={reportMenuOf(access, menuKeys)} />}
    />
  );
}
