import { notFound } from "next/navigation";
import AgentEditView from "@/components/admin/agent-edit-view";
import AgentAgreementPanel from "@/components/admin/agent-agreement-panel";
import { getAgent } from "@/lib/api/agents";
import { getAgentAgreement } from "@/lib/api/agreement";
import { getStores } from "@/lib/api/stores";
import { requireAnyPermission } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";

export default async function EditAgentPage(
  props: PageProps<"/admin/agents/[id]">,
) {
  const { access } = await requireAnyPermission(PERM.userUpdate);
  const { id } = await props.params;
  const agentId = Number(id);
  if (!Number.isInteger(agentId)) notFound();

  let agent;
  try {
    agent = await getAgent(agentId);
  } catch {
    notFound();
  }
  const [stores, agreement] = await Promise.all([
    getStores(),
    getAgentAgreement(agentId).catch(() => null),
  ]);

  return (
    <AgentEditView
      agent={agent}
      stores={stores}
      agreementPanel={
        agreement && (
          <AgentAgreementPanel
            agentId={agentId}
            agreement={agreement}
            canUpdate={access.can(PERM.userUpdate)}
          />
        )
      }
    />
  );
}
