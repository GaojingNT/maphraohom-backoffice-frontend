"use client";

import { useEffect, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { getShipProposals, type ShipProposals } from "@/lib/api/deliveries";
import { dayFull, isClosedDay } from "@/lib/delivery";

// The ship dates of a bill approved right now, kept current while the page
// is open (the answer changes when the cutoff passes). null until loaded or
// when it can't be read — the backend then decides on its own.
export function useShipProposals(enabled: boolean): ShipProposals | null {
  const [proposals, setProposals] = useState<ShipProposals | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const load = () => {
      if (document.visibilityState === "hidden") return;
      getShipProposals()
        .then((p) => !cancelled && setProposals(p))
        .catch(() => {});
    };
    load();
    const timer = setInterval(load, 60_000);
    document.addEventListener("visibilitychange", load);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [enabled]);
  return proposals;
}

// The day a stock bill ships: what the admin picked (unless that day has
// passed), else the proposed one.
export function stockShipDate(proposals: ShipProposals | null, picked: string): string | undefined {
  if (picked && (!proposals || picked >= proposals.today)) return picked;
  return proposals?.stock.shipDate;
}

// Under the channel picker: the date the system sets for a supplier, or the
// date picker for the warehouse.
export default function ShipDateField({
  channel,
  proposals,
  picked,
  onPick,
}: {
  channel: "stock" | "supplier";
  proposals: ShipProposals | null;
  picked: string;
  onPick: (day: string) => void;
}) {
  if (!proposals) return null;
  const isStock = channel === "stock";
  const p = proposals[channel];
  const day = isStock ? (stockShipDate(proposals, picked) ?? p.shipDate) : p.shipDate;
  const why = isStock
    ? "ระบบเสนอวันให้ก่อน แล้วแก้ได้"
    : p.reason === "closed_day"
      ? "อนุมัติในวันหยุดส่ง จึงเลื่อนไปวันส่งถัดไป"
      : p.reason === "after_cutoff"
        ? `อนุมัติหลัง ${p.cutoff} น. จึงเลื่อนไปวันส่งถัดไป`
        : `อนุมัติทันรอบ ${p.cutoff} น.`;

  return (
    <div className="mt-3 flex flex-col gap-2">
      {isStock && (
        <div>
          <label htmlFor="ship-date" className="mk-label">
            วันส่ง <span className="mk-caption">(เลือกเองได้)</span>
          </label>
          <input
            id="ship-date"
            type="date"
            min={proposals.today}
            value={day}
            onChange={(e) => onPick(e.target.value)}
            className="mk-input"
          />
        </div>
      )}
      {isStock && isClosedDay(day, proposals) && <ClosedDayWarning />}
      <div className="rounded-[12px] bg-receipt-100 px-3.5 py-2.5 text-[13px] leading-5 text-receipt-600" aria-live="polite">
        {isStock ? "วันส่งที่เลือก" : "ระบบกำหนดวันส่ง"}
        <b className="block text-[17px] leading-6">{dayFull(day)}</b>
        {why}
      </div>
    </div>
  );
}

export function ClosedDayWarning() {
  return (
    <div className="mk-alert mk-alert--warning" role="status">
      <TriangleAlert />
      วันที่เลือกเป็นวันหยุดส่ง ยังบันทึกได้ถ้าต้องการส่งจริง
    </div>
  );
}
