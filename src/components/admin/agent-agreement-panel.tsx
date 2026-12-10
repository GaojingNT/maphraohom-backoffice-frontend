"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Download, FileText } from "lucide-react";
import {
  AGREEMENT_STATUS_LABEL,
  formatAccountNo,
  reopenAgentAgreement,
  verifyAgentAgreement,
  type AgentAgreement,
  type AgreementRecord,
} from "@/lib/api/agreement";
import { useToast } from "@/components/toast-provider";
import { formatCalendarDate, formatDateFull } from "@/lib/format";
import { formatNationalId } from "@/lib/national-id";

const STATUS_CLASS: Record<string, string> = {
  none: "bg-sunken! text-ink-muted!",
  signed: "bg-warning-100! text-warning-700!",
  verified: "bg-receipt-100! text-receipt-600!",
  reopened: "bg-error-100! text-error!",
  outdated: "bg-warning-100! text-warning-700!",
};

// "Chrome 131 on Android"-ish, short enough for a caption.
function shortAgent(ua: string): string {
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "";
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "macOS" : "";
  return [browser, os].filter(Boolean).join(" บน ") || ua.slice(0, 40) || "—";
}

function Row({ k, v, num }: { k: string; v: React.ReactNode; num?: boolean }) {
  return (
    <div className="flex justify-between gap-3 border-b border-line py-2 text-[14px] last:border-b-0">
      <span className="flex-none text-ink-muted">{k}</span>
      <span className={`text-right ${num ? "num" : ""}`}>{v || "—"}</span>
    </div>
  );
}

// Badge for the agent list and this panel.
export function AgreementStatusBadge({ status }: { status: AgentAgreement["status"] }) {
  return <span className={`mk-badge ${STATUS_CLASS[status] ?? ""}`}>{AGREEMENT_STATUS_LABEL[status]}</span>;
}

