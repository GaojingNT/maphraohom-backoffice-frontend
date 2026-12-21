"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckSquare, ChevronRight, Copy, Printer } from "lucide-react";
import { getBill } from "@/lib/api/bills";
import { deliveryBlock } from "@/lib/delivery";
import { approvalOf, type BillListItem } from "@/lib/types";
import { useToast } from "@/components/toast-provider";
import { Sheet } from "@/components/ui/overlay";

// The quick actions of one bill, opened by a long press (or right click) on
// its row: copy its delivery text, print its receipt, open it, or start
// selecting several bills.
export default function BillActionsSheet({
  bill,
  onClose,
  onSelectMany,
}: {
  bill: BillListItem;
  onClose: () => void;
  onSelectMany: () => void;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const canCopy = bill.type === "receipt" && !bill.deletedAt;
  const canPrint = approvalOf(bill) === "approved";
  // The list row has no items: fetch the bill as the sheet opens, so the
  // copy tap can write the clipboard at once (phones refuse a write that
  // waits on the network after the tap).
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [manual, setManual] = useState(false);
  const textRef = useRef<HTMLPreElement>(null);

  useEffect(() => {
    if (!canCopy) return;
    let live = true;
    getBill(bill.id)
      .then((b) => live && setText(deliveryBlock(b)))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [bill.id, canCopy]);

  async function copy() {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      onClose();
      showToast("คัดลอกข้อความส่งของแล้ว");
    } catch {
      // Some in-app browsers refuse clipboard access: show the text selected
      // so the phone's own copy menu works.
      setManual(true);
      requestAnimationFrame(() => {
        if (textRef.current) window.getSelection()?.selectAllChildren(textRef.current);
      });
    }
  }

  const title = bill.customerCompanyName ? bill.customerShopBranch || bill.customerCompanyName : bill.customerName;

  return (
    <Sheet open onClose={onClose} label={`บิล ${title}`}>
      <div className="flex flex-col gap-2">
        <div className="mb-1">
          <h2 className="mk-h2 truncate">{title}</h2>
          <div className="mk-caption num">
            {bill.receiptNo ? `เลขที่ #${bill.receiptNo}` : "ยังไม่มีเลขที่"} · บิล #{bill.id}
          </div>
        </div>

        {canCopy && (
          <>
            <button
              type="button"
              className="mk-btn mk-btn--outline mk-btn--lg mk-btn--block justify-start!"
              disabled={!text}
              onClick={copy}
            >
              <Copy />
              {text ? "คัดลอกข้อความส่งของ" : failed ? "โหลดบิลไม่สำเร็จ" : "กำลังเตรียมข้อความ…"}
            </button>
            {manual && text && (
              <>
                <pre
                  ref={textRef}
                  tabIndex={0}
                  aria-label="ข้อความส่งของ"
                  className="m-0 max-h-[40dvh] overflow-auto rounded-[12px] bg-sunken p-3 font-[inherit] text-[14px] leading-6 wrap-anywhere whitespace-pre-wrap select-all"
                >
                  {text}
                </pre>
                <p className="mk-caption" role="status">
                  เลือกข้อความให้แล้ว กดคัดลอกเองได้เลย
                </p>
              </>
            )}
          </>
        )}

        <button
          type="button"
          className="mk-btn mk-btn--outline mk-btn--lg mk-btn--block justify-start!"
          disabled={!canPrint}
          onClick={() => {
            onClose();
            router.push(`/bills/export/receipt?ids=${bill.id}`);
          }}
        >
          <Printer />
          พิมพ์ใบเสร็จ
        </button>
        {!canPrint && <p className="mk-caption -mt-1">บิลที่ยังไม่อนุมัติพิมพ์ใบเสร็จไม่ได้</p>}

        <Link
          href={`/bills/${bill.id}`}
          onClick={onClose}
          className="mk-btn mk-btn--outline mk-btn--lg mk-btn--block justify-start!"
        >
          <ChevronRight />
          เปิดบิล
        </Link>

        <button
          type="button"
          className="mk-btn mk-btn--outline mk-btn--lg mk-btn--block justify-start!"
          onClick={() => {
            onSelectMany();
            onClose();
          }}
        >
          <CheckSquare />
          เลือกหลายบิล
        </button>

        <button type="button" onClick={onClose} className="mk-btn mk-btn--ghost mk-btn--block">
          ปิด
        </button>
      </div>
    </Sheet>
  );
}
