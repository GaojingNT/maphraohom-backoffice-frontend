"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Minus, PackagePlus, Plus, Trash2, Warehouse } from "lucide-react";
import {
  createStockMovement,
  deleteStockMovement,
  formatKg,
  type StockBalance,
  type StockMovement,
} from "@/lib/api/stock";
import { toNumber } from "@/lib/money";
import { currentPeriod, periodLabel, shiftPeriod } from "@/lib/period";
import { useToast } from "@/components/toast-provider";
import { ConfirmDelete, Sheet } from "@/components/ui/overlay";

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function signedKg(value: string) {
  const n = toNumber(value);
  return `${n > 0 ? "+" : n < 0 ? "−" : ""}${formatKg(Math.abs(n))}`;
}

const KIND_LABEL: Record<StockMovement["kind"], string> = {
  in: "รับเข้า",
  adjust: "ปรับยอด",
  sale: "ขายออก",
};

// The warehouse: balance per coconut-meat product (negative = sold before
// the goods were recorded), adding goods received / adjustments, and the
// month's history — including sales from bills whose channel is คลัง.
export default function StockView({
  period,
  balances,
  movements,
  tabs,
}: {
  period: string;
  balances: StockBalance[];
  movements: StockMovement[];
  tabs: React.ReactNode;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [sheet, setSheet] = useState<null | "in" | "adjust">(null);
  const [productId, setProductId] = useState<number | null>(balances[0]?.productId ?? null);
  const [qty, setQty] = useState("");
  const [direction, setDirection] = useState<1 | -1>(-1);
  const [movedOn, setMovedOn] = useState(today());
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<StockMovement | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);

  const isCurrent = period === currentPeriod();
  const goTo = (p: string) => router.push(`/stock?period=${p}`);
  const totalKg = balances.reduce((a, b) => a + toNumber(b.balanceKg), 0);

  function openSheet(kind: "in" | "adjust", id?: number) {
    setSheet(kind);
    if (id) setProductId(id);
    setQty("");
    setNote("");
    setMovedOn(today());
    setDirection(-1);
  }

  async function save() {
    const n = Number(qty);
    if (!productId) return showToast("เลือกสินค้า", "error");
    if (!(n > 0)) return showToast("กรอกจำนวนกิโลกรัมมากกว่า 0", "error");
    setSaving(true);
    try {
      await createStockMovement({
        productId,
        kind: sheet!,
        quantityKg: sheet === "adjust" && direction < 0 ? `-${qty}` : qty,
        movedOn,
        note: note.trim(),
      });
      showToast(sheet === "in" ? "บันทึกรับของเข้าแล้ว" : "บันทึกปรับยอดแล้ว");
      setSheet(null);
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ", "error");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleting?.id) return;
    setBusyDelete(true);
    try {
      await deleteStockMovement(deleting.id);
      showToast("ลบรายการแล้ว");
      setDeleting(null);
      router.refresh();
    } catch {
      showToast("ลบไม่สำเร็จ", "error");
    } finally {
      setBusyDelete(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col pb-24">
      <div className="mk-header">
        <div>
          <div className="mk-eyebrow">เนื้อมะพร้าว · กิโลกรัม</div>
          <h1 className="mk-h1">คลัง</h1>
        </div>
      </div>
      {tabs}

      <div className="flex flex-col gap-3 px-4">
        <div className="mk-grid2">
          <button type="button" className="mk-btn mk-btn--primary mk-btn--lg" onClick={() => openSheet("in")}>
            <PackagePlus />
            รับของเข้า
          </button>
          <button type="button" className="mk-btn mk-btn--outline mk-btn--lg" onClick={() => openSheet("adjust")}>
            ปรับยอด
          </button>
        </div>

        <div className="mk-card mk-card__pad">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="mk-title">
              คงเหลือ <span className="mk-caption font-normal">· เรียงตามรับเข้า+ขายออกมากสุด</span>
            </h2>
            <span className={`num font-bold ${totalKg < 0 ? "text-error" : ""}`}>รวม {formatKg(totalKg)}</span>
          </div>
          {balances.length === 0 ? (
            <div className="mk-empty">
              <div className="mk-empty__ic">
                <Warehouse />
              </div>
              <h3>ยังไม่มีสินค้าเนื้อมะพร้าว</h3>
            </div>
          ) : (
            <ul className="divide-y divide-(--line)">
              {balances.map((b) => {
                const bal = toNumber(b.balanceKg);
                return (
                  <li key={b.productId} className="flex items-center justify-between gap-2 py-2">
                    <span className="min-w-0">
                      <b className="block truncate text-[15px]">{b.productName}</b>
                      <small className="mk-caption num">
                        รับ {formatKg(b.inKg)} · ขาย {formatKg(b.outKg)}
                        {toNumber(b.adjustKg) !== 0 && ` · ปรับ ${signedKg(b.adjustKg)}`}
                      </small>
                    </span>
                    <span className="flex flex-none items-center gap-2">
                      <span className={`num text-[16px] font-bold ${bal < 0 ? "text-error" : ""}`}>{formatKg(bal)}</span>
                      <button
                        type="button"
                        className="mk-iconbtn"
                        aria-label={`รับ ${b.productName} เข้า`}
                        onClick={() => openSheet("in", b.productId)}
                      >
                        <Plus />
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {balances.some((b) => toNumber(b.balanceKg) < 0) && (
            <p className="mk-help mt-1">ยอดติดลบ = ขายออกจากคลังมากกว่าที่บันทึกรับเข้า — บันทึกรับของเข้าหรือปรับยอดให้ตรง</p>
          )}
        </div>

        <div className="mk-card mk-card__pad flex items-center justify-between gap-2">
          <button type="button" className="mk-iconbtn" aria-label="เดือนก่อน" onClick={() => goTo(shiftPeriod(period, -1))}>
            <ChevronLeft />
          </button>
          <b className="text-[16px]">ความเคลื่อนไหว · {periodLabel(period)}</b>
          <button type="button" className="mk-iconbtn" aria-label="เดือนถัดไป" disabled={isCurrent} onClick={() => goTo(shiftPeriod(period, 1))}>
            <ChevronRight />
          </button>
        </div>

        {movements.length === 0 ? (
          <p className="mk-caption px-1">ไม่มีความเคลื่อนไหวในเดือนนี้</p>
        ) : (
          <div className="mk-card mk-card__pad">
            <ul className="divide-y divide-(--line)">
              {movements.map((m, i) => (
                <li key={`${m.kind}-${m.id ?? m.billId}-${m.productId}-${i}`} className="flex items-center justify-between gap-2 py-2">
                  <span className="min-w-0">
                    <b className="block truncate text-[14px]">
                      {KIND_LABEL[m.kind]} · {m.productName}
                    </b>
                    <small className="mk-caption block truncate">
                      {m.date}
                      {m.kind === "sale" && m.billId != null && (
                        <>
                          {" · "}
                          <Link href={`/bills/${m.billId}`} className="underline">
                            บิลเลขที่ {m.receiptNo}
                          </Link>
                          {m.customerName && ` · ${m.customerName}`}
                        </>
                      )}
                      {m.note && ` · ${m.note}`}
                      {m.createdBy && ` · ${m.createdBy}`}
                    </small>
                  </span>
                  <span className="flex flex-none items-center gap-1">
                    <span className={`num font-bold ${toNumber(m.quantityKg) < 0 ? "text-error" : "text-receipt-600"}`}>
                      {signedKg(m.quantityKg)}
                    </span>
                    {m.id != null && (
                      <button type="button" className="mk-iconbtn" aria-label="ลบรายการนี้" onClick={() => setDeleting(m)}>
                        <Trash2 />
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <Sheet open={sheet != null} onClose={() => setSheet(null)} label={sheet === "in" ? "รับของเข้า" : "ปรับยอด"}>
        <div className="mk-eyebrow">คลัง</div>
        <h2 className="mk-h2 mb-3">{sheet === "in" ? "รับของเข้า" : "ปรับยอดคลัง"}</h2>
        <div className="mk-field">
          <label htmlFor="stock-product" className="mk-label">
            สินค้า
          </label>
          <select
            id="stock-product"
            value={productId ?? ""}
            onChange={(e) => setProductId(Number(e.target.value) || null)}
            className="mk-input"
          >
            {balances.map((b) => (
              <option key={b.productId} value={b.productId}>
                {b.productName}
              </option>
            ))}
          </select>
        </div>
        {sheet === "adjust" && (
          <div className="mk-field">
            <span className="mk-label">ปรับ</span>
            <div className="mk-seg" role="group" aria-label="ทิศทาง">
              <button type="button" aria-pressed={direction < 0} onClick={() => setDirection(-1)}>
                <Minus /> ลดยอด
              </button>
              <button type="button" aria-pressed={direction > 0} onClick={() => setDirection(1)}>
                <Plus /> เพิ่มยอด
              </button>
            </div>
          </div>
        )}
        <div className="mk-grid2">
          <div className="mk-field">
            <label htmlFor="stock-qty" className="mk-label">
              จำนวน (กก.)
            </label>
            <input
              id="stock-qty"
              inputMode="decimal"
              value={qty}
              onChange={(e) => setQty(e.target.value.replace(/[^\d.]/g, ""))}
              placeholder="0"
              className="mk-input num"
            />
          </div>
          <div className="mk-field">
            <label htmlFor="stock-date" className="mk-label">
              วันที่
            </label>
            <input id="stock-date" type="date" value={movedOn} onChange={(e) => setMovedOn(e.target.value)} className="mk-input num" />
          </div>
        </div>
        <div className="mk-field">
          <label htmlFor="stock-note" className="mk-label">
            หมายเหตุ <span className="opt">(ไม่บังคับ)</span>
          </label>
          <input
            id="stock-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={255}
            placeholder={sheet === "in" ? "เช่น รับจากเจ๊" : "เช่น ของเสีย / นับสต็อก"}
            className="mk-input"
          />
        </div>
        <div className="mk-grid2 mt-2">
          <button type="button" className="mk-btn mk-btn--outline mk-btn--lg" onClick={() => setSheet(null)}>
            ยกเลิก
          </button>
          <button type="button" className="mk-btn mk-btn--primary mk-btn--lg" disabled={saving} onClick={save}>
            {saving ? <span className="mk-spin" /> : null}
            บันทึก
          </button>
        </div>
      </Sheet>

      <ConfirmDelete
        open={deleting != null}
        title="ลบรายการนี้?"
        body={deleting ? `${KIND_LABEL[deleting.kind]} ${deleting.productName} ${signedKg(deleting.quantityKg)} (${deleting.date}) — ยอดคงเหลือจะคำนวณใหม่` : ""}
        confirmLabel="ลบรายการ"
        busy={busyDelete}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
