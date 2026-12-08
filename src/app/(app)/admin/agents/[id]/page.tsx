import { notFound } from "next/navigation";
import AgentEditView from "@/components/admin/agent-edit-view";
import { getAgent } from "@/lib/api/agents";
import { getStores } from "@/lib/api/stores";
import { requireAnyPermission } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";

export default async function EditAgentPage(
  props: PageProps<"/admin/agents/[id]">,
) {
  await requireAnyPermission(PERM.userUpdate);
  const { id } = await props.params;
  const agentId = Number(id);
  if (!Number.isInteger(agentId)) notFound();

  let agent;
  try {
    agent = await getAgent(agentId);
  } catch {
    notFound();
  }
  const stores = await getStores();

  return <AgentEditView agent={agent} stores={stores} />;
}
