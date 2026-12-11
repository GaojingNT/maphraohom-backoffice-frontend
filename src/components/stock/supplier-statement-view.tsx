"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarRange, Check, ChevronLeft, ChevronRight, CircleAlert, FileText, Pencil, Truck } from "lucide-react";
import { formatKg, setSupplierShippingRate, supplierName, type SupplierStatement } from "@/lib/api/stock";
import { formatBaht, formatDateShort } from "@/lib/format";
import { toNumber } from "@/lib/money";
import { currentPeriod, periodDays, periodLabel, settleKeyLabel, shiftPeriod } from "@/lib/period";
import { useToast } from "@/components/toast-provider";
import CustomerAvatar from "@/components/customers/customer-avatar";
import TopBar, { PageHeading } from "@/components/ui/top-bar";

// A supplier's statement for a month (arrows) or any date range: how much
// they shipped for us per product, the shipping count at their rate, the
// bills, whether a payment bill settles it — and a shortcut to issue that
// payment bill prefilled.
export default function SupplierStatementView({ statement }: { statement: SupplierStatement }) {
  const router = useRouter();
  const { showToast } = useToast();
  const { supplier, period, shipping } = statement;
  const base = `/stock/suppliers/${supplier.id}`;
  // Month arrows step from the month the range starts in.
  const month = period || statement.from.slice(0, 7);
  const goMonth = (p: string) => router.push(`${base}?period=${p}`);

  const [rangeOpen, setRangeOpen] = useState(!period);
  const [from, setFrom] = useState(statement.from);
  const [to, setTo] = useState(statement.to);
  const rangeValid = !!from && !!to && from <= to;

  const [editingRate, setEditingRate] = useState(false);
  const [rate, setRate] = useState(toNumber(shipping.rate) ? String(toNumber(shipping.rate)) : "");
  const [savingRate, setSavingRate] = useState(false);

  async function saveRate() {
    const value = rate.trim() === "" ? "0" : rate.trim();
    if (!/^\d+(\.\d{1,2})?$/.test(value)) {
      showToast("ใส่ค่าส่งเป็นตัวเลข เช่น 200", "error");
      return;
    }
    setSavingRate(true);
    try {
      await setSupplierShippingRate(supplier.id, value);
      showToast("บันทึกค่าส่งต่อครั้งแล้ว");
      setEditingRate(false);
      router.refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ", "error");
    } finally {
      setSavingRate(false);
    }
  }

  const rangeQuery = period ? `period=${period}` : `from=${statement.from}&to=${statement.to}`;
  const payHref = `/create?type=payment&statement=${supplier.id}&${rangeQuery}`;
  const title = period ? periodLabel(period) : settleKeyLabel(statement.settleKey);

  return (
    <div className="flex flex-1 flex-col pb-24">
      <TopBar backHref="/stock/suppliers" />
      <div className="flex flex-col gap-3 px-4">
        <div className="flex items-center gap-3">
          <CustomerAvatar name={supplierName(supplier)} image={supplier.image} size={48} />
          <div className="min-w-0">
            <PageHeading eyebrow="สรุปยอดฝากส่ง" title={supplierName(supplier)} />
          </div>
        </div>

        <div className="mk-card mk-card__pad flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <button type="button" className="mk-iconbtn" aria-label="เดือนก่อน" onClick={() => goMonth(shiftPeriod(month, -1))}>
              <ChevronLeft />
            </button>
            <b className="text-center text-[16px]">{title}</b>
            <button
              type="button"
              className="mk-iconbtn"
              aria-label="เดือนถัดไป"
              disabled={month >= currentPeriod()}
              onClick={() => goMonth(shiftPeriod(month, 1))}
            >
              <ChevronRight />
            </button>
          </div>
          {rangeOpen ? (
            <form
              className="flex flex-col gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (rangeValid) router.push(`${base}?from=${from}&to=${to}`);
              }}
            >
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="mk-caption">วันเริ่ม</span>
                  <input type="date" className="mk-input" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="mk-caption">วันสิ้นสุด</span>
                  <input type="date" className="mk-input" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
                </label>
              </div>
              <div className="flex gap-2">
                <button type="submit" className="mk-btn mk-btn--primary flex-1" disabled={!rangeValid}>
                  ดูช่วงวันนี้
                </button>
                {period && (
                  <button type="button" className="mk-btn mk-btn--outline" onClick={() => setRangeOpen(false)}>
                    ยกเลิก
                  </button>
                )}
              </div>
              {!period && (
                <button type="button" className="mk-btn mk-btn--ghost mk-btn--sm self-center" onClick={() => goMonth(month)}>
                  กลับไปดูทั้งเดือน {periodLabel(month)}
                </button>
              )}
            </form>
          ) : (
            <button
              type="button"
              className="mk-btn mk-btn--outline mk-btn--sm self-center"
              onClick={() => {
                const d = periodDays(month);
                setFrom(d.from);
                setTo(d.to);
                setRangeOpen(true);
              }}
            >
              <CalendarRange />
              เลือกช่วงวันเอง
            </button>
          )}
        </div>

        <div
          className={`mk-alert ${statement.paid ? "bg-receipt-100! text-receipt-600!" : statement.billCount > 0 ? "bg-warning-100! text-warning-700!" : ""}`}
        >
          {statement.paid ? <Check /> : <CircleAlert />}
          <div>
            {statement.paid ? "จ่ายแล้ว" : statement.billCount > 0 ? "ยังไม่ได้จ่าย" : "ไม่มีบิลฝากส่งในช่วงนี้"}
            {statement.payments.map((p) => (
              <div key={p.id} className="num text-[13px]">
                <Link href={`/bills/${p.id}`} className="underline">
                  บิลจ่ายเงินเลขที่ {p.receiptNo}
                </Link>{" "}
                · {formatDateShort(p.createdAt)} · {formatBaht(p.total)}
              </div>
            ))}
          </div>
        </div>

        {statement.billCount > 0 && (
          <Link href={payHref} className="mk-btn mk-btn--primary mk-btn--block">
            <FileText />
            {statement.paid ? "ออกบิลจ่ายเงินอีกใบ" : "ออกบิลจ่ายเงินจากสรุปนี้"}
          </Link>
        )}

        <div className="mk-card mk-card__pad">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="mk-title flex items-center gap-1.5">
              <Truck size={18} />
              ค่าส่ง
            </h2>
            {!editingRate && (
              <button type="button" className="mk-btn mk-btn--ghost mk-btn--sm" onClick={() => setEditingRate(true)}>
                <Pencil />
                {toNumber(shipping.rate) ? `${formatBaht(shipping.rate)} / ครั้ง` : "ตั้งค่าส่งต่อครั้ง"}
              </button>
            )}
          </div>
          {editingRate && (
            <form
              className="mb-3 flex items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void saveRate();
              }}
            >
              <label className="flex flex-1 flex-col gap-1">
                <span className="mk-caption">ค่าส่งต่อครั้ง (บาท) · ใช้กับผู้รับฝากส่งรายนี้</span>
                <input
                  autoFocus
                  inputMode="decimal"
                  className="mk-input"
                  value={rate}
                  placeholder="0"
                  onChange={(e) => setRate(e.target.value)}
                />
              </label>
              <button type="submit" className="mk-btn mk-btn--primary" disabled={savingRate}>
                บันทึก
              </button>
              <button type="button" className="mk-btn mk-btn--outline" onClick={() => setEditingRate(false)}>
                ยกเลิก
              </button>
            </form>
          )}
          <div className="mk-kpis">
            <div className="mk-kpi">
              <div className="mk-kpi__l">มีค่าส่ง</div>
              <div className="mk-kpi__v">{shipping.withFee} บิล</div>
            </div>
            <div className="mk-kpi">
              <div className="mk-kpi__l">ค่าส่ง 0 บาท</div>
              <div className="mk-kpi__v">{shipping.withoutFee} บิล</div>
            </div>
            <div className="mk-kpi">
              <div className="mk-kpi__l">ค่าส่งที่ต้องจ่าย</div>
              <div className="mk-kpi__v is-out">{formatBaht(shipping.amount)}</div>
            </div>
          </div>
          <p className="mk-help mt-2 num">
            {toNumber(shipping.rate)
              ? `${shipping.withFee} ครั้ง × ${formatBaht(shipping.rate)} = ${formatBaht(shipping.amount)} · นับเฉพาะบิลที่ค่าส่งไม่ใช่ 0 บาท`
              : "ยังไม่ได้ตั้งค่าส่งต่อครั้ง — กดตั้งค่าเพื่อคำนวณ"}
          </p>
        </div>

        <div className="mk-card mk-card__pad">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="mk-title">ยอดแยกตามสินค้า</h2>
            <span className="num font-bold">รวม {formatKg(statement.totalKg)}</span>
          </div>
          {statement.items.length === 0 ? (
            <p className="mk-caption">—</p>
          ) : (
            <ul className="divide-y divide-(--line)">
              {statement.items.map((it) => (
                <li key={`${it.productId}-${it.unit}`} className="flex justify-between gap-2 py-2">
                  <span className="truncate">{it.productName}</span>
                  <span className="num flex-none font-semibold">
                    {toNumber(it.quantity).toLocaleString("en-US", { maximumFractionDigits: 3 })} {it.unit}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mk-card mk-card__pad">
          <h2 className="mk-title mb-2">บิลที่ฝากส่ง ({statement.billCount})</h2>
          {statement.bills.length === 0 ? (
            <p className="mk-caption">—</p>
          ) : (
            <ul className="divide-y divide-(--line)">
              {statement.bills.map((b) => (
                <li key={b.id}>
                  <Link href={`/bills/${b.id}`} className="flex justify-between gap-2 py-2">
                    <span className="min-w-0">
                      <b className="block truncate text-[14px]">{b.customerName}</b>
                      <small className="mk-caption num">
                        เลขที่ {b.receiptNo} · {formatDateShort(b.createdAt)} ·{" "}
                        {toNumber(b.shippingFee) ? `ค่าส่ง ${formatBaht(b.shippingFee)}` : "ค่าส่ง 0"}
                      </small>
                    </span>
                    <span className="num flex-none">{formatBaht(b.total)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
