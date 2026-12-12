"use client";

import { CircleAlert, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import type { ShipOption } from "@/lib/api/customers";
import { taxDigits, validTaxId, type PartyErrors, type PartyForm } from "@/lib/bill-party";

type OnChange = (next: Partial<PartyForm>, field?: keyof PartyErrors) => void;

function Err({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div className="mk-err">
      <CircleAlert />
      {message}
    </div>
  );
}

const fieldClass = (err?: string) => `mk-field${err ? " has-error" : ""}`;

// ลูกค้าทั่วไป / ลูกค้าบริษัท — sets which fields the bill has.
export function CustomerTypeChips({ company, onChange }: { company: boolean; onChange: OnChange }) {
  return (
    <div className="mk-field">
      <span className="mk-label">ประเภทลูกค้า</span>
      <div className="mk-chips" role="group" aria-label="ประเภทลูกค้า">
        <button type="button" className="mk-chip" aria-pressed={!company} onClick={() => onChange({ company: false })}>
          ลูกค้าทั่วไป
        </button>
        <button type="button" className="mk-chip" aria-pressed={company} onClick={() => onChange({ company: true })}>
          ลูกค้าบริษัท
        </button>
      </div>
      <div className="mk-help">
        {company ? "ออกบิลในนามบริษัท ใบเสร็จพิมพ์ชื่อบริษัท ชื่อร้าน และเลขผู้เสียภาษี" : "กรอกแค่ชื่อ ที่อยู่ และเบอร์โทร"}
      </div>
    </div>
  );
}

// Company name and tax ID.
export function CompanyFields({ party, errors, onChange }: { party: PartyForm; errors: PartyErrors; onChange: OnChange }) {
  const digits = taxDigits(party.taxId);
  return (
    <>
      <div className={fieldClass(errors.companyName)}>
        <label className="mk-label" htmlFor="bill-company-name">
          ชื่อบริษัท ตามที่จดทะเบียน <span className="req">*</span>
        </label>
        <input
          id="bill-company-name"
          value={party.companyName}
          maxLength={255}
          onChange={(e) => onChange({ companyName: e.target.value }, "companyName")}
          placeholder="เช่น บริษัท ตัวอย่าง จำกัด"
          autoComplete="off"
          className="mk-input"
        />
        <div className="mk-help">พิมพ์บนใบเสร็จ</div>
        <Err message={errors.companyName} />
      </div>
      <div className={fieldClass(errors.taxId)}>
        <label className="mk-label" htmlFor="bill-tax-id">
          เลขประจำตัวผู้เสียภาษี 13 หลัก <span className="req">*</span>
        </label>
        <input
          id="bill-tax-id"
          value={party.taxId}
          maxLength={17}
          inputMode="numeric"
          onChange={(e) => onChange({ taxId: e.target.value.replace(/[^\d\s-]/g, "") }, "taxId")}
          placeholder="13 หลัก"
          autoComplete="off"
          className="mk-input num"
        />
        {errors.taxId ? (
          <Err message={errors.taxId} />
        ) : digits.length === 13 ? (
          validTaxId(digits) ? (
            <div className="mk-help font-semibold text-receipt-600!">เลขถูกต้อง</div>
          ) : (
            <Err message="เลขไม่ถูกต้อง ตรวจอีกครั้ง" />
          )
        ) : null}
      </div>
    </>
  );
}

// Saved addresses to pick, then "+ ที่อยู่ใหม่" (clears the field and
// focuses it). The picked one is pressed; a typed one presses the new button.
export function AddressChoices({
  options,
  value,
  onPick,
  onNew,
}: {
  options: string[];
  value: string;
  onPick: (address: string) => void;
  onNew: () => void;
}) {
  if (options.length === 0) return null;
  const known = options.includes(value);
  return (
    <div className="mb-2 flex flex-col gap-2">
      <span className="mk-caption">ที่อยู่ที่เคยใช้ (กดเลือก)</span>
      {options.map((a) => (
        <button
          key={a}
          type="button"
          className="mk-chip h-auto! min-h-11 justify-start rounded-xl! py-2 text-left whitespace-normal"
          aria-pressed={value === a}
          onClick={() => onPick(a)}
        >
          <span className="min-w-0 break-words">{a}</span>
        </button>
      ))}
      <button
        type="button"
        className="mk-chip h-auto! min-h-11 flex-row! items-center justify-start gap-1.5 rounded-xl! border-dashed! py-2 font-semibold"
        aria-pressed={!known}
        onClick={onNew}
      >
        <Plus size={16} className="flex-none" />
        <span>ที่อยู่ใหม่</span>
      </button>
    </div>
  );
}

// Company bills: ship to the registered address, or somewhere else. Saved
// ship-to addresses can be picked, deleted, or a new one typed and saved.
export function ShipFields({
  party,
  errors,
  onChange,
  options,
  onSave,
  onDelete,
}: {
  party: PartyForm;
  errors: PartyErrors;
  onChange: OnChange;
  options: ShipOption[];
  // Unset for a customer not saved yet: the address is remembered with the bill.
  onSave?: (address: string) => Promise<void>;
  onDelete?: (id: number) => Promise<void>;
}) {
  const [confirming, setConfirming] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const typed = party.shipAddress.trim();
  const known = options.some((o) => o.address === typed);

  async function run(job: () => Promise<void>) {
    setBusy(true);
    try {
      await job();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={fieldClass(errors.shipAddress)}>
      <span className="mk-label">ที่อยู่จัดส่ง</span>
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          className="h-5 w-5 flex-none accent-receipt-600"
          checked={party.shipSame}
          onChange={(e) => onChange({ shipSame: e.target.checked }, "shipAddress")}
        />
        ส่งของที่อยู่เดียวกับใบเสร็จ
      </label>
      {!party.shipSame && (
        <div className="mt-1">
          <div className="mb-2 flex flex-col gap-2">
            {options.length > 0 && <span className="mk-caption">ที่อยู่ที่บันทึกไว้ (กดเลือก)</span>}
            {options.map((o) =>
              confirming === o.id ? (
                <div
                  key={o.id}
                  className="flex min-h-11 flex-wrap items-center gap-2 rounded-xl border border-line bg-sunken px-3 py-2"
                >
                  <span className="min-w-0 flex-1 text-[14px] break-words">ลบ “{o.address}” ออกจากรายการ?</span>
                  <button
                    type="button"
                    className="mk-btn mk-btn--sm mk-btn--danger"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await onDelete?.(o.id);
                        setConfirming(null);
                        // Deleted the one in use: don't save it again with the bill.
                        if (typed === o.address) onChange({ shipAddress: "" }, "shipAddress");
                      })
                    }
                  >
                    ลบ
                  </button>
                  <button type="button" className="mk-btn mk-btn--sm mk-btn--ghost" onClick={() => setConfirming(null)}>
                    ยกเลิก
                  </button>
                </div>
              ) : (
                <div key={o.id} className="flex items-stretch gap-2">
                  <button
                    type="button"
                    className="mk-chip h-auto! min-h-11 min-w-0 flex-1 justify-start rounded-xl! py-2 text-left whitespace-normal"
                    aria-pressed={typed === o.address}
                    onClick={() => onChange({ shipAddress: o.address }, "shipAddress")}
                  >
                    <span className="min-w-0 break-words">{o.address}</span>
                  </button>
                  {onDelete && (
                    <button
                      type="button"
                      className="mk-iconbtn flex-none"
                      aria-label={`ลบที่อยู่ ${o.address}`}
                      onClick={() => setConfirming(o.id)}
                    >
                      <Trash2 size={18} />
                    </button>
                  )}
                </div>
              ),
            )}
            <button
              type="button"
              className="mk-chip h-auto! min-h-11 flex-row! items-center justify-start gap-1.5 rounded-xl! border-dashed! py-2 font-semibold"
              aria-pressed={!known}
              onClick={() => {
                onChange({ shipAddress: "" }, "shipAddress");
                requestAnimationFrame(() => document.getElementById("bill-ship-address")?.focus());
              }}
            >
              <Plus size={16} className="flex-none" />
              <span>สร้างที่อยู่ใหม่</span>
            </button>
          </div>
          <textarea
            id="bill-ship-address"
            aria-label="ที่อยู่จัดส่ง"
            value={party.shipAddress}
            maxLength={255}
            rows={2}
            onChange={(e) => onChange({ shipAddress: e.target.value }, "shipAddress")}
            placeholder="บ้านเลขที่ ตำบล อำเภอ จังหวัด"
            className="mk-input"
          />
          {typed && !known && onSave ? (
            <button
              type="button"
              className="mk-btn mk-btn--outline mt-2"
              disabled={busy}
              onClick={() => run(() => onSave(typed))}
            >
              <Plus size={16} /> บันทึกเข้ารายการที่อยู่
            </button>
          ) : (
            !known && <div className="mk-help">ที่อยู่ใหม่จะถูกจำไว้ตอนบันทึกบิล</div>
          )}
        </div>
      )}
      <Err message={errors.shipAddress} />
    </div>
  );
}
