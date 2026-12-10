import Link from "next/link";
import { ChevronRight, Plus, Target, Users } from "lucide-react";
import { getAgents } from "@/lib/api/agents";
import { requireAnyPermission } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";
import TopBar, { PageHeading } from "@/components/ui/top-bar";
import Avatar from "@/components/ui/avatar";
import { AgreementStatusBadge } from "@/components/admin/agent-agreement-panel";

export default async function AgentListPage() {
  const { access } = await requireAnyPermission(PERM.userView);
  const agents = await getAgents();
  const canCreate = access.can(PERM.userCreate);
  const canTarget = access.can(PERM.targetManage);

  return (
    <div className="flex flex-1 flex-col pb-24">
      <TopBar backHref="/admin">
        {canCreate && (
          <Link href="/admin/agents/new" className="mk-btn mk-btn--primary">
            <Plus />
            เพิ่มตัวแทน
          </Link>
        )}
      </TopBar>
      <div className="flex flex-col gap-4 px-4">
        <PageHeading eyebrow="ตั้งค่า" title="จัดการตัวแทน" />

        {canTarget && (
          <div className="mk-rows">
            <Link href="/admin/agents/targets" className="mk-menurow">
              <span className="mk-menurow__ic">
                <Target />
              </span>
              <span className="mk-menurow__t">
                <b>ตั้งเป้ารายเดือน</b>
                <small>เป้ายอดเนื้อมะพร้าวของตัวแทนแต่ละคน</small>
              </span>
              <ChevronRight className="mk-billrow__chev" />
            </Link>
          </div>
        )}

        {agents.length > 0 ? (
          <div className="mk-rows">
            {agents.map((agent) => {
              const name = [agent.firstName, agent.lastName]
                .filter(Boolean)
                .join(" ");
              return (
                <Link
                  key={agent.id}
                  href={`/admin/agents/${agent.id}`}
                  className="mk-menurow"
                >
                  <Avatar src={agent.avatar} size={40} />
                  <span className="mk-menurow__t">
                    <b className="truncate">
                      {name || agent.email}
                      {!agent.isActive && (
                        <span className="mk-badge ml-2 bg-error-100! text-error!">
                          ปิดใช้งาน
                        </span>
                      )}
                    </b>
                    <small className="truncate">
                      {agent.store?.name ?? "ยังไม่ผูกร้าน"} · {agent.phone || agent.email}
                      {agent.createdBy && ` · สร้างโดย ${agent.createdBy.name}`}
                    </small>
                    {agent.agreementStatus && (
                      <span className="mt-1 block">
                        <AgreementStatusBadge status={agent.agreementStatus} />
                      </span>
                    )}
                  </span>
                  <ChevronRight className="mk-billrow__chev" />
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="mk-card">
            <div className="mk-empty">
              <div className="mk-empty__ic">
                <Users />
              </div>
              <h3>ยังไม่มีตัวแทน</h3>
              <p>เพิ่มตัวแทนเพื่อให้ออกบิลรับเงินได้ โดยเห็นเฉพาะบิลของตัวเอง</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
