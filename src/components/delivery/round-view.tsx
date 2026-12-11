"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, Check, Copy, TriangleAlert, Truck } from "lucide-react";
import { reopenDeliveries, shipToday, type Delivery, type DeliveryRound } from "@/lib/api/deliveries";
import {
  dayFull,
  dayShort,
  DELIVERY_LABEL,
  DELIVERY_STYLE,
  deliveryTitle,
  prepareTotals,
  weekdayOf,
  WEEKDAYS_SHORT,
} from "@/lib/delivery";
import { formatQuantity } from "@/lib/format";
import { useToast } from "@/components/toast-provider";
import { Sheet } from "@/components/ui/overlay";
import CopyListSheet from "@/components/delivery/copy-list-sheet";
import DeliverySheet from "@/components/delivery/delivery-sheet";

// รอบส่ง: the bills to ship on one day — what to prepare, the copyable
// packing list, and marking them shipped. Data comes from the server page;
// every change reloads it.
export default function RoundView({ round, tabs }: { round: DeliveryRound; tabs: React.ReactNode }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [pending, startTransition] = useTransition();
  const [channel, setChannel] = useState("all");
  const [sheet, setSheet] = useState<"copy" | "ship-all" | "overdue" | null>(null);
  const [managing, setManaging] = useState<Delivery | null>(null);
  const [busy, setBusy] = useState(false);

  // A supplier can leave the channel list between two loads.
  const active = round.channels.some((c) => c.key === channel) ? channel : "all";
  const labelOf = (key: string) => round.channels.find((c) => c.key === key)?.label ?? "";
  const shown = round.items.filter((d) => active === "all" || d.channel === active);
  const waiting = shown.filter((d) => d.deliveryStatus === "waiting");
  const totals = prepareTotals(shown);
  const isToday = round.date === round.today;
  const inStrip = round.days.some((d) => d.date === round.date);

  const reload = () => startTransition(() => router.refresh());
  const goTo = (day: string) =>
    startTransition(() =>
      router.push(day === round.today ? "/stock/delivery" : `/stock/delivery?date=${day}`, { scroll: false }),
    );

  async function shipAll() {
    setBusy(true);
    try {
      const ids = await shipToday(waiting.map((d) => d.id));
      setSheet(null);
      reload();
      if (ids.length === 0) {
        showToast("ไม่มีรายการที่เปลี่ยนได้ โหลดข้อมูลใหม่แล้ว", "info");
        return;
      }
      showToast(`เปลี่ยนเป็นจัดส่งแล้ว ${ids.length} รายการ`, "success", {
        label: "เลิกทำ",
        onClick: async () => {
          try {
            await reopenDeliveries(ids);
            reload();
          } catch {
            showToast("เลิกทำไม่สำเร็จ", "error");
          }
        },
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ", "error");
    } finally {
      setBusy(false);
    }
  }

  const card = (d: Delivery) => (
    <li key={d.id} className={`mk-card flex flex-col gap-1.5 px-3.5 py-3 ${d.deliveryStatus === "shipped" ? "bg-sunken!" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <b className="min-w-0 wrap-anywhere">{deliveryTitle(d)}</b>
        <span className={`mk-badge flex-none ${DELIVERY_STYLE[d.deliveryStatus]}`}>{DELIVERY_LABEL[d.deliveryStatus]}</span>
      </div>
      <div className="text-[14px] leading-6">
        {d.items.map((it, i) => (
          <div key={i} className="flex justify-between gap-3">
            <span className="min-w-0 wrap-anywhere">{it.productName}</span>
            <b className="num flex-none">{formatQuantity(it.quantity, it.unit)}</b>
          </div>
        ))}
      </div>
      {d.customerNote && <div className="mk-caption wrap-anywhere">หมายเหตุ: {d.customerNote}</div>}
      {d.deliveryNote && (
        <div className="mk-caption wrap-anywhere">
          {d.deliveryStatus === "failed" ? "ส่งไม่สำเร็จ" : "เลื่อนส่ง"}: {d.deliveryNote}
        </div>
      )}
      <div className="flex items-center justify-between gap-2">
        <span className="mk-caption flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="mk-badge mk-badge--noslip max-w-full">
            <span className="truncate">{labelOf(d.channel)}</span>
          </span>
          <Link href={`/bills/${d.id}`} className="num font-semibold underline underline-offset-2">
            บิล #{d.receiptNo}
          </Link>
          {d.createdBy && <span>โดย {d.createdBy}</span>}
          {d.shipDate < round.today && d.deliveryStatus !== "shipped" && (
            <span className="text-error">กำหนด {dayShort(d.shipDate)}</span>
          )}
        </span>
        <button
          type="button"
          className="mk-btn mk-btn--outline flex-none"
          aria-label={`จัดการ ${deliveryTitle(d)}`}
          onClick={() => {
            setSheet(null);
            setManaging(d);
          }}
        >
          จัดการ
        </button>
      </div>
    </li>
  );

  return (
    <div className="is-receipt flex flex-1 flex-col pb-24" aria-busy={pending}>
      <div className="mk-header">
        <div>
          <div className="mk-eyebrow">รายการส่งแต่ละวัน</div>
          <h1 className="mk-h1">รอบส่ง</h1>
        </div>
      </div>
      {tabs}

      <div className="flex flex-col gap-3 px-4">
        {round.overdue.length > 0 && (
          <div className="mk-alert mk-alert--warning items-center">
            <TriangleAlert />
            <span className="flex-1">ค้างจากวันก่อน {round.overdue.length} รายการ</span>
            <button
              type="button"
              className="min-h-9 flex-none font-semibold underline underline-offset-2"
              onClick={() => setSheet("overdue")}
            >
              ดูและจัดการ
            </button>
          </div>
        )}

        <div className="grid grid-cols-4 gap-1.5">
          {round.days.map((d) => (
            <button
              key={d.date}
              type="button"
              aria-pressed={d.date === round.date}
              aria-label={`${dayFull(d.date)} ${d.closed && !d.count ? "หยุดส่ง" : `${d.count} รายการ`}`}
              onClick={() => goTo(d.date)}
              className="mk-chip items-center! px-1! text-center!"
            >
              <b>{d.date === round.today ? "วันนี้" : `${WEEKDAYS_SHORT[weekdayOf(d.date)]} ${Number(d.date.slice(8))}`}</b>
              <small>{d.closed && !d.count ? "หยุดส่ง" : `${d.count} รายการ`}</small>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <CalendarDays size={18} className="flex-none text-ink-muted" />
          <label htmlFor="round-day" className="flex-1 text-[14px]">
            {inStrip ? "ดูวันอื่น" : <b>{dayFull(round.date)}</b>}
          </label>
          <input
            id="round-day"
            key={round.date}
            type="date"
            defaultValue={round.date}
            onChange={(e) => {
              if (/^20\d\d-\d\d-\d\d$/.test(e.target.value)) goTo(e.target.value);
            }}
            className="mk-input w-[160px]! flex-none"
          />
        </div>

        <div className="mk-storechips flex-wrap!" role="group" aria-label="ช่องทางการส่ง">
          {[{ key: "all", label: "ทั้งหมด" }, ...round.channels].map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={active === c.key}
              onClick={() => setChannel(c.key)}
              className="mk-chip mk-chip--sm min-h-11! max-w-full"
            >
              <span className="truncate">{c.label}</span>
            </button>
          ))}
        </div>

        {waiting.length > 0 && (
          <section className="mk-card mk-card__pad">
            <h2 className="mk-title mb-1">ต้องเตรียม (รอจัดส่ง {waiting.length} รายการ)</h2>
            {totals.map((t, i) => (
              <div key={i} className="flex justify-between gap-3 py-0.5 text-[15px]">
                <span className="min-w-0 wrap-anywhere">{t.name}</span>
                <b className="num flex-none">{t.quantity}</b>
              </div>
            ))}
          </section>
        )}

        <button
          type="button"
          disabled={shown.length === 0}
          onClick={() => setSheet("copy")}
          className="mk-btn mk-btn--primary mk-btn--lg mk-btn--block"
        >
          <Copy />
          คัดลอกรายการส่ง
        </button>
        {round.date >= round.today && (
          <button
            type="button"
            disabled={!isToday || waiting.length === 0}
            onClick={() => setSheet("ship-all")}
            className="mk-btn mk-btn--type mk-btn--lg mk-btn--block"
          >
            <Check />
            {isToday ? `จัดส่งแล้วทั้งหมด (${waiting.length})` : "กดจัดส่งแล้วได้เมื่อถึงวันส่ง"}
          </button>
        )}

        {shown.length > 0 ? (
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0">{shown.map(card)}</ul>
        ) : (
          <div className="mk-card">
            <div className="mk-empty">
              <div className="mk-empty__ic">
                <Truck />
              </div>
              <h3>ไม่มีรายการส่ง</h3>
              <p>
                {dayFull(round.date)}
                {round.closed ? " เป็นวันหยุดส่ง" : ""}
              </p>
            </div>
          </div>
        )}
      </div>

      {sheet === "copy" && (
        <CopyListSheet
          round={round}
          initialChannel={active !== "all" ? active : (shown.find((d) => d.deliveryStatus === "waiting") ?? shown[0])?.channel ?? "stock"}
          onClose={() => setSheet(null)}
        />
      )}

      <Sheet open={sheet === "ship-all"} onClose={() => setSheet(null)} label="ยืนยันจัดส่งแล้วทั้งหมด">
        <div className="is-receipt flex flex-col gap-3">
          <h2 className="mk-h2">เปลี่ยนเป็นจัดส่งแล้ว {waiting.length} รายการ?</h2>
          <p className="text-[14px]">
            เฉพาะบิลที่รอจัดส่งและต้องส่งวันนี้ ช่องทาง: {active === "all" ? "ทั้งหมด" : labelOf(active)}
          </p>
          <div className="max-h-[40dvh] overflow-auto rounded-[12px] border border-line px-3.5 py-2">
            {waiting.map((d) => (
              <div key={d.id} className="flex justify-between gap-3 py-1 text-[14px]">
                <span className="min-w-0 wrap-anywhere">{deliveryTitle(d)}</span>
                <span className="mk-caption max-w-[45%] flex-none truncate">{labelOf(d.channel)}</span>
              </div>
            ))}
          </div>
          <button
            type="button"
            disabled={busy || waiting.length === 0}
            onClick={shipAll}
            className="mk-btn mk-btn--type mk-btn--lg mk-btn--block"
          >
            {busy ? "กำลังบันทึก…" : "ยืนยัน จัดส่งแล้ว"}
          </button>
          <button type="button" onClick={() => setSheet(null)} className="mk-btn mk-btn--ghost mk-btn--block">
            ปิด
          </button>
        </div>
      </Sheet>

      <Sheet open={sheet === "overdue"} onClose={() => setSheet(null)} label="ค้างจากวันก่อน">
        <div className="is-receipt flex flex-col gap-3">
          <h2 className="mk-h2">ค้างจากวันก่อน</h2>
          <ul className="m-0 flex max-h-[60dvh] list-none flex-col gap-2.5 overflow-auto p-0">{round.overdue.map(card)}</ul>
          <button type="button" onClick={() => setSheet(null)} className="mk-btn mk-btn--ghost mk-btn--block">
            ปิด
          </button>
        </div>
      </Sheet>

      {managing && (
        <DeliverySheet
          key={managing.id}
          target={{ ...managing, title: deliveryTitle(managing) }}
          onClose={() => setManaging(null)}
          onChanged={reload}
        />
      )}
    </div>
  );
}
