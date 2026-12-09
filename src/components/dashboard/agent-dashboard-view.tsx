"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Target, Users } from "lucide-react";
import { formatBaht } from "@/lib/format";
import { toNumber } from "@/lib/money";
import { currentPeriod, periodLabel, shiftPeriod } from "@/lib/period";
import Avatar from "@/components/ui/avatar";
import type { AgentDashboard, DashboardRow } from "@/lib/types";

// "120.5 กก." / "30 ลิตร" — up to 3 decimals, none when whole.
function amountOf(value: string | null, unit: string) {
  return `${toNumber(value).toLocaleString("en-US", { maximumFractionDigits: 3 })} ${unit}`;
}

function personName(r: DashboardRow) {
  return [r.firstName, r.lastName].filter(Boolean).join(" ");
}

function percentText(p: string | null) {
  return p == null ? "—" : `${toNumber(p).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`;
}

// Progress bar toward the target (coconut-meat kilograms only). Capped visually at
// 100% but the percentage text shows the real figure.
function Progress({ row }: { row: DashboardRow }) {
  const pct = row.achievementPercent == null ? 0 : Math.min(100, toNumber(row.achievementPercent));
  const done = pct >= 100;
  return (
    <div
      className="h-2.5 w-full overflow-hidden rounded-full bg-(--surface-sunken)"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-label="ความคืบหน้าเทียบเป้า"
    >
      <div
        className={`h-full rounded-full ${done ? "bg-receipt-600" : "bg-(--sand-500)"}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

function AgentCard({
  row,
  billsHref,
}: {
  row: DashboardRow;
  billsHref?: string;
}) {
  const body = (
    <>
      <div className="flex items-center gap-3">
        <Avatar src={row.avatar} size={36} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <b className="truncate text-[15px]">
              {personName(row)}
              {!row.isActive && <span className="mk-caption"> (ปิดใช้งาน)</span>}
            </b>
            <span className="num text-[15px] font-bold">{percentText(row.achievementPercent)}</span>
          </div>
          <div className="mk-caption num">{row.billCount} บิล</div>
        </div>
      </div>
      <div className="mt-2">
        <Progress row={row} />
      </div>
      <div className="mt-1.5 flex justify-between gap-2 text-[13px]">
        <span className="num">
          เนื้อมะพร้าว <b>{amountOf(row.coconutMeatKg, "กก.")}</b>
          {row.targetKg != null ? ` / เป้า ${amountOf(row.targetKg, "กก.")}` : " · ยังไม่ตั้งเป้า"}
        </span>
        <span className="num flex-none text-ink-muted">{formatBaht(row.coconutMeatAmount)}</span>
      </div>
      <div className="mt-0.5 flex justify-between gap-2 text-[13px]">
        <span className="num">
          น้ำมะพร้าว <b>{amountOf(row.coconutWaterLiters, "ลิตร")}</b>
        </span>
        <span className="num flex-none text-ink-muted">{formatBaht(row.coconutWaterAmount)}</span>
      </div>
      {toNumber(row.otherAmount) > 0 && (
        <div className="mk-caption num mt-0.5 flex justify-between gap-2">
          <span>อื่นๆ</span>
          <span>{formatBaht(row.otherAmount)}</span>
        </div>
      )}
    </>
  );
  return billsHref ? (
    <Link href={billsHref} className="block py-3">
      {body}
    </Link>
  ) : (
    <div className="py-3">{body}</div>
  );
}

export default function AgentDashboardView({
  data,
  allAgents,
  canManageTargets,
  canFilterBills,
  tabs,
}: {
  tabs?: React.ReactNode;
  data: AgentDashboard;
  // false: the agent's own dashboard (one row, themselves).
  allAgents: boolean;
  canManageTargets: boolean;
  canFilterBills: boolean;
}) {
  const router = useRouter();
  const period = data.period;
  const isCurrent = period === currentPeriod();
  const goTo = (next: string) => router.push(`/dashboard?period=${next}`);
  const totals = data.totals;
  const self = !allAgents ? data.agents[0] : undefined;

  return (
    <div className="flex flex-1 flex-col pb-24">
      <div className="mk-header">
        <div>
          <div className="mk-eyebrow">{allAgents ? "ผลงานตัวแทน" : "ยอดของฉัน"}</div>
          <h1 className="mk-h1">รายงาน</h1>
        </div>
      </div>
      {tabs}

      <div className="flex flex-col gap-3 px-4">
        <div className="mk-card mk-card__pad flex items-center justify-between gap-2">
          <button type="button" className="mk-iconbtn" aria-label="เดือนก่อน" onClick={() => goTo(shiftPeriod(period, -1))}>
            <ChevronLeft />
          </button>
          <b className="text-[16px]">{periodLabel(period)}</b>
          <button
            type="button"
            className="mk-iconbtn"
            aria-label="เดือนถัดไป"
            disabled={isCurrent}
            onClick={() => goTo(shiftPeriod(period, 1))}
          >
            <ChevronRight />
          </button>
        </div>

        {allAgents ? (
          <>
            <div className="mk-card mk-kpis">
              <div className="mk-kpi">
                <div className="mk-kpi__l">เนื้อมะพร้าว</div>
                <div className="mk-kpi__v is-in">{amountOf(totals.coconutMeatKg, "กก.")}</div>
                <div className="mk-caption num">{formatBaht(totals.coconutMeatAmount)}</div>
              </div>
              <div className="mk-kpi">
                <div className="mk-kpi__l">น้ำมะพร้าว</div>
                <div className="mk-kpi__v">{amountOf(totals.coconutWaterLiters, "ลิตร")}</div>
                <div className="mk-caption num">{formatBaht(totals.coconutWaterAmount)}</div>
              </div>
              <div className="mk-kpi">
                <div className="mk-kpi__l">รวมเทียบเป้า</div>
                <div className="mk-kpi__v">{percentText(totals.achievementPercent)}</div>
              </div>
            </div>

            {canManageTargets && (
              <Link href={`/admin/agents/targets?period=${period}`} className="mk-btn mk-btn--outline mk-btn--block">
                <Target />
                ตั้งเป้าเดือนนี้
              </Link>
            )}

            {data.agents.length > 0 ? (
              <div className="mk-card mk-card__pad divide-y divide-(--line)">
                {data.agents.map((row) => (
                  <AgentCard
                    key={row.agentId}
                    row={row}
                    billsHref={canFilterBills ? `/?createdBy=${row.agentId}` : undefined}
                  />
                ))}
              </div>
            ) : (
              <div className="mk-card">
                <div className="mk-empty">
                  <div className="mk-empty__ic">
                    <Users />
                  </div>
                  <h3>ยังไม่มีตัวแทน</h3>
                  <p>เพิ่มตัวแทนได้ที่ จัดการ › จัดการตัวแทน</p>
                </div>
              </div>
            )}
          </>
        ) : self ? (
          <div className="mk-card mk-card__pad">
            <AgentCard row={self} />
          </div>
        ) : null}

        <p className="mk-caption">
          ยอดคิดจากบิลรับเงินที่ยังไม่ถูกยกเลิก เป้าเป็นกิโลกรัมของเนื้อมะพร้าวเท่านั้น
          น้ำมะพร้าวนับเป็นลิตร (จำนวนขวด × ลิตรต่อขวด) ยอดเงินเป็นยอดสินค้าก่อนหักส่วนลด ไม่รวมค่าส่ง
        </p>
      </div>
    </div>
  );
}
