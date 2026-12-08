import Link from "next/link";

// Tabs at the top of the รายงาน menu: the shop overview (/report, money in
// and out) and agent performance vs target (/dashboard). Shown only when
// the user may open both; a user with just one sees that page alone.
export interface ReportTabsInfo {
  showOverview: boolean;
  showAgents: boolean;
  // Agents see their own target, admins every agent's.
  agentsLabel: string;
}

export default function ReportTabs({
  active,
  info,
}: {
  active: "overview" | "agents";
  info: ReportTabsInfo;
}) {
  if (!info.showOverview || !info.showAgents) return null;
  return (
    <div className="px-4 pb-3">
      <nav className="mk-seg" aria-label="ประเภทรายงาน">
        <Link
          href="/report"
          aria-pressed={active === "overview"}
          aria-current={active === "overview" ? "page" : undefined}
        >
          ภาพรวมร้าน
        </Link>
        <Link
          href="/dashboard"
          aria-pressed={active === "agents"}
          aria-current={active === "agents" ? "page" : undefined}
        >
          {info.agentsLabel}
        </Link>
      </nav>
    </div>
  );
}
