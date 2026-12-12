"use client";

import { CircleAlert, Plus } from "lucide-react";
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

// Company bills: ship to the registered address, or somewhere else.
export function ShipFields({
  party,
  errors,
  onChange,
  options,
}: {
  party: PartyForm;
  errors: PartyErrors;
  onChange: OnChange;
  options: string[];
}) {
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
          <AddressChoices
            options={options}
            value={party.shipAddress}
            onPick={(a) => onChange({ shipAddress: a }, "shipAddress")}
            onNew={() => {
              onChange({ shipAddress: "" }, "shipAddress");
              requestAnimationFrame(() => document.getElementById("bill-ship-address")?.focus());
            }}
          />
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
          <div className="mk-help">ที่อยู่ใหม่จะถูกจำไว้ให้เลือกครั้งหน้า</div>
        </div>
      )}
      <Err message={errors.shipAddress} />
    </div>
  );
}
