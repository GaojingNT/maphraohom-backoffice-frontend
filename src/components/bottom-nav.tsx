"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { BarChart3, Plus, ReceiptText, SlidersHorizontal, Warehouse } from "lucide-react";
import BillTypeSheet from "@/components/bills/bill-type-sheet";
import type { BillType } from "@/lib/bill-type";

// Form screens and the bill detail page show their own sticky footer
// (save / print + share) instead of the nav, so the two bars never stack.
function hasOwnFooter(pathname: string) {
  return (
    pathname.startsWith("/create") ||
    /^\/bills\/[^/]+(\/edit)?\/?$/.test(pathname)
  );
}

export default function BottomNav({
  showCreate,
  reportHref,
  showStock = false,
  canPickType,
  pendingCount = 0,
  deliveryCount = 0,
}: {
  showCreate: boolean;
  // The รายงาน menu (shop overview + agent performance tabs); null hides it.
  reportHref: string | null;
  // คลัง (admins).
  showStock?: boolean;
  // Without it (agents) every new bill is a receipt — no type sheet.
  canPickType: boolean;
  // Admins: bills waiting for approval — a badge on บิล that opens them.
  pendingCount?: number;
  // Admins: bills to ship now (today's + overdue) — a badge on คลัง that
  // opens the delivery round.
  deliveryCount?: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [sheetOpen, setSheetOpen] = useState(false);

  function handleSelectType(type: BillType) {
    setSheetOpen(false);
    router.push(`/create?type=${type}`);
  }

  if (hasOwnFooter(pathname)) return null;

  const billsActive = pathname === "/" || pathname.startsWith("/bills");
  const reportActive =
    pathname.startsWith("/report") || pathname.startsWith("/dashboard");
  const stockActive = pathname.startsWith("/stock");
  const columns = 2 + Number(showCreate) + Number(reportHref != null) + Number(showStock);
  const adminActive = pathname.startsWith("/admin");

  return (
    <>
      <nav
        aria-label="เมนูหลัก"
        className="mk mk-nav fixed bottom-0 left-1/2 z-40 w-full max-w-[430px] -translate-x-1/2"
        style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}
      >
        <Link
          href={pendingCount > 0 ? "/?approval=pending" : "/"}
          aria-current={billsActive ? "page" : undefined}
          aria-label={pendingCount > 0 ? `บิล · รออนุมัติ ${pendingCount}` : undefined}
        >
          <span className="mk-nav__pill relative">
            <ReceiptText />
            {pendingCount > 0 && (
              <span className="num absolute -top-1 right-2 min-w-[18px] rounded-full bg-error px-1 text-center text-[11px] leading-[18px] font-bold text-white">
                {pendingCount > 99 ? "99+" : pendingCount}
              </span>
            )}
          </span>
          บิล
        </Link>
        {showCreate &&
          (canPickType ? (
            <button
              type="button"
              className="mk-nav__create"
              onClick={() => setSheetOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={sheetOpen}
            >
              <span className="mk-nav__pill">
                <Plus strokeWidth={2.4} />
              </span>
              สร้างบิล
            </button>
          ) : (
            <Link href="/create?type=receipt" className="mk-nav__create">
              <span className="mk-nav__pill">
                <Plus strokeWidth={2.4} />
              </span>
              สร้างบิล
            </Link>
          ))}
        {showStock && (
          <Link
            href={deliveryCount > 0 ? "/stock/delivery" : "/stock"}
            aria-current={stockActive ? "page" : undefined}
            aria-label={deliveryCount > 0 ? `คลัง · ต้องส่ง ${deliveryCount}` : undefined}
          >
            <span className="mk-nav__pill relative">
              <Warehouse />
              {deliveryCount > 0 && (
                <span className="num absolute -top-1 right-2 min-w-[18px] rounded-full bg-error px-1 text-center text-[11px] leading-[18px] font-bold text-white">
                  {deliveryCount > 99 ? "99+" : deliveryCount}
                </span>
              )}
            </span>
            คลัง
          </Link>
        )}
        {reportHref && (
          <Link href={reportHref} aria-current={reportActive ? "page" : undefined}>
            <span className="mk-nav__pill">
              <BarChart3 />
            </span>
            รายงาน
          </Link>
        )}
        <Link href="/admin" aria-current={adminActive ? "page" : undefined}>
          <span className="mk-nav__pill">
            <SlidersHorizontal />
          </span>
          จัดการ
        </Link>
      </nav>

      <BillTypeSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onSelect={handleSelectType}
      />
    </>
  );
}
