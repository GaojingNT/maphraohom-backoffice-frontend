"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, Plus, X } from "lucide-react";
import { saveDeliverySettings, type DeliverySettings } from "@/lib/api/deliveries";
import { dayFull, WEEKDAYS, WEEKDAYS_SHORT } from "@/lib/delivery";
import { useToast } from "@/components/toast-provider";

// ตั้งค่ารอบส่ง: the cutoff of each channel and the days with no shipping.
export default function DeliverySettingsView({ settings }: { settings: DeliverySettings }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [form, setForm] = useState(settings);
  const [newDay, setNewDay] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dirty = JSON.stringify(form) !== JSON.stringify(settings);

  const set = (patch: Partial<DeliverySettings>) => {
    setForm((f) => ({ ...f, ...patch }));
    setError("");
  };

  function toggleWeekday(d: number) {
    const closed = form.closedWeekdays.includes(d)
      ? form.closedWeekdays.filter((x) => x !== d)
      : [...form.closedWeekdays, d].sort();
    if (closed.length > 6) {
      setError("ต้องมีวันส่งอย่างน้อย 1 วันต่อสัปดาห์");
      return;
    }
    set({ closedWeekdays: closed });
  }

  function addHoliday() {
    if (!newDay) return;
    if (!form.holidays.includes(newDay)) set({ holidays: [...form.holidays, newDay].sort() });
    setNewDay("");
  }

  async function save() {
    if (!form.supplierCutoff || !form.stockCutoff) {
      setError("ใส่เวลาตัดรอบให้ครบ");
      return;
    }
    setSaving(true);
    try {
      setForm(await saveDeliverySettings(form));
      showToast("บันทึกการตั้งค่ารอบส่งแล้ว");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="mk-card mk-card__pad flex flex-col gap-4">
        <div>
          <label htmlFor="supplier-cutoff" className="mk-label">
            ฝากส่ง: ตัดรอบเวลา
          </label>
          <input
            id="supplier-cutoff"
            type="time"
            value={form.supplierCutoff}
            onChange={(e) => set({ supplierCutoff: e.target.value })}
            className="mk-input"
          />
          <div className="mk-help">ระบบกำหนดวันส่งให้ตามเวลานี้ อนุมัติหลังเวลานี้จะส่งวันส่งถัดไป</div>
        </div>
        <div>
          <label htmlFor="stock-cutoff" className="mk-label">
            คลัง: ตัดรอบเวลา
          </label>
          <input
            id="stock-cutoff"
            type="time"
            value={form.stockCutoff}
            onChange={(e) => set({ stockCutoff: e.target.value })}
            className="mk-input"
          />
          <div className="mk-help">ใช้เสนอวันส่งเท่านั้น admin เลือกวันเองได้</div>
        </div>
      </div>

      <div className="mk-card mk-card__pad">
        <h2 className="mk-title" id="closed-weekdays">
          หยุดส่งประจำสัปดาห์
        </h2>
        <div className="mt-2 grid grid-cols-7 gap-1" role="group" aria-labelledby="closed-weekdays">
          {WEEKDAYS_SHORT.map((label, d) => (
            <button
              key={d}
              type="button"
              aria-label={`หยุดส่งวัน${WEEKDAYS[d]}`}
              aria-pressed={form.closedWeekdays.includes(d)}
              onClick={() => toggleWeekday(d)}
              className="mk-chip items-center! px-0!"
            >
              <b>{label}</b>
            </button>
          ))}
        </div>
      </div>

      <div className="mk-card mk-card__pad">
        <h2 className="mk-title">วันหยุดเพิ่มเติม</h2>
        {form.holidays.length === 0 && <p className="mk-caption mt-1">ยังไม่มี เช่น ปีใหม่ สงกรานต์</p>}
        <ul className="m-0 mt-1 list-none p-0">
          {form.holidays.map((day) => (
            <li key={day} className="flex min-h-11 items-center justify-between gap-2 border-b border-line last:border-0">
              <span>
                {dayFull(day)} {Number(day.slice(0, 4)) + 543}
              </span>
              <button
                type="button"
                className="mk-iconbtn"
                aria-label={`ลบ ${dayFull(day)}`}
                onClick={() => set({ holidays: form.holidays.filter((d) => d !== day) })}
              >
                <X />
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex gap-2">
          <input
            type="date"
            aria-label="วันหยุดใหม่"
            value={newDay}
            onChange={(e) => setNewDay(e.target.value)}
            className="mk-input min-w-0 flex-1"
          />
          <button type="button" disabled={!newDay} onClick={addHoliday} className="mk-btn mk-btn--outline flex-none self-stretch">
            <Plus />
            เพิ่ม
          </button>
        </div>
      </div>

      <p className="mk-caption">มีผลกับบิลที่อนุมัติหลังจากนี้ บิลที่มีวันส่งแล้วไม่เปลี่ยน</p>
      {error && (
        <div role="alert" className="mk-alert mk-alert--error">
          <CircleAlert />
          {error}
        </div>
      )}
      <button
        type="button"
        disabled={!dirty || saving}
        onClick={save}
        className="mk-btn mk-btn--primary mk-btn--lg mk-btn--block"
      >
        {saving ? "กำลังบันทึก…" : dirty ? "บันทึก" : "บันทึกแล้ว"}
      </button>
    </div>
  );
}
