"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, CircleAlert, Clock, Undo2, X } from "lucide-react";
import { decideBill, type BillDecision } from "@/lib/api/bills";
import { supplierName, type Supplier } from "@/lib/api/stock";
import { formatDateFull } from "@/lib/format";
import { dayFull } from "@/lib/delivery";
import { useToast } from "@/components/toast-provider";
import ShipDateField, { chosenShipDate, useShipProposals } from "@/components/delivery/ship-date-field";
import {
  APPROVAL_LABEL,
  approvalOf,
  type ApprovalEvent,
  type Bill,
} from "@/lib/types";

const EVENT_LABEL: Record<ApprovalEvent["action"], string> = {
  submitted: "ส่งบิลให้อนุมัติ",
  resubmitted: "แก้ไขแล้วส่งใหม่",
  approved: "อนุมัติ",
  returned: "ส่งกลับแก้ไข",
  rejected: "ไม่อนุมัติ",
};

const STATUS_STYLE = {
  pending: "bg-warning-100! text-warning-700!",
  returned: "bg-ocean-100! text-ocean-700!",
  rejected: "bg-error-100! text-error!",
  approved: "bg-receipt-100! text-receipt-600!",
} as const;

function personName(p: ApprovalEvent["actor"]): string {
  return p ? [p.firstName, p.lastName].filter(Boolean).join(" ") : "";
}