// The agent agreement on an admin's agent page: status and actions, the
// bank account to pay into, the documents, the details, and the history.
export default function AgentAgreementPanel({
  agentId,
  agreement,
  canUpdate,
}: {
  agentId: number;
  agreement: AgentAgreement;
  canUpdate: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [note, setNote] = useState("");

  const latest: AgreementRecord | undefined = agreement.history[0];
  const active = latest && latest.status !== "reopened" ? latest : undefined;
  const d = agreement.current;
  const nameMatches =
    !!d.bankAccountName &&
    d.bankAccountName.replace(/\s+/g, "").includes(`${d.firstName}${d.lastName}`.replace(/\s+/g, ""));

  async function run(action: () => Promise<void>, done: string) {
    setBusy(true);
    try {
      await action();
      showToast(done);
      setReopening(false);
      setNote("");
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "ทำรายการไม่สำเร็จ", "error");
    } finally {
      setBusy(false);
    }
  }

  async function copyAccount() {
    try {
      await navigator.clipboard.writeText(d.bankAccountNo);
      showToast("คัดลอกเลขบัญชีแล้ว");
    } catch {
      showToast("คัดลอกไม่สำเร็จ", "error");
    }
  }

  return (
    <>
      <div className="mk-card mk-card__pad flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="mk-title">ข้อตกลงการทำงาน</h2>
          <AgreementStatusBadge status={agreement.status} />
        </div>
        {active ? (
          <p className="mk-caption">
            ยืนยันฉบับ <span className="num">{active.version}</span> เมื่อ{" "}
            <span className="num">{formatDateFull(active.signedAt)}</span>
            <br />
            IP <span className="num">{active.ipAddress || "—"}</span> · {shortAgent(active.userAgent)}
            {active.verifiedAt && (
              <>
                <br />
                ตรวจเอกสารแล้วโดย {active.verifiedBy || "—"} · <span className="num">{formatDateFull(active.verifiedAt)}</span>
              </>
            )}
          </p>
        ) : (
          <p className="mk-caption">
            {latest?.status === "reopened"
              ? `ขอให้กรอกใหม่แล้ว${latest.reopenNote ? ` (${latest.reopenNote})` : ""} — ตัวแทนจะเห็นฟอร์มตอนเข้าระบบครั้งถัดไป`
              : "ตัวแทนจะเห็นฟอร์มข้อตกลงตอนเข้าระบบครั้งถัดไป"}
          </p>
        )}
        {active && (
          <a
            href={`/export/agreement/${agentId}?record=${active.id}`}
            className="mk-btn mk-btn--primary mk-btn--lg mk-btn--block"
          >
            <Download />
            ดาวน์โหลด PDF ข้อตกลง
          </a>
        )}
        {active && canUpdate && !reopening && (
          <div className="mk-grid2">
            {active.status === "signed" ? (
              <button
                type="button"
                className="mk-btn mk-btn--type is-receipt"
                disabled={busy}
                onClick={() => void run(() => verifyAgentAgreement(agentId), "บันทึกว่าตรวจเอกสารแล้ว")}
              >
                <Check />
                ตรวจเอกสารแล้ว
              </button>
            ) : (
              <span className="mk-btn mk-btn--outline pointer-events-none text-receipt-600!">
                <Check />
                ตรวจแล้ว
              </span>
            )}
            <button type="button" className="mk-btn mk-btn--danger-ghost" disabled={busy} onClick={() => setReopening(true)}>
              ขอให้กรอกใหม่
            </button>
          </div>
        )}
        {reopening && (
          <div className="flex flex-col gap-2 rounded-xl bg-sunken p-3">
            <label className="mk-label" htmlFor="agr-reopen-note">
              เหตุผลที่ให้กรอกใหม่ <span className="font-normal text-ink-muted">(ตัวแทนจะเห็นข้อความนี้)</span>
            </label>
            <textarea
              id="agr-reopen-note"
              rows={2}
              maxLength={500}
              className="mk-input"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="เช่น รูปสมุดบัญชีไม่ชัด"
            />
            <p className="mk-help">ข้อตกลงเดิมยังเก็บไว้เป็นประวัติ ตัวแทนจะใช้งานระบบไม่ได้จนกว่าจะกรอกและยืนยันใหม่</p>
            <div className="mk-grid2">
              <button type="button" className="mk-btn mk-btn--outline" disabled={busy} onClick={() => setReopening(false)}>
                ยกเลิก
              </button>
              <button
                type="button"
                className="mk-btn mk-btn--danger"
                disabled={busy}
                onClick={() => void run(() => reopenAgentAgreement(agentId, note.trim()), "ส่งให้ตัวแทนกรอกใหม่แล้ว")}
              >
                ยืนยัน ขอให้กรอกใหม่
              </button>
            </div>
          </div>
        )}
      </div>

      {d.bankAccountNo && (
        <div className="mk-card mk-card__pad">
          <h2 className="mk-title mb-1">บัญชีรับเงินเดือน</h2>
          <Row k="ธนาคาร" v={[d.bankName, d.bankBranch && `สาขา${d.bankBranch}`].filter(Boolean).join(" · ")} />
          <Row k="ชื่อบัญชี" v={d.bankAccountName} />
          <div className="flex items-center justify-between gap-3 py-2 text-[14px]">
            <span className="text-ink-muted">เลขที่บัญชี</span>
            <span className="num flex items-center gap-2 text-[16px] font-semibold">
              {formatAccountNo(d.bankAccountNo)}
              <button type="button" className="mk-iconbtn" aria-label="คัดลอกเลขบัญชี" onClick={() => void copyAccount()}>
                <Copy size={16} />
              </button>
            </span>
          </div>
          {!nameMatches && (
            <p className="mk-help text-warning-700!">ชื่อบัญชีไม่ตรงกับชื่อตัวแทน ตรวจก่อนโอน</p>
          )}
        </div>
      )}

      {(d.bankBookImageUrl || d.idCardImageUrl) && (
        <div className="mk-card mk-card__pad flex flex-col gap-2.5">
          <h2 className="mk-title">เอกสารแนบ</h2>
          <div className="mk-grid2">
            {[
              [d.bankBookImageUrl, "หน้าสมุดบัญชี"],
              [d.idCardImageUrl, "บัตรประชาชน"],
            ].map(([url, label]) =>
              url ? (
                <a key={label} href={url} target="_blank" rel="noopener" className="block">
                  {/* eslint-disable-next-line @next/next/no-img-element -- private file served by the API gateway */}
                  <img src={url} alt={label} className="h-[110px] w-full rounded-xl border border-line bg-sunken object-cover" />
                  <span className="mk-caption mt-1 block">{label} · แตะเพื่อเปิดเต็ม</span>
                </a>
              ) : null,
            )}
          </div>
          <p className="mk-help">ไฟล์ส่วนตัว เปิดได้เฉพาะ admin และเจ้าของ</p>
        </div>
      )}

      {active && (
        <div className="mk-card mk-card__pad">
          <h2 className="mk-title mb-1">ข้อมูลส่วนตัว</h2>
          <Row k="ชื่อเล่น" v={d.nickname} />
          <Row k="วันเกิด" v={d.birthDate && formatCalendarDate(d.birthDate)} num />
          <Row k="เลขบัตรประชาชน" v={formatNationalId(d.nationalId)} num />
          <Row k="เบอร์โทร" v={d.phone} num />
          <Row k="LINE ID" v={d.lineId} />
          <Row k="ที่อยู่" v={d.address} />
          <Row k="ผู้ติดต่อฉุกเฉิน" v={d.emergencyName && `${d.emergencyName} (${d.emergencyRelation}) · ${d.emergencyPhone}`} />
        </div>
      )}

      {agreement.history.length > 0 && (
        <div className="rounded-[16px] bg-sunken p-4 text-[13px] leading-[1.6] text-ink-muted">
          <div className="mb-1 flex items-center gap-1.5 font-bold text-ink">
            <FileText size={16} />
            ประวัติข้อตกลง
          </div>
          {agreement.history.map((h) => (
            <div key={h.id}>
              <span className="num">{formatDateFull(h.signedAt)}</span> ยืนยันฉบับ {h.version}
              {h.reopenedAt && (
                <>
                  {" "}· ขอให้กรอกใหม่ <span className="num">{formatDateFull(h.reopenedAt)}</span>
                  {h.reopenNote && ` (${h.reopenNote})`}
                </>
              )}
              {" "}·{" "}
              <a className="text-ocean-700 underline" href={`/export/agreement/${agentId}?record=${h.id}`}>
                PDF
              </a>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
