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
  // The view keeps the inputs in local state; keying on the saved values
  // remounts it when they change on the server (e.g. after "copy last
  // month" refreshes the page), so it shows the new targets.
  const key = `${period}:${rows.map((r) => `${r.agentId}=${r.targetAmount ?? ""}`).join(",")}`;
  return <AgentTargetsView key={key} period={period} rows={rows} />;
}