// The approval card on a bill's detail page: its status, the latest reason,
// the history, and — for admins (approval set) while the bill still waits —
// the approve / return / reject actions. Shown only for bills that needed
// approval (they have a history) or aren't approved.
export default function BillApprovalPanel({
  bill,
  approval,
  onDecided,
}: {
  bill: Bill;
  // Admins who may decide: the suppliers for the channel picker.
  approval?: { suppliers: Supplier[] };
  onDecided: (bill: Bill) => void;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const status = approvalOf(bill);
  const history = bill.approvalHistory ?? [];
  // Pre-filled when an admin already set the channel by editing the bill.
  const [channel, setChannel] = useState(() =>
    bill.fulfillmentType === "stock"
      ? "stock"
      : bill.fulfillmentType === "supplier" && bill.fulfillmentSupplier
        ? `supplier:${bill.fulfillmentSupplier.id}`
        : "",
  );
  const [pickedDate, setPickedDate] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<BillDecision | null>(null);
  const [error, setError] = useState("");

  const canDecide =
    !!approval && !bill.deletedAt && (status === "pending" || status === "returned");
  const needsChannel = bill.type === "receipt";
  const proposals = useShipProposals(canDecide && needsChannel);

  if (status === "approved" && history.length === 0) return null;

  async function decide(decision: BillDecision) {
    setError("");
    if (decision === "approve" && needsChannel && !channel) {
      setError("เลือกช่องทางส่งก่อนอนุมัติ");
      return;
    }
    if (decision !== "approve" && !note.trim()) {
      setError("ใส่เหตุผลให้ตัวแทนทราบ");
      return;
    }
    setBusy(decision);
    try {
      const body =
        decision === "approve"
          ? channel === "stock"
            ? {
                fulfillmentType: "stock" as const,
                shipDate: chosenShipDate(proposals, "stock", pickedDate),
                note: note.trim(),
              }
            : channel
              ? {
                  fulfillmentType: "supplier" as const,
                  fulfillmentSupplierId: Number(channel.split(":")[1]),
                  shipDate: chosenShipDate(proposals, "supplier", pickedDate),
                  note: note.trim(),
                }
              : { note: note.trim() }
          : { note: note.trim() };
      const next = await decideBill(bill.id, decision, body);
      onDecided(next);
      setNote("");
      showToast(
        decision === "approve"
          ? `อนุมัติแล้ว · เลขที่ ${next.receiptNo}${next.shipDate ? ` · ส่ง${dayFull(next.shipDate)}` : ""}`
          : decision === "return"
            ? "ส่งกลับให้ตัวแทนแก้ไขแล้ว"
            : "ไม่อนุมัติบิลนี้แล้ว",
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mk-card mk-card__pad">
      <div className="flex items-center justify-between gap-2">
        <h2 className="mk-title">การอนุมัติ</h2>
        <span className={`mk-badge ${STATUS_STYLE[status]}`}>
          {status === "pending" ? <Clock /> : status === "approved" ? <Check strokeWidth={3} /> : status === "returned" ? <Undo2 /> : <X />}
          {APPROVAL_LABEL[status]}
        </span>
      </div>

      {(status === "returned" || status === "rejected") && bill.approvalNote && (
        <div className={`mk-alert mt-2.5 ${STATUS_STYLE[status]}`} role="status">
          <CircleAlert />
          <span>
            เหตุผล: <b>{bill.approvalNote}</b>
          </span>
        </div>
      )}
      {status === "pending" && !approval && (
        <div className="mk-help mt-2">
          รอ admin อนุมัติ — หลังอนุมัติแล้วบิลจะมีเลขที่ พิมพ์ได้ และทราบวันส่ง
        </div>
      )}
      {status === "returned" && !approval && (
        <div className="mk-help mt-2">กด “แก้ไข” ด้านบน แก้ตามเหตุผล แล้วบันทึกเพื่อส่งใหม่</div>
      )}

      {canDecide && (
        <div className="mt-3 flex flex-col gap-2.5 border-t border-dashed border-line-strong pt-3">
          {needsChannel && (
            <div>
              <span className="mk-label" id="approve-channel-label">
                ช่องทางส่ง <span className="req">*</span>
              </span>
              <div className="mk-storechips" role="group" aria-labelledby="approve-channel-label">
                <button
                  type="button"
                  aria-pressed={channel === "stock"}
                  className="mk-chip"
                  onClick={() => setChannel("stock")}
                >
                  คลัง
                </button>
                {approval.suppliers.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={channel === `supplier:${s.id}`}
                    className="mk-chip"
                    onClick={() => setChannel(`supplier:${s.id}`)}
                  >
                    ฝากส่ง · {supplierName(s)}
                  </button>
                ))}
              </div>
              {channel && (
                <ShipDateField
                  channel={channel === "stock" ? "stock" : "supplier"}
                  proposals={proposals}
                  picked={pickedDate}
                  onPick={setPickedDate}
                />
              )}
            </div>
          )}
          <div className="mk-field">
            <label htmlFor="approval-note" className="mk-label">
              เหตุผล <span className="mk-caption">(จำเป็นเมื่อส่งกลับหรือไม่อนุมัติ)</span>
            </label>
            <textarea
              id="approval-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              maxLength={500}
              placeholder="เช่น ราคาเนื้อพับไม่ถูกต้อง"
              className="mk-input"
            />
          </div>
          {error && (
            <div role="alert" className="mk-alert mk-alert--error">
              <CircleAlert />
              {error}
            </div>
          )}
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => decide("approve")}
            className="mk-btn mk-btn--type mk-btn--lg mk-btn--block"
          >
            <Check />
            {busy === "approve" ? "กำลังอนุมัติ…" : "อนุมัติ"}
          </button>
          <div className="flex gap-2">
            {status === "pending" && (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => decide("return")}
                className="mk-btn mk-btn--outline flex-1"
              >
                <Undo2 />
                {busy === "return" ? "กำลังส่ง…" : "ส่งกลับแก้ไข"}
              </button>
            )}
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => decide("reject")}
              className="mk-btn mk-btn--danger-ghost flex-1"
            >
              <X />
              {busy === "reject" ? "กำลังบันทึก…" : "ไม่อนุมัติ"}
            </button>
          </div>
        </div>
      )}

      {history.length > 0 && (
        <ol className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
          {history.map((e, i) => (
            <li key={i} className="text-[13px] leading-5">
              <div>
                <b>{EVENT_LABEL[e.action]}</b>
                {personName(e.actor) && <span> · {personName(e.actor)}</span>}
              </div>
              <div className="mk-caption num">{formatDateFull(e.createdAt)}</div>
              {e.note && <div className="mt-0.5">“{e.note}”</div>}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
