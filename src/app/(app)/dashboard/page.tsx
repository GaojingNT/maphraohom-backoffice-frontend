import AgentDashboardView from "@/components/dashboard/agent-dashboard-view";
import ReportTabs from "@/components/reports/report-tabs";
import { getAgentDashboard } from "@/lib/api/agents";
import { requireAnyPermission } from "@/lib/auth/access";
import { PERM, reportMenuOf } from "@/lib/permissions";
import { currentPeriod, isValidPeriod } from "@/lib/period";

// The รายงาน menu's second tab. Admin: every agent's month (coconut-meat sales vs target, plus coconut
// water and other sales). Agent: the same for themselves only — the
// backend decides which rows come back.
export default async function DashboardPage(props: PageProps<"/dashboard">) {
  const { access, menuKeys } = await requireAnyPermission(
    PERM.dashboardViewAny,
    PERM.dashboardViewOwn,
  );
  const raw = (await props.searchParams).period;
  const requested = Array.isArray(raw) ? raw[0] : raw;
  const period = isValidPeriod(requested) ? requested : currentPeriod();
  const data = await getAgentDashboard(period);
  return (
    <AgentDashboardView
      data={data}
      allAgents={access.can(PERM.dashboardViewAny)}
      canManageTargets={access.can(PERM.targetManage)}
      canFilterBills={access.canFilterCreator}
      tabs={<ReportTabs active="agents" info={reportMenuOf(access, menuKeys)} />}
    />
  );
}
