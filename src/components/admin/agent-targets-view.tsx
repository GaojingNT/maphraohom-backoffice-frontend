"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronLeft, ChevronRight, Copy, Target } from "lucide-react";
import { copyPreviousTargets, setTarget } from "@/lib/api/agents";
import { useToast } from "@/components/toast-provider";
import TopBar, { PageHeading } from "@/components/ui/top-bar";
import { periodLabel, shiftPeriod } from "@/lib/period";
import { toNumber } from "@/lib/money";
import type { AgentTargetRow } from "@/lib/types";

// Monthly targets, one per agent, in kilograms of coconut meat (coconut
// water is shown on the dashboard in litres but doesn't count). Each month
// keeps its own value, so changing this month never rewrites past months.
export default function AgentTargetsView({
  period,
  rows,
}: {
  period: string;
  rows: AgentTargetRow[];
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [values, setValues] = useState<Record<number, string>>(() =>
    Object.fromEntries(rows.map((r) => [r.agentId, r.targetKg ? String(toNumber(r.targetKg)) : ""])),
  );
  const [saved, setSaved] = useState<Record<number, string>>(() => ({ ...values }));
  const [savingId, setSavingId] = useState<number | null>(null);
  const [copying, setCopying] = useState(false);

  function goTo(next: string) {
    router.push(`/admin/agents/targets?period=${next}`);
  }

  async function save(agentId: number) {
    const raw = (values[agentId] ?? "").trim();
    if (raw === "" || Number.isNaN(Number(raw)) || Number(raw) < 0) {
      showToast("กรอกเป้าเป็นกิโลกรัม ตัวเลขตั้งแต่ 0 ขึ้นไป", "error");
      return;
    }
    setSavingId(agentId);
    try {
      await setTarget(agentId, period, raw);
      setSaved((s) => ({ ...s, [agentId]: raw }));
      showToast("บันทึกเป้าแล้ว");
    } catch {
      showToast("บันทึกเป้าไม่สำเร็จ", "error");
    } finally {
      setSavingId(null);
    }
  }

  async function copyPrevious() {
    setCopying(true);
    try {
      const created = await copyPreviousTargets(period);
      showToast(
        created > 0
          ? `คัดลอกเป้าจากเดือนก่อนให้ ${created} คน`
          : "ไม่มีเป้าเดือนก่อนให้คัดลอก (หรือทุกคนมีเป้าแล้ว)",
      );
      router.refresh();
    } catch {
      showToast("คัดลอกเป้าไม่สำเร็จ", "error");
    } finally {
      setCopying(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col pb-24">
      <TopBar backHref="/admin/agents" />
      <div className="flex flex-col gap-4 px-4">
        <PageHeading eyebrow="ตัวแทนขาย" title="ตั้งเป้ารายเดือน" />

        <div className="mk-card mk-card__pad flex items-center justify-between gap-2">
          <button
            type="button"
            className="mk-iconbtn"
            aria-label="เดือนก่อน"
            onClick={() => goTo(shiftPeriod(period, -1))}
          >
            <ChevronLeft />
          </button>
          <b className="text-[16px]">{periodLabel(period)}</b>
          <button
            type="button"
            className="mk-iconbtn"
            aria-label="เดือนถัดไป"
            onClick={() => goTo(shiftPeriod(period, 1))}
          >
            <ChevronRight />
          </button>
        </div>

        <p className="mk-caption">
          เป้าเป็น <b>กิโลกรัม</b> เทียบกับน้ำหนักเนื้อมะพร้าวที่ขายได้ (ไม่รวมน้ำมะพร้าว)
          จากบิลรับเงินที่ไม่ถูกยกเลิก
        </p>

        <button
          type="button"
          onClick={copyPrevious}
          disabled={copying}
          className="mk-btn mk-btn--outline mk-btn--block"
        >
          {copying ? <span className="mk-spin" /> : <Copy />}
          ใช้เป้าเดียวกับเดือนก่อน (คนที่ยังไม่มีเป้า)
        </button>

        {rows.length > 0 ? (
          <div className="mk-card mk-card__pad flex flex-col gap-3">
            {rows.map((r) => {
              const name = [r.firstName, r.lastName].filter(Boolean).join(" ");
              const dirty = (values[r.agentId] ?? "") !== (saved[r.agentId] ?? "");
              return (
                <div key={r.agentId} className="mk-field mb-0!">
                  <label htmlFor={`target-${r.agentId}`} className="mk-label">
                    {name}
                    {!r.isActive && <span className="opt"> (ปิดใช้งาน)</span>}
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="mk-input-wrap min-w-0 flex-1">
                    <input
                      id={`target-${r.agentId}`}
                      inputMode="decimal"
                      placeholder="ยังไม่ตั้งเป้า"
                      value={values[r.agentId] ?? ""}
                      onChange={(e) =>
                        setValues((v) => ({ ...v, [r.agentId]: e.target.value.replace(/[^\d.]/g, "") }))
                      }
                      className="mk-input num min-w-0 flex-1"
                    />
                    <span className="mk-affix pointer-events-none text-ink-muted">กก.</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => save(r.agentId)}
                      disabled={savingId === r.agentId || !dirty}
                      className="mk-btn mk-btn--primary"
                    >
                      {savingId === r.agentId ? <span className="mk-spin" /> : <Check />}
                      บันทึก
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mk-card">
            <div className="mk-empty">
              <div className="mk-empty__ic">
                <Target />
              </div>
              <h3>ยังไม่มีตัวแทน</h3>
              <p>เพิ่มตัวแทนก่อน แล้วค่อยกลับมาตั้งเป้า</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
