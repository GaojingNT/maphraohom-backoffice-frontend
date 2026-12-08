import AgentEditView from "@/components/admin/agent-edit-view";
import { getStores } from "@/lib/api/stores";
import { requireAnyPermission } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";

export default async function NewAgentPage() {
  await requireAnyPermission(PERM.userCreate);
  const stores = await getStores();
  return <AgentEditView stores={stores} />;
}
