"use client";

import { useEffect, useState } from "react";
import { CircleAlert, Truck } from "lucide-react";
import {
  failDelivery,
  getShipProposals,
  reopenDeliveries,
  rescheduleDelivery,
  shipDelivery,
  type ShipProposals,
} from "@/lib/api/deliveries";
import { addDays, dayFull, DELIVERY_LABEL, DELIVERY_STYLE, isClosedDay, nextOpenDay } from "@/lib/delivery";
import type { DeliveryStatus } from "@/lib/types";
import { useToast } from "@/components/toast-provider";
import { Sheet } from "@/components/ui/overlay";
import { ClosedDayWarning } from "@/components/delivery/ship-date-field";

export interface DeliveryTarget {
  id: number;
  title: string;
  deliveryStatus: DeliveryStatus;
  shipDate: string;
}

// Everything an admin can do to one bill's delivery: mark it shipped, move
// its date, record a failure, or undo "shipped". Mount it with key={bill id}
// so each bill starts with an empty form.
export default function DeliverySheet({
  target,
  onClose,
  onChanged,
}: {
  target: DeliveryTarget;
  onClose: () => void;
  // After any successful change (undo included), to reload the page's data.
  onChanged: () => void;
}) {
  const { showToast } = useToast();
  const [closedDays, setClosedDays] = useState<ShipProposals | null>(null);
  const [picked, setPicked] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    getShipProposals()
      .then((p) => !cancelled && setClosedDays(p))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Proposes the next open day after today.
  const newDate = picked || (closedDays ? nextOpenDay(addDays(closedDays.today, 1), closedDays) : "");
  const { deliveryStatus: status } = target;

  async function run(action: () => Promise<unknown>, done: () => void) {
    setBusy(true);
    setError("");
    try {
      await action();
      onClose();
      onChanged();
      done();
    } catch (err) {
      setError(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ");
      setBusy(false);
    }
  }

  function ship() {
    void run(
      () => shipDelivery(target.id),
      () =>
        showToast("เปลี่ยนเป็นจัดส่งแล้ว", "success", {
          label: "เลิกทำ",
          onClick: async () => {
            try {
              await reopenDeliveries([target.id]);
              onChanged();
            } catch {
              showToast("เลิกทำไม่สำเร็จ", "error");
            }
          },
        }),
    );
  }

  function reopen() {
    void run(
      () => reopenDeliveries([target.id]),
      () => showToast("เปลี่ยนกลับเป็นรอจัดส่งแล้ว"),
    );
  }

  function reschedule() {
    if (!newDate || !note.trim()) {
      setError("ใส่วันส่งใหม่และเหตุผลก่อน");
      return;
    }
    void run(
      () => rescheduleDelivery(target.id, newDate, note.trim()),
      () => showToast(`เลื่อนไปส่ง${dayFull(newDate)}`),
    );
  }

  function fail() {
    if (!note.trim()) {
      setError("ใส่เหตุผลก่อน");
      return;
    }
    void run(
      () => failDelivery(target.id, note.trim()),
      () => showToast("บันทึกว่าส่งไม่สำเร็จแล้ว"),
    );
  }

  return (
    <Sheet open onClose={onClose} label={`จัดการการส่ง ${target.title}`}>
      <div className="is-receipt flex flex-col gap-3">
        <div>
          <h2 className="mk-h2 wrap-anywhere">{target.title}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className={`mk-badge ${DELIVERY_STYLE[status]}`}>{DELIVERY_LABEL[status]}</span>
            <span className="mk-caption">รอบ{dayFull(target.shipDate)}</span>
          </div>
        </div>

        {status === "waiting" && (
          <button type="button" disabled={busy} onClick={ship} className="mk-btn mk-btn--type mk-btn--lg mk-btn--block">
            <Truck />
            จัดส่งแล้ว
          </button>
        )}

        {status === "shipped" ? (
          <button type="button" disabled={busy} onClick={reopen} className="mk-btn mk-btn--outline mk-btn--lg mk-btn--block">
            เปลี่ยนกลับเป็นรอจัดส่ง
          </button>
        ) : (
          <div className="flex flex-col gap-3 border-t border-line pt-3">
            <div>
              <label htmlFor="new-ship-date" className="mk-label">
                วันส่งใหม่
              </label>
              <input
                id="new-ship-date"
                type="date"
                min={closedDays?.today}
                value={newDate}
                onChange={(e) => setPicked(e.target.value)}
                className="mk-input"
              />
            </div>
            {newDate && closedDays && isClosedDay(newDate, closedDays) && <ClosedDayWarning />}
            <div>
              <label htmlFor="delivery-note" className="mk-label">
                เหตุผล <span className="mk-caption">(ตัวแทนเห็นข้อความนี้)</span>
              </label>
              <input
                id="delivery-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                placeholder="เช่น ลูกค้าขอเลื่อน"
                className="mk-input"
              />
            </div>
            <button type="button" disabled={busy} onClick={reschedule} className="mk-btn mk-btn--outline mk-btn--lg mk-btn--block">
              เลื่อนวันส่ง
            </button>
            {status === "waiting" && (
              <button type="button" disabled={busy} onClick={fail} className="mk-btn mk-btn--danger-ghost mk-btn--block">
                ส่งไม่สำเร็จ
              </button>
            )}
          </div>
        )}

        {error && (
          <div role="alert" className="mk-alert mk-alert--error">
            <CircleAlert />
            {error}
          </div>
        )}
        <button type="button" onClick={onClose} className="mk-btn mk-btn--ghost mk-btn--block">
          ปิด
        </button>
      </div>
    </Sheet>
  );
}
