"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, Truck } from "lucide-react";
import { dayFull, dayShort, DELIVERY_LABEL, DELIVERY_STYLE, deliveryTitle } from "@/lib/delivery";
import { formatDateFull } from "@/lib/format";
import type { Bill, DeliveryEvent } from "@/lib/types";
import DeliverySheet from "@/components/delivery/delivery-sheet";

function eventLabel(e: DeliveryEvent): string {
  const to = e.toDate ? dayShort(e.toDate) : "";
  switch (e.action) {
    case "scheduled":
      return `กำหนดส่ง ${to}`;
    case "shipped":
      return "จัดส่งแล้ว";
    case "reopened":
      return "เปลี่ยนกลับเป็นรอจัดส่ง";
    case "rescheduled":
      return `เลื่อนส่งจาก ${e.fromDate ? dayShort(e.fromDate) : "—"} เป็น ${to}`;
    case "failed":
      return "ส่งไม่สำเร็จ";
  }
}

// The delivery card on a bill's detail page: status, ship date, the latest
// reason and the history. Agents see the same card without the จัดการ button
// — and never the channel. Nothing for a bill that isn't in a round.
export default function BillDeliveryPanel({ bill, canManage }: { bill: Bill; canManage: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const status = bill.deliveryStatus;
  const day = bill.shipDate;
  if (!status || !day) return null;

  const history = bill.deliveryHistory ?? [];
  return (
    <div className="mk-card mk-card__pad">
      <div className="flex items-center justify-between gap-2">
        <h2 className="mk-title">การจัดส่ง</h2>
        <span className={`mk-badge ${DELIVERY_STYLE[status]}`}>{DELIVERY_LABEL[status]}</span>
      </div>
      <div className="mt-2 flex items-center gap-2.5">
        <Truck size={20} className="flex-none text-ink-muted" />
        <div className="text-[15px] leading-6">
          {status === "shipped" ? (
            <>
              ส่งแล้ว รอบ<b>{dayFull(day)}</b>
            </>
          ) : status === "failed" ? (
            canManage ? (
              "กำหนดวันส่งใหม่ให้บิลนี้"
            ) : (
              "รอ admin กำหนดวันส่งใหม่"
            )
          ) : (
            <>
              กำหนดส่ง <b>{dayFull(day)}</b>
            </>
          )}
        </div>
      </div>
      {bill.deliveryNote && status !== "shipped" && (
        <div className={`mk-alert mt-2.5 ${status === "failed" ? "mk-alert--error" : "mk-alert--warning"}`}>
          <CircleAlert />
          <span className="min-w-0 wrap-anywhere">
            {status === "failed" ? "เหตุผล" : "เลื่อนส่ง"}: <b>{bill.deliveryNote}</b>
          </span>
        </div>
      )}
      {canManage && (
        <button type="button" className="mk-btn mk-btn--outline mk-btn--block mt-3" onClick={() => setOpen(true)}>
          จัดการการส่ง
        </button>
      )}
      {history.length > 1 && (
        <ol className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
          {history.map((e, i) => (
            <li key={i} className="text-[13px] leading-5">
              <div>
                <b>{eventLabel(e)}</b>
                {e.actor && <span> · {[e.actor.firstName, e.actor.lastName].filter(Boolean).join(" ")}</span>}
              </div>
              <div className="mk-caption num">{formatDateFull(e.createdAt)}</div>
              {e.note && <div className="mt-0.5 wrap-anywhere">“{e.note}”</div>}
            </li>
          ))}
        </ol>
      )}
      {open && (
        <DeliverySheet
          target={{ id: bill.id, title: deliveryTitle(bill), deliveryStatus: status, shipDate: day }}
          onClose={() => setOpen(false)}
          onChanged={() => router.refresh()}
        />
      )}
    </div>
  );
}
