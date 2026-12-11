"use client";

import { useRef, useState } from "react";
import { Copy } from "lucide-react";
import type { DeliveryRound } from "@/lib/api/deliveries";
import { dayShort, deliveryListText } from "@/lib/delivery";
import { useToast } from "@/components/toast-provider";
import { Sheet } from "@/components/ui/overlay";

// The day's packing list of one channel as text to paste into a chat.
export default function CopyListSheet({
  round,
  initialChannel,
  onClose,
}: {
  round: DeliveryRound;
  initialChannel: string;
  onClose: () => void;
}) {
  const { showToast } = useToast();
  const [channel, setChannel] = useState(initialChannel);
  const [includeShipped, setIncludeShipped] = useState(false);
  const [manual, setManual] = useState(false);
  const textRef = useRef<HTMLPreElement>(null);

  const listOf = (key: string) =>
    round.items.filter(
      (d) =>
        d.channel === key && (d.deliveryStatus === "waiting" || (includeShipped && d.deliveryStatus === "shipped")),
    );
  const list = listOf(channel);
  const label = round.channels.find((c) => c.key === channel)?.label ?? "";
  const text = deliveryListText(list, round.date, round.today, label);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      onClose();
      showToast(`คัดลอกแล้ว ${list.length} รายการ`);
    } catch {
      // Some in-app browsers refuse clipboard access: select the text so
      // the phone's own copy menu works.
      if (textRef.current) window.getSelection()?.selectAllChildren(textRef.current);
      setManual(true);
    }
  }

  return (
    <Sheet open onClose={onClose} label="คัดลอกรายการส่ง">
      <div className="is-receipt flex flex-col gap-3">
        <h2 className="mk-h2">คัดลอกรายการส่ง {dayShort(round.date)}</h2>
        <div>
          <span className="mk-label" id="copy-channel">
            เลือกช่องทางการส่ง
          </span>
          <div className="mk-storechips flex-wrap!" role="group" aria-labelledby="copy-channel">
            {round.channels.map((c) => (
              <button
                key={c.key}
                type="button"
                aria-pressed={channel === c.key}
                onClick={() => {
                  setChannel(c.key);
                  setManual(false);
                }}
                className="mk-chip mk-chip--sm min-h-11! max-w-full"
              >
                <span className="truncate">{c.label}</span>
                <span className="num">({listOf(c.key).length})</span>
              </button>
            ))}
          </div>
        </div>
        <label className="flex min-h-11 items-center gap-2.5 text-[14px]">
          <input
            type="checkbox"
            checked={includeShipped}
            onChange={(e) => setIncludeShipped(e.target.checked)}
            className="h-5 w-5 accent-[var(--receipt-600)]"
          />
          รวมรายการที่จัดส่งแล้ว
        </label>
        {list.length > 0 ? (
          <pre
            ref={textRef}
            tabIndex={0}
            aria-label="ข้อความที่จะคัดลอก"
            className="m-0 max-h-[40dvh] overflow-auto rounded-[12px] bg-sunken p-3 font-[inherit] text-[14px] leading-6 wrap-anywhere whitespace-pre-wrap select-all"
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
          >
            {text}
          </pre>
        ) : (
          <p className="mk-caption">ไม่มีรายการของช่องทางนี้</p>
        )}
        {manual && (
          <p className="mk-caption" role="status">
            เลือกข้อความให้แล้ว กดคัดลอกเองได้เลย
          </p>
        )}
        <button
          type="button"
          disabled={list.length === 0}
          onClick={copy}
          className="mk-btn mk-btn--type mk-btn--lg mk-btn--block"
        >
          <Copy />
          คัดลอก {list.length} รายการ
        </button>
        <button type="button" onClick={onClose} className="mk-btn mk-btn--ghost mk-btn--block">
          ปิด
        </button>
      </div>
    </Sheet>
  );
}
