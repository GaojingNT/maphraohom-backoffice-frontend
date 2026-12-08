import AgentTargetsView from "@/components/admin/agent-targets-view";
import { getTargets } from "@/lib/api/agents";
import { requireAnyPermission } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";
import { currentPeriod, isValidPeriod } from "@/lib/period";

export default async function AgentTargetsPage(
  props: PageProps<"/admin/agents/targets">,
) {
  await requireAnyPermission(PERM.targetManage);
  const raw = (await props.searchParams).period;
  const requested = Array.isArray(raw) ? raw[0] : raw;
  const period = isValidPeriod(requested) ? requested : currentPeriod();
  const rows = await getTargets(period);
  return <AgentTargetsView key={period} period={period} rows={rows} />;
}
