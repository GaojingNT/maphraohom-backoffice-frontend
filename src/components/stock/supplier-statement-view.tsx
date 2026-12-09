"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronLeft, ChevronRight, CircleAlert } from "lucide-react";
import { formatKg, type SupplierStatement } from "@/lib/api/stock";
import { formatBaht, formatDateShort } from "@/lib/format";
import { toNumber } from "@/lib/money";
import { currentPeriod, periodLabel, shiftPeriod } from "@/lib/period";
import TopBar, { PageHeading } from "@/components/ui/top-bar";

// A supplier's month: how much they shipped for us per product (the money
// is worked out from these quantities), the bills, and whether a payment
// bill linked to the month exists.
export default function SupplierStatementView({ statement }: { statement: SupplierStatement }) {
  const router = useRouter();
  const { supplier, period } = statement;
  const goTo = (p: string) => router.push(`/stock/suppliers/${supplier.id}?period=${p}`);

  return (
    <div className="flex flex-1 flex-col pb-24">
      <TopBar backHref="/stock/suppliers" />
      <div className="flex flex-col gap-3 px-4">
        <PageHeading eyebrow="สรุปยอดฝากส่ง" title={supplier.name} />

        <div className="mk-card mk-card__pad flex items-center justify-between gap-2">
          <button type="button" className="mk-iconbtn" aria-label="เดือนก่อน" onClick={() => goTo(shiftPeriod(period, -1))}>
            <ChevronLeft />
          </button>
          <b className="text-[16px]">{periodLabel(period)}</b>
          <button
            type="button"
            className="mk-iconbtn"
            aria-label="เดือนถัดไป"
            disabled={period === currentPeriod()}
            onClick={() => goTo(shiftPeriod(period, 1))}
          >
            <ChevronRight />
          </button>
        </div>

        <div
          className={`mk-alert ${statement.paid ? "bg-receipt-100! text-receipt-600!" : statement.billCount > 0 ? "bg-warning-100! text-warning-700!" : ""}`}
        >
          {statement.paid ? <Check /> : <CircleAlert />}
          <div>
            {statement.paid ? "จ่ายแล้ว" : statement.billCount > 0 ? "ยังไม่ได้จ่าย" : "ไม่มีบิลฝากส่งในเดือนนี้"}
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
          <p className="mk-help mt-1">นำจำนวนนี้ไปคิดเงินกับผู้รับฝากส่ง แล้วออกบิลจ่ายเงินโดยเลือก &quot;จ่ายค่าฝากส่งของเดือน&quot; นี้</p>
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
                        เลขที่ {b.receiptNo} · {formatDateShort(b.createdAt)}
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
