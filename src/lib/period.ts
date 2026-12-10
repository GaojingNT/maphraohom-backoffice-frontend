// "YYYY-MM" months for agent targets and the dashboard (Asia/Bangkok —
// the browser/server's local time in practice).

const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isValidPeriod(value: string | undefined | null): value is string {
  return !!value && PERIOD_RE.test(value);
}

export function currentPeriod(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export function shiftPeriod(period: string, months: number): string {
  const [y, m] = period.split("-").map(Number);
  const d = new Date(y, m - 1 + months, 1);
  return currentPeriod(d);
}

const THAI_MONTHS = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];

// "ธันวาคม 2569" (Buddhist year, like the rest of the app's dates).
export function periodLabel(period: string): string {
  const [y, m] = period.split("-").map(Number);
  return `${THAI_MONTHS[m - 1]} ${y + 543}`;
}

const THAI_MONTHS_SHORT = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
];

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDay(value: string | undefined | null): value is string {
  if (!value || !DAY_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

// "5 ธ.ค. 69" for a "YYYY-MM-DD".
export function dayLabel(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return `${d} ${THAI_MONTHS_SHORT[m - 1]} ${String(y + 543).slice(-2)}`;
}

// First and last day ("YYYY-MM-DD") of a "YYYY-MM".
export function periodDays(period: string): { from: string; to: string } {
  const [y, m] = period.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  return { from: `${period}-01`, to: `${period}-${String(last).padStart(2, "0")}` };
}

// A supplier statement key — "YYYY-MM" or "YYYY-MM-DD..YYYY-MM-DD" — as
// text: "ธันวาคม 2569" or "5 ธ.ค. 69 – 20 ธ.ค. 69".
export function settleKeyLabel(key: string): string {
  const [from, to] = key.split("..");
  if (to) return from === to ? dayLabel(from) : `${dayLabel(from)} – ${dayLabel(to)}`;
  return isValidPeriod(key) ? periodLabel(key) : key;
}
