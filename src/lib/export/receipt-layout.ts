// Splits one bill into A4 pages for the print view. The browser can't do it:
// "บันทึก PDF" photographs each page element as one fixed A4 sheet. Heights
// are estimated from the text (in CSS px, matching the classes in
// app/bills/export/receipt/page.tsx) and rounded up, so an unusual bill gets
// a page more rather than cut-off content.

const PAGE = 1122; // 297mm
const HALF = PAGE / 2;
const PAD_TOP = 44;
const PAD_BOTTOM = 24;
const TABLE_HEAD = 42;
// Header of a 2nd, 3rd… page.
export const CONTINUED_HEADER = 48;
// Evidence section without the slip box: paddings, heading and signature.
const EVIDENCE_FRAME = 200;
// The least room worth giving the slips (about 80mm) or the "no slip" box.
const MIN_SLIP = 300;
const MIN_NO_SLIP = 80;
// The slips' height on a page with room to spare (100mm), and on their own.
const SLIP = 378;
const SLIP_OWN_PAGE = PAGE - PAD_TOP - CONTINUED_HEADER - EVIDENCE_FRAME - 10;

export interface ReceiptText {
  storeAddress: string;
  customerAddress: string;
  customerName: string;
  customerPhone: string;
  // Extra lines in the customer block (company details), "" = none.
  customerExtra: string;
  itemNames: string[];
  totalWords: string;
  note: string;
  hasSlip: boolean;
}

export interface ReceiptPage {
  // Item rows [from, to) on this page; from === to when there are none.
  from: number;
  to: number;
  first: boolean;
  totals: boolean;
  evidence: boolean;
  // The classic sheet: bill on the top half, evidence on the bottom half.
  halves: boolean;
  slipMaxHeight: number;
}

// Lines a text takes at a font size and width. Thai vowels and tone marks
// above/below a letter take no width; a character averages under .62em.
function lines(text: string, size: number, width: number): number {
  if (!text) return 0;
  const perLine = Math.floor(width / (size * 0.62));
  return text
    .replace(/[ัิ-ฺ็-๎]/g, "")
    .split("\n")
    .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / perLine)), 0);
}

export function layoutReceipt(t: ReceiptText): ReceiptPage[] {
  const header = Math.max(134, 45 + 13.5 * lines(t.storeAddress, 9, 240)) + 16;
  const party =
    42 +
    18 * lines(t.customerName, 13, 486) +
    14.5 * (lines(t.customerAddress, 9.5, 486) + lines(t.customerPhone, 9.5, 486) + lines(t.customerExtra, 9.5, 486));
  const totals =
    16 + Math.max(130, 52 + 16.5 * lines(t.totalWords, 11, 382) + 13.5 * lines(t.note, 9, 382));
  const rows = t.itemNames.map((name) => 15 + 14 * Math.max(1, lines(name, 10, 384)));

  // Room left on the page being filled, its bottom padding set aside.
  const room = (first: boolean) =>
    PAGE - PAD_TOP - PAD_BOTTOM - TABLE_HEAD - (first ? header + party : CONTINUED_HEADER);

  const pages: ReceiptPage[] = [];
  let from = 0;
  let left = room(true);
  const push = (to: number, last: boolean) => {
    pages.push({ from, to, first: pages.length === 0, totals: last, evidence: false, halves: false, slipMaxHeight: SLIP });
    from = to;
  };
  rows.forEach((height, i) => {
    if (height > left && i > from) {
      push(i, false);
      left = room(false);
    }
    left -= height;
  });
  if (totals > left && rows.length - from > 1) {
    // Take the last row along, so the totals never stand on a page alone.
    push(rows.length - 1, false);
    left = room(false) - rows[rows.length - 1];
  }
  left -= totals;
  push(rows.length, true);

  const last = pages[pages.length - 1];
  if (left >= EVIDENCE_FRAME + (t.hasSlip ? MIN_SLIP : MIN_NO_SLIP)) {
    last.evidence = true;
    last.halves = pages.length === 1 && PAGE - left <= HALF;
    if (!last.halves) last.slipMaxHeight = Math.min(SLIP, left - EVIDENCE_FRAME);
  } else {
    pages.push({ from, to: from, first: false, totals: false, evidence: true, halves: false, slipMaxHeight: SLIP_OWN_PAGE });
  }
  return pages;
}
