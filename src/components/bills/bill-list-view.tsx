"use client";

import { supplierName } from "@/lib/api/stock";
import { startTransition, useMemo, useOptimistic, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Check,
  CircleAlert,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Inbox,
  List,
  Paperclip,
  Plus,
  Search,
  SearchX,
  SlidersHorizontal,
  SquareCheck,
  Store as StoreIcon,
  Truck,
  UserRound,
  X,
} from "lucide-react";
import { dayShort, DELIVERY_LABEL, DELIVERY_STYLE } from "@/lib/delivery";
import { formatBaht } from "@/lib/format";
import { toNumber } from "@/lib/money";
import { BILL_TYPE_CONFIG, type BillType } from "@/lib/bill-type";
import {
  APPROVAL_LABEL,
  approvalOf,
  type Agent,
  type ApprovalStatus,
  type BillListItem,
  type PlatformType,
  type Store,
} from "@/lib/types";
import { Sheet } from "@/components/ui/overlay";
import BillTypeSheet from "@/components/bills/bill-type-sheet";
import BillActionsSheet from "@/components/bills/bill-actions-sheet";
import PlatformLogo from "@/components/bills/platform-logo";

const PAGE_SIZE = 8;

// Platform filter: "all", a platform id, or "none" (receipt bills with no
// platform). Payment bills never have one, so any filter other than "all"
// shows receipt bills only.
type PlatformFilter = "all" | "none" | number;

function matchesPlatform(bill: BillListItem, filter: PlatformFilter) {
  if (filter === "all") return true;
  if (bill.type !== "receipt") return false;
  if (filter === "none") return !bill.platformType;
  return bill.platformType?.id === filter;
}

type TypeTab = "all" | BillType;

const APPROVAL_OPTIONS = [
  [null, "ทุกสถานะ"],
  ["pending", APPROVAL_LABEL.pending],
  ["returned", APPROVAL_LABEL.returned],
  ["rejected", APPROVAL_LABEL.rejected],
] as const;

const FULFILLMENT_OPTIONS = [
  [null, "ทุกช่องทางส่ง"],
  ["stock", "คลัง"],
  ["supplier", "ฝากส่ง"],
  ["none", "ยังไม่ระบุช่องทางส่ง"],
] as const;
export type FilterMode = "all" | "day" | "month" | "year";
type SearchBy = "customer_name" | "customer_address";

const FILTER_MODES: { key: FilterMode; label: string }[] = [
  { key: "all", label: "ทั้งหมด" },
  { key: "day", label: "รายวัน" },
  { key: "month", label: "รายเดือน" },
  { key: "year", label: "รายปี" },
];

function periodKeyOf(iso: string, mode: FilterMode): string {
  const d = new Date(iso);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  if (mode === "day") return `${y}-${m}-${day}`;
  if (mode === "month") return `${y}-${m}`;
  return String(y);
}

function periodLabelOf(key: string, mode: FilterMode): string {
  if (mode === "year") return "ปี " + (Number(key) + 543);
  const parts = key.split("-").map(Number);
  if (mode === "month") {
    return new Date(parts[0], parts[1] - 1, 1).toLocaleDateString("th-TH", {
      month: "long",
      year: "2-digit",
    });
  }
  return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString(
    "th-TH",
    { day: "numeric", month: "short" },
  );
}

// Day-group header: "วันนี้ · 26 ก.ย." / "เมื่อวาน · 25 ก.ย." / "24 ก.ย. 69".
function dayLabelOf(iso: string, now: number): string {
  const d = new Date(iso);
  const today = new Date(now);
  const startOf = (x: Date) =>
    new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((startOf(today) - startOf(d)) / 86400000);
  const short = d.toLocaleDateString("th-TH", {
    day: "numeric",
    month: "short",
  });
  if (diffDays === 0) return `วันนี้ · ${short}`;
  if (diffDays === 1) return `เมื่อวาน · ${short}`;
  return d.toLocaleDateString("th-TH", {
    day: "numeric",
    month: "short",
    year: "2-digit",
  });
}

function timeOf(iso: string): string {
  return new Date(iso).toLocaleTimeString("th-TH", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Only approved bills count in totals — one waiting, sent back or rejected
// isn't money yet.
function counts(b: BillListItem) {
  return approvalOf(b) === "approved";
}

// Money in minus money out — receipt and payment totals are never simply
// added together (spec §7 #6).
function netOf(bills: BillListItem[]) {
  let income = 0;
  let expense = 0;
  for (const b of bills) {
    if (!counts(b)) continue;
    if (b.type === "receipt") income += toNumber(b.total);
    else expense += toNumber(b.total);
  }
  return { income, expense, net: income - expense };
}

function signedBaht(n: number) {
  return (n < 0 ? "−" : "") + formatBaht(Math.abs(n));
}

export interface BillListFilter {
  mode: FilterMode;
  period: string | null;
  storeId: number | null;
  // "Issued by" filter (admin) — applied by the server fetch (?createdBy=).
  createdBy?: number | null;
  // Listing cancelled bills (?deleted=only).
  deleted?: boolean;
  // Channel filter (?fulfillment=, admins).
  fulfillment?: "stock" | "supplier" | "none" | null;
  // Approval status filter (?approval=) — applied by the server fetch.
  approval?: ApprovalStatus | null;
}

// What the viewer may see here. Agents: no store, platform or bill type
// (they only issue receipts), only their own bills (the backend's doing).
export interface BillListViewOptions {
  showStore: boolean;
  showPlatform: boolean;
  showType: boolean;
  canViewDeleted: boolean;
  // "Issued by" name on each row (users who can filter by it).
  showCreator?: boolean;
  // Fulfillment channel on rows + its filter (admins).
  showFulfillment?: boolean;
  // Money totals (รับ/จ่าย/สุทธิ, ยอดรวม, เฉลี่ย/บิล) — users who may see
  // the shop's figures (report:view). Agents get bill counts instead.
  showTotals?: boolean;
}

const FULL_VIEW: BillListViewOptions = {
  showStore: true,
  showPlatform: true,
  showType: true,
  canViewDeleted: false,
  showTotals: true,
};

function personName(p: { firstName: string; lastName: string }) {
  return [p.firstName, p.lastName].filter(Boolean).join(" ");
}

export default function BillListView({
  bills,
  stores,
  platforms = [],
  agents = [],
  initialFilter,
  view = FULL_VIEW,
}: {
  bills: BillListItem[];
  stores: Store[];
  platforms?: PlatformType[];
  // Agents for the "issued by" chips — empty hides them.
  agents?: Agent[];
  initialFilter?: BillListFilter;
  view?: BillListViewOptions;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [now] = useState(() => Date.now());
  const [page, setPage] = useState(1);
  // Without a type choice every bill is a receipt — the tabs are hidden.
  const [typeTab, setTypeTab] = useState<TypeTab>(
    view.showType ? "all" : "receipt",
  );
  const createdBy = initialFilter?.createdBy ?? null;
  const fulfillmentFilter = initialFilter?.fulfillment ?? null;
  const approvalFilter = initialFilter?.approval ?? null;
  const deletedMode = !!initialFilter?.deleted;
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>("all");
  // "ยังไม่มีสลิป" card (agents) — client-side, like the platform filter.
  const [noSlipOnly, setNoSlipOnly] = useState(false);
  // Payment bills have no platform — the filter is hidden and ignored there.
  const showPlatformFilter = platforms.length > 0 && typeTab !== "payment";
  const activePlatformFilter: PlatformFilter = showPlatformFilter
    ? platformFilter
    : "all";
  // The store filter lives in the URL (?store=) and is applied by the server
  // fetch, so `bills` is already that store's complete list. The optimistic
  // copy highlights the tapped chip while the new list loads.
  const storeId = initialFilter?.storeId ?? null;
  const [shownStoreId, setShownStoreId] = useOptimistic(storeId);
  const [storeLoading, setStoreLoading] = useOptimistic(false);
  const [search, setSearch] = useState("");
  const [searchBy, setSearchBy] = useState<SearchBy>("customer_name");
  const [searchOpen, setSearchOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterMode, setFilterMode] = useState<FilterMode>(
    initialFilter?.mode ?? "all",
  );
  const [filterPeriod, setFilterPeriod] = useState<string | null>(
    initialFilter?.period ?? null,
  );
  const [typeSheetOpen, setTypeSheetOpen] = useState(false);
  // Admins (who see the shop's totals) get the search box + ตัวกรอง sheet
  // with removable chips; agents keep the compact bar and their cards.
  const newFilters = view.showTotals !== false;
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Selection mode (ADDENDUM-export.md §1) — `selected` is keyed by bill id
  // and deliberately untouched by page/search/filter changes, so a
  // selection made under one filter survives switching to another.
  const [selectMode, setSelectMode] = useState(false);
  // Holds the bill itself, not just `true`: switching store refetches
  // `bills`, and bills picked under another store must still export.
  const [selected, setSelected] = useState<Record<number, BillListItem>>({});
  // The bill whose quick-actions sheet is open (long press / right click).
  const [menuBill, setMenuBill] = useState<BillListItem | null>(null);
  const [exportSheetOpen, setExportSheetOpen] = useState(false);

  const base = useMemo(
    () =>
      bills.filter(
        (b) =>
          (typeTab === "all" || b.type === typeTab) &&
          matchesPlatform(b, activePlatformFilter),
      ),
    [bills, typeTab, activePlatformFilter],
  );

  const periodsForMode = useMemo(() => {
    if (filterMode === "all") return [];
    const map = new Map<string, BillListItem[]>();
    for (const bill of base) {
      const key = periodKeyOf(bill.createdAt, filterMode);
      map.set(key, [...(map.get(key) ?? []), bill]);
    }
    return [...map.entries()]
      .map(([key, rows]) => ({
        key,
        count: rows.length,
        total:
          typeTab === "all"
            ? netOf(rows).net
            : rows.filter(counts).reduce((a, b) => a + toNumber(b.total), 0),
      }))
      .sort((a, b) => (a.key < b.key ? 1 : -1));
  }, [base, filterMode, typeTab]);

  const activePeriodKey = filterPeriod ?? periodsForMode[0]?.key ?? null;
  const periodActive = filterMode !== "all" && !!activePeriodKey;

  // Rows after the period + search filters; the agent's summary cards count
  // these, so a card keeps its number while its own filter is on.
  const visible = useMemo(() => {
    let rows = base;
    if (filterMode !== "all" && activePeriodKey) {
      rows = rows.filter(
        (b) => periodKeyOf(b.createdAt, filterMode) === activePeriodKey,
      );
    }
    const q = search.trim().toLowerCase();
    if (q) {
      rows = rows.filter((b) =>
        newFilters
          ? b.customerName.toLowerCase().includes(q) || b.customerAddress.toLowerCase().includes(q)
          : (searchBy === "customer_name" ? b.customerName : b.customerAddress)
              .toLowerCase()
              .includes(q),
      );
    }
    return rows;
  }, [base, filterMode, activePeriodKey, search, searchBy, newFilters]);
  // Agents get every bill of theirs and filter by status here (the page
  // skips ?approval= on the fetch for them), so the cards' counts stay real.
  const clientApproval = view.showTotals === false ? approvalFilter : null;
  const filtered = useMemo(() => {
    let rows = visible;
    if (clientApproval) rows = rows.filter((b) => approvalOf(b) === clientApproval);
    if (noSlipOnly) rows = rows.filter((b) => !b.hasSlip);
    return rows;
  }, [visible, clientApproval, noSlipOnly]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const slice = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  const { income, expense, net } = netOf(filtered);
  const sumTotal = filtered.filter(counts).reduce((a, b) => a + toNumber(b.total), 0);
  const waitingCount = filtered.filter((b) => !counts(b)).length;
  const missingSlipCount = filtered.filter((b) => !b.hasSlip).length;
  const returnedCount = visible.filter((b) => approvalOf(b) === "returned").length;
  const pendingCount = visible.filter((b) => approvalOf(b) === "pending").length;
  const visibleNoSlipCount = visible.filter((b) => !b.hasSlip).length;

  // Rows of this page grouped under a header per day (spec §7 #7).
  const groups = useMemo(() => {
    const out: { key: string; label: string; rows: BillListItem[] }[] = [];
    for (const bill of slice) {
      const key = periodKeyOf(bill.createdAt, "day");
      const last = out[out.length - 1];
      if (last && last.key === key) last.rows.push(bill);
      else
        out.push({ key, label: dayLabelOf(bill.createdAt, now), rows: [bill] });
    }
    return out;
  }, [slice, now]);

  const selectedBills = Object.values(selected);
  const selectedCount = selectedBills.length;
  const selectedTotal = selectedBills.reduce(
    (a, b) => a + toNumber(b.total),
    0,
  );
  const selectedReceipts = selectedBills.filter(
    (b) => b.type === "receipt",
  ).length;

  function resetPage() {
    setPage(1);
  }

  // Navigates to ?store= (keeping the URL's other params) so the server
  // refetches that store's bills. The period resets to the new list's
  // latest one; search, type tab and selection carry over.
  function selectStore(id: number | null) {
    setFilterPeriod(null);
    resetPage();
    const params = new URLSearchParams(searchParams.toString());
    if (id == null) params.delete("store");
    else params.set("store", String(id));
    const query = params.toString();
    startTransition(() => {
      setShownStoreId(id);
      setStoreLoading(true);
      router.push(query ? `/?${query}` : "/", { scroll: false });
    });
  }

  // ?createdBy= / ?deleted= — server-side filters, like ?store=.
  function setUrlParam(key: string, value: string | null) {
    setFilterPeriod(null);
    resetPage();
    const params = new URLSearchParams(searchParams.toString());
    if (value == null) params.delete(key);
    else params.set(key, value);
    const query = params.toString();
    startTransition(() => {
      setStoreLoading(true);
      router.push(query ? `/?${query}` : "/", { scroll: false });
    });
  }

  // Clears every filter in one navigation (the URL ones refetch once).
  function clearAllFilters() {
    setFilterMode("all");
    setFilterPeriod(null);
    setPlatformFilter("all");
    resetPage();
    const params = new URLSearchParams(searchParams.toString());
    for (const key of ["store", "createdBy", "fulfillment", "approval"]) params.delete(key);
    if (params.toString() === searchParams.toString()) return;
    const query = params.toString();
    startTransition(() => {
      setShownStoreId(null);
      setStoreLoading(true);
      router.push(query ? `/?${query}` : "/", { scroll: false });
    });
  }

  function openCreate() {
    if (view.showType) setTypeSheetOpen(true);
    else router.push("/create?type=receipt");
  }

  function clearEverything() {
    setSearch("");
    setSearchOpen(false);
    setFilterMode("all");
    setFilterPeriod(null);
    setTypeTab(view.showType ? "all" : "receipt");
    setPlatformFilter("all");
    setNoSlipOnly(false);
    setPage(1);
    if (storeId != null) selectStore(null);
  }

  function toggleSelectMode() {
    setSelectMode((v) => !v);
    setSelected({});
    setExportSheetOpen(false);
  }

  function selectAllOrClear() {
    if (selectedCount > 0) {
      // "ล้างที่เลือก" clears the whole selection, not just this page —
      // see ADDENDUM-export.md §1.
      setSelected({});
      return;
    }
    setSelected((prev) => {
      const next = { ...prev };
      slice.forEach((b) => {
        next[b.id] = b;
      });
      return next;
    });
  }

  function toggleSelected(bill: BillListItem) {
    setSelected((prev) => {
      const next = { ...prev };
      if (next[bill.id]) delete next[bill.id];
      else next[bill.id] = bill;
      return next;
    });
  }

  function exportTo(kind: "summary" | "receipt") {
    // Documents list bills oldest → newest (spec S6). Only approved bills
    // can be printed.
    const ids = [...selectedBills]
      .filter(counts)
      .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))
      .map((b) => b.id)
      .join(",");
    setExportSheetOpen(false);
    router.push(`/bills/export/${kind}?ids=${ids}`);
  }

  const periodLabel = periodActive
    ? periodLabelOf(activePeriodKey!, filterMode)
    : "ทุกช่วงเวลา";

  // What's applied, as removable chips beside the ตัวกรอง button (admin).
  const activeFilters: { key: string; label: string; icon?: React.ReactNode; clear: () => void }[] = [];
  if (periodActive) {
    activeFilters.push({
      key: "period",
      label: periodLabel,
      icon: <CalendarDays />,
      clear: () => {
        setFilterMode("all");
        setFilterPeriod(null);
        resetPage();
      },
    });
  }
  const shownStore = shownStoreId != null ? stores.find((s) => s.id === shownStoreId) : undefined;
  if (shownStore) {
    activeFilters.push({ key: "store", label: shownStore.name, icon: <StoreIcon />, clear: () => selectStore(null) });
  }
  const creator = createdBy != null ? agents.find((a) => a.id === createdBy) : undefined;
  if (createdBy != null) {
    activeFilters.push({
      key: "createdBy",
      label: creator ? personName(creator) : "ผู้ออกบิล",
      icon: <UserRound />,
      clear: () => setUrlParam("createdBy", null),
    });
  }
  if (approvalFilter && !deletedMode) {
    activeFilters.push({ key: "approval", label: APPROVAL_LABEL[approvalFilter], clear: () => setUrlParam("approval", null) });
  }
  if (fulfillmentFilter && view.showFulfillment && !deletedMode) {
    const label = FULFILLMENT_OPTIONS.find(([v]) => v === fulfillmentFilter)?.[1] ?? "";
    activeFilters.push({ key: "fulfillment", label, icon: <Truck />, clear: () => setUrlParam("fulfillment", null) });
  }
  if (showPlatformFilter && platformFilter !== "all") {
    const p = platformFilter === "none" ? null : platforms.find((x) => x.id === platformFilter);
    activeFilters.push({
      key: "platform",
      label: p ? p.name : "ไม่ระบุช่องทาง",
      icon: p ? <PlatformLogo platform={p} size={16} /> : undefined,
      clear: () => {
        setPlatformFilter("all");
        resetPage();
      },
    });
  }

  return (
    <div className="flex flex-1 flex-col pb-24">
      {/* Header */}
      <div className="mk-header">
        <div>
          <div className="mk-eyebrow">มะพร้าวหอม · Backoffice</div>
          <h1 className="mk-h1">{deletedMode ? "บิลที่ยกเลิก" : "บิลทั้งหมด"}</h1>
        </div>
        <div className="flex items-center gap-2">
          <div className="mk-counter">
            <b>{filtered.length.toLocaleString("en-US")}</b>
            <small>รายการ</small>
          </div>
          <button
            type="button"
            onClick={toggleSelectMode}
            aria-label="เลือกบิล"
            aria-pressed={selectMode}
            className={`mk-iconbtn ${selectMode ? "is-active" : ""}`}
          >
            <SquareCheck />
          </button>
        </div>
      </div>

      {/* Selection bar */}
      {selectMode && (
        <div className="mb-3 px-4">
          <div className="mk-selbar flex-wrap">
            <div className="mk-selbar__txt basis-full">
              <div className="mk-selbar__n">
                {selectedCount > 0
                  ? `เลือกไว้ ${selectedCount} บิล`
                  : "ยังไม่ได้เลือกบิล"}
              </div>
              <div className="mk-selbar__s">
                {selectedCount > 0
                  ? `${formatBaht(selectedTotal)} · รับ ${selectedReceipts} · จ่าย ${selectedCount - selectedReceipts}`
                  : "แตะบิลที่ต้องการ แล้วกด Export เพื่อออกเอกสาร"}
              </div>
            </div>
            <div className="grid w-full grid-cols-2 gap-2">
              <button
                type="button"
                onClick={selectAllOrClear}
                className="mk-btn mk-btn--sm mk-btn--outline"
              >
                {selectedCount > 0 ? "ล้างที่เลือก" : "เลือกทั้งหน้า"}
              </button>
              <button
                type="button"
                onClick={() => setExportSheetOpen(true)}
                disabled={selectedCount === 0}
                className="mk-btn mk-btn--sm mk-btn--primary"
              >
                <Download />
                Export
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2 px-4">
        {view.canViewDeleted && (
          <div className="mk-seg" role="group" aria-label="สถานะบิล">
            <button
              type="button"
              aria-pressed={!deletedMode}
              onClick={() => deletedMode && setUrlParam("deleted", null)}
            >
              บิลปกติ
            </button>
            <button
              type="button"
              aria-pressed={deletedMode}
              onClick={() => !deletedMode && setUrlParam("deleted", "only")}
            >
              บิลที่ยกเลิก
            </button>
          </div>
        )}

        {/* Type tabs */}
        {view.showType && (
        <div className="mk-seg" role="group" aria-label="ประเภทบิล">
          {(["all", "receipt", "payment"] as TypeTab[]).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={typeTab === key}
              className={key === "all" ? "" : BILL_TYPE_CONFIG[key].theme}
              onClick={() => {
                setTypeTab(key);
                setFilterPeriod(null);
                resetPage();
              }}
            >
              {key === "all" ? "ทั้งหมด" : BILL_TYPE_CONFIG[key].title}
            </button>
          ))}
        </div>
        )}

        {/* Summary — always computed from the filtered rows */}
        {view.showTotals === false ? (
          <>
            {returnedCount > 0 && approvalFilter !== "returned" && !deletedMode && (
              <button
                type="button"
                className="mk-alert mk-alert--warning mb-2 w-full cursor-pointer border-0 text-left"
                onClick={() => {
                  setNoSlipOnly(false);
                  setUrlParam("approval", "returned");
                }}
              >
                <CircleAlert />
                <span className="flex-1">
                  <b>มี {returnedCount} บิลถูกส่งกลับให้แก้ไข</b>
                  <br />
                  ดูเหตุผลแล้วแก้ไข บิลจะถูกส่งอนุมัติอีกครั้ง
                </span>
                <ChevronRight />
              </button>
            )}
            {/* Tap a card to list just those bills; tap again to clear. */}
            <div className="mk-kpis" role="group" aria-label="สรุปบิลที่ต้องติดตาม">
              {(
                [
                  ["returned", "ต้องแก้ไข", returnedCount, approvalFilter === "returned"],
                  ["pending", "รออนุมัติ", pendingCount, approvalFilter === "pending"],
                  ["noslip", "ยังไม่มีสลิป", visibleNoSlipCount, noSlipOnly],
                ] as const
              ).map(([key, label, count, active]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  aria-label={`${label} ${count} บิล`}
                  className={`mk-kpi cursor-pointer border-0 text-left ${active ? "bg-sand-100" : "bg-transparent"}`}
                  onClick={() => {
                    if (key === "noslip") {
                      resetPage();
                      setNoSlipOnly((v) => !v);
                    } else {
                      setUrlParam("approval", active ? null : key);
                    }
                  }}
                >
                  <div className="mk-kpi__l">{label}</div>
                  <div
                    className={`mk-kpi__v ${key === "returned" && count > 0 ? "text-warning-700" : ""}`}
                  >
                    {count} บิล
                  </div>
                </button>
              ))}
            </div>
          </>
        ) : typeTab === "all" ? (
          <div className="mk-kpis">
            <div className="mk-kpi">
              <div className="mk-kpi__l">
                <i className="mk-kpi__dot text-receipt-600" />
                รับ
              </div>
              <div className="mk-kpi__v is-in">{formatBaht(income)}</div>
            </div>
            <div className="mk-kpi">
              <div className="mk-kpi__l">
                <i className="mk-kpi__dot text-payment-600" />
                จ่าย
              </div>
              <div className="mk-kpi__v is-out">{formatBaht(expense)}</div>
            </div>
            <div className="mk-kpi">
              <div className="mk-kpi__l">สุทธิ</div>
              <div className="mk-kpi__v">{signedBaht(net)}</div>
            </div>
          </div>
        ) : (
          <div className="mk-kpis">
            <div className="mk-kpi">
              <div className="mk-kpi__l">ยอดรวม</div>
              <div
                className={`mk-kpi__v ${typeTab === "receipt" ? "is-in" : "is-out"}`}
              >
                {formatBaht(sumTotal)}
              </div>
            </div>
            <div className="mk-kpi">
              <div className="mk-kpi__l">เฉลี่ย/บิล</div>
              <div className="mk-kpi__v">
                {formatBaht(
                  filtered.length - waitingCount
                    ? sumTotal / (filtered.length - waitingCount)
                    : 0,
                )}
              </div>
            </div>
            <div className="mk-kpi">
              <div className="mk-kpi__l">ยังไม่มีสลิป</div>
              <div className="mk-kpi__v">{missingSlipCount} บิล</div>
            </div>
          </div>
        )}
        {view.showTotals !== false && waitingCount > 0 && (
          <div className="mk-caption mt-1.5">
            ยอดนับเฉพาะบิลที่อนุมัติแล้ว · ไม่รวม {waitingCount} บิลที่ยังไม่อนุมัติ
          </div>
        )}
      </div>

      {/* Sticky search / filter bar */}
      {newFilters ? (
        <div className="mk-sticky mt-3">
          <div className="mk-filterbar">
            <div className="mk-input-wrap" role="search">
              <Search className="mk-filterbar__ic" aria-hidden />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  resetPage();
                }}
                aria-label="ค้นหาชื่อลูกค้าหรือที่อยู่"
                placeholder="ค้นหาชื่อลูกค้า, ที่อยู่"
                className="mk-input"
                enterKeyHint="search"
              />
              {search && (
                <button
                  type="button"
                  className="mk-affix"
                  aria-label="ล้างคำค้น"
                  onClick={() => {
                    setSearch("");
                    resetPage();
                  }}
                >
                  <X size={18} />
                </button>
              )}
            </div>
            <button
              type="button"
              className={`mk-filterbtn ${activeFilters.length > 0 ? "is-set" : ""}`}
              onClick={() => setFiltersOpen(true)}
              aria-label={`ตัวกรอง${activeFilters.length ? ` เลือกอยู่ ${activeFilters.length}` : ""}`}
            >
              <SlidersHorizontal />
              ตัวกรอง
              {activeFilters.length > 0 && <span className="mk-filterbtn__n">{activeFilters.length}</span>}
            </button>
          </div>
          {activeFilters.length > 0 && (
            <div className="mk-filterchips" role="group" aria-label="ตัวกรองที่เลือก">
              {activeFilters.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  className="mk-filterchip"
                  aria-label={`เอาตัวกรอง ${f.label} ออก`}
                  onClick={f.clear}
                >
                  {f.icon}
                  {f.label}
                  <X />
                </button>
              ))}
              <button type="button" className="mk-filterclear" onClick={clearAllFilters}>
                ล้างทั้งหมด
              </button>
            </div>
          )}
        </div>
      ) : (
      <div className="mk-sticky mt-3">
        {searchOpen ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <div className="mk-input-wrap min-w-0 flex-1">
                <input
                  autoFocus
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    resetPage();
                  }}
                  aria-label="คำค้น"
                  placeholder={
                    searchBy === "customer_name"
                      ? "ค้นหาชื่อลูกค้า…"
                      : "ค้นหาที่อยู่…"
                  }
                  className="mk-input min-h-11! py-2"
                />
                {search && (
                  <button
                    type="button"
                    className="mk-affix h-10!"
                    aria-label="ล้างคำค้น"
                    onClick={() => {
                      setSearch("");
                      resetPage();
                    }}
                  >
                    <X size={18} />
                  </button>
                )}
              </div>
              <button
                type="button"
                className="mk-btn mk-btn--primary"
                onClick={() => setSearchOpen(false)}
              >
                เสร็จ
              </button>
            </div>
            <div className="flex items-center gap-2">
              <span className="mk-caption">ค้นจาก</span>
              <button
                type="button"
                className="mk-chip mk-chip--sm"
                aria-pressed={searchBy === "customer_name"}
                onClick={() => {
                  setSearchBy("customer_name");
                  resetPage();
                }}
              >
                ชื่อลูกค้า
              </button>
              <button
                type="button"
                className="mk-chip mk-chip--sm"
                aria-pressed={searchBy === "customer_address"}
                onClick={() => {
                  setSearchBy("customer_address");
                  resetPage();
                }}
              >
                ที่อยู่
              </button>
            </div>
          </div>
        ) : (
          <div className="mk-searchbar">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className={`mk-pillbtn ${search ? "is-set" : ""}`}
            >
              <Search />
              <span>{search ? `“${search}”` : "ค้นหาบิล"}</span>
            </button>
            <button
              type="button"
              onClick={() => setFilterOpen(true)}
              className={`mk-pillbtn mk-pillbtn--narrow ${periodActive ? "is-set" : ""}`}
            >
              <CalendarDays />
              <span>{periodLabel}</span>
            </button>
          </div>
        )}

        {stores.length > 1 && (
          <div className="mk-storechips mt-2">
            <button
              type="button"
              className="mk-chip mk-chip--sm"
              aria-pressed={shownStoreId == null}
              onClick={() => selectStore(null)}
            >
              ทุกร้าน
            </button>
            {stores.map((s) => (
              <button
                key={s.id}
                type="button"
                className="mk-chip mk-chip--sm"
                aria-pressed={shownStoreId === s.id}
                onClick={() => selectStore(s.id)}
              >
                {s.name}
              </button>
            ))}
          </div>
        )}

        {agents.length > 0 && (
          <div
            className="mk-storechips mt-2"
            role="group"
            aria-label="กรองตามผู้ออกบิล"
          >
            <button
              type="button"
              className="mk-chip mk-chip--sm"
              aria-pressed={createdBy == null}
              onClick={() => setUrlParam("createdBy", null)}
            >
              ออกโดยทุกคน
            </button>
            {agents.map((a) => (
              <button
                key={a.id}
                type="button"
                className="mk-chip mk-chip--sm"
                aria-pressed={createdBy === a.id}
                onClick={() => setUrlParam("createdBy", String(a.id))}
              >
                {personName(a)}
                {!a.isActive && " (ปิดใช้งาน)"}
              </button>
            ))}
          </div>
        )}

        {view.showFulfillment && !deletedMode && typeTab !== "payment" && (
          <div className="mk-storechips mt-2" role="group" aria-label="กรองตามช่องทางส่ง">
            {(
              [
                [null, "ทุกช่องทางส่ง"],
                ["stock", "คลัง"],
                ["supplier", "ฝากส่ง"],
                ["none", "ยังไม่ระบุช่องทางส่ง"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={label}
                type="button"
                className="mk-chip mk-chip--sm"
                aria-pressed={fulfillmentFilter === value}
                onClick={() => setUrlParam("fulfillment", value)}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {!deletedMode && (
          <div className="mk-storechips mt-2" role="group" aria-label="กรองตามสถานะอนุมัติ">
            {(
              [
                [null, "ทุกสถานะ"],
                ["pending", APPROVAL_LABEL.pending],
                ["returned", APPROVAL_LABEL.returned],
                ["rejected", APPROVAL_LABEL.rejected],
              ] as const
            ).map(([value, label]) => (
              <button
                key={label}
                type="button"
                className="mk-chip mk-chip--sm"
                aria-pressed={approvalFilter === value}
                onClick={() => setUrlParam("approval", value)}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {showPlatformFilter && (
          <div
            className="mk-storechips mt-2"
            role="group"
            aria-label="กรองตามช่องทางการขาย"
          >
            <button
              type="button"
              className="mk-chip mk-chip--sm"
              aria-pressed={platformFilter === "all"}
              onClick={() => {
                setPlatformFilter("all");
                resetPage();
              }}
            >
              ทุกช่องทาง
            </button>
            {platforms.map((p) => (
              <button
                key={p.id}
                type="button"
                className="mk-chip mk-chip--sm"
                aria-pressed={platformFilter === p.id}
                onClick={() => {
                  setPlatformFilter(p.id);
                  resetPage();
                }}
              >
                <PlatformLogo platform={p} size={18} />
                {p.name}
              </button>
            ))}
            <button
              type="button"
              className="mk-chip mk-chip--sm"
              aria-pressed={platformFilter === "none"}
              onClick={() => {
                setPlatformFilter("none");
                resetPage();
              }}
            >
              ไม่ระบุช่องทาง
            </button>
          </div>
        )}
      </div>

      )}
      <div
        aria-busy={storeLoading}
        className={`px-4 pb-6 transition-opacity ${storeLoading ? "opacity-50" : ""}`}
      >
        {bills.length === 0 && storeId != null ? (
          <div className="mk-card mt-4">
            <div className="mk-empty">
              <div className="mk-empty__ic">
                <Inbox />
              </div>
              <h3>ร้านนี้ยังไม่มีบิล</h3>
              <p>เลือกร้านอื่น หรือดูบิลของทุกร้าน</p>
              <button
                type="button"
                className="mk-btn mk-btn--outline"
                onClick={() => selectStore(null)}
              >
                ดูทุกร้าน
              </button>
            </div>
          </div>
        ) : bills.length === 0 ? (
          <div className="mk-card mt-4">
            <div className="mk-empty">
              <div className="mk-empty__ic">
                <Inbox />
              </div>
              <h3>{deletedMode ? "ไม่มีบิลที่ยกเลิก" : "ยังไม่มีบิล"}</h3>
              {!deletedMode && (
                <>
                  <p>เริ่มออกบิลแรกได้จากปุ่มด้านล่าง</p>
                  <button
                    type="button"
                    className="mk-btn mk-btn--primary"
                    onClick={openCreate}
                  >
                    <Plus />
                    สร้างบิล
                  </button>
                </>
              )}
            </div>
          </div>
        ) : slice.length === 0 ? (
          <div className="mk-card mt-4">
            <div className="mk-empty">
              <div className="mk-empty__ic">
                <SearchX />
              </div>
              <h3>ไม่พบบิลที่ค้นหา</h3>
              <p>ลองเปลี่ยนคำค้น หรือสลับไปค้นจากที่อยู่</p>
              <button
                type="button"
                className="mk-btn mk-btn--outline"
                onClick={clearEverything}
              >
                ล้างการค้นหา
              </button>
            </div>
          </div>
        ) : (
          <>
            {groups.map((g) => (
              <div key={g.key}>
                <div className="mk-daygroup">
                  <span>{g.label}</span>
                  <span className="num">{g.rows.length} บิล</span>
                </div>
                <div className="mk-rows">
                  {g.rows.map((bill) => (
                    <BillRow
                      key={bill.id}
                      bill={bill}
                      selectMode={selectMode}
                      selected={!!selected[bill.id]}
                      onToggle={() => toggleSelected(bill)}
                      onMenu={() => setMenuBill(bill)}
                      view={view}
                    />
                  ))}
                </div>
              </div>
            ))}

            <div className="mk-pager">
              <button
                type="button"
                className="mk-btn mk-btn--outline w-11 px-0!"
                aria-label="หน้าก่อน"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft />
              </button>
              <span className="mk-pager__t">
                หน้า {currentPage}/{totalPages} · แสดง {slice.length} จาก{" "}
                {filtered.length}
              </span>
              <button
                type="button"
                className="mk-btn mk-btn--outline w-11 px-0!"
                aria-label="หน้าถัดไป"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <ChevronRight />
              </button>
            </div>
          </>
        )}
      </div>

      {/* Period filter sheet */}
      <Sheet
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        label="ช่วงเวลา"
      >
        <h2 className="mk-h2">ช่วงเวลา</h2>
        <p className="mt-0.5 mb-4 text-[14px] text-ink-muted">
          ยอดและจำนวนบิลอัปเดตทันทีที่เลือก
        </p>
        <div className="mk-seg">
          {FILTER_MODES.map((m) => (
            <button
              key={m.key}
              type="button"
              className="is-sand"
              aria-pressed={filterMode === m.key}
              onClick={() => {
                setFilterMode(m.key);
                setFilterPeriod(null);
                resetPage();
              }}
            >
              {m.label}
            </button>
          ))}
        </div>
        {periodsForMode.length > 0 && (
          <div className="mk-chips mt-3.5">
            {periodsForMode.map((p) => (
              <button
                key={p.key}
                type="button"
                className="mk-chip"
                aria-pressed={p.key === activePeriodKey}
                onClick={() => {
                  setFilterPeriod(p.key);
                  resetPage();
                }}
              >
                <b>{periodLabelOf(p.key, filterMode)}</b>
                <small>
                  {p.count} บิล · {signedBaht(p.total)}
                </small>
              </button>
            ))}
          </div>
        )}
        <div className="mk-grid2 mt-5">
          <button
            type="button"
            className="mk-btn mk-btn--outline mk-btn--lg text-error!"
            onClick={() => {
              setFilterMode("all");
              setFilterPeriod(null);
              resetPage();
              setFilterOpen(false);
            }}
          >
            ล้างตัวกรอง
          </button>
          <button
            type="button"
            className="mk-btn mk-btn--primary mk-btn--lg"
            onClick={() => setFilterOpen(false)}
          >
            ใช้ตัวกรอง
          </button>
        </div>
      </Sheet>

      {/* All filters (admin) — each choice applies right away */}
      <Sheet open={filtersOpen} onClose={() => setFiltersOpen(false)} label="ตัวกรอง">
        <h2 className="mk-h2">ตัวกรอง</h2>
        <p className="mt-0.5 text-[14px] text-ink-muted">ยอดและจำนวนบิลอัปเดตทันทีที่เลือก</p>

        <section className="mk-filtersec">
          <h3>ช่วงเวลา</h3>
          <div className="mk-seg">
            {FILTER_MODES.map((m) => (
              <button
                key={m.key}
                type="button"
                className="is-sand"
                aria-pressed={filterMode === m.key}
                onClick={() => {
                  setFilterMode(m.key);
                  setFilterPeriod(null);
                  resetPage();
                }}
              >
                {m.label}
              </button>
            ))}
          </div>
          {periodsForMode.length > 0 && (
            <div className="mk-chips mt-2.5">
              {periodsForMode.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  className="mk-chip"
                  aria-pressed={p.key === activePeriodKey}
                  onClick={() => {
                    setFilterPeriod(p.key);
                    resetPage();
                  }}
                >
                  <b>{periodLabelOf(p.key, filterMode)}</b>
                  <small>
                    {p.count} บิล · {signedBaht(p.total)}
                  </small>
                </button>
              ))}
            </div>
          )}
        </section>

        {stores.length > 1 && (
          <section className="mk-filtersec">
            <h3>ร้าน</h3>
            <div className="mk-storechips">
              <button type="button" className="mk-chip mk-chip--sm" aria-pressed={shownStoreId == null} onClick={() => selectStore(null)}>
                ทุกร้าน
              </button>
              {stores.map((s) => (
                <button key={s.id} type="button" className="mk-chip mk-chip--sm" aria-pressed={shownStoreId === s.id} onClick={() => selectStore(s.id)}>
                  {s.name}
                </button>
              ))}
            </div>
          </section>
        )}

        {!deletedMode && (
          <section className="mk-filtersec">
            <h3>สถานะอนุมัติ</h3>
            <div className="mk-storechips">
              {APPROVAL_OPTIONS.map(([value, label]) => (
                <button
                  key={label}
                  type="button"
                  className="mk-chip mk-chip--sm"
                  aria-pressed={approvalFilter === value}
                  onClick={() => setUrlParam("approval", value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>
        )}

        {view.showFulfillment && !deletedMode && typeTab !== "payment" && (
          <section className="mk-filtersec">
            <h3>ช่องทางส่ง</h3>
            <div className="mk-storechips">
              {FULFILLMENT_OPTIONS.map(([value, label]) => (
                <button
                  key={label}
                  type="button"
                  className="mk-chip mk-chip--sm"
                  aria-pressed={fulfillmentFilter === value}
                  onClick={() => setUrlParam("fulfillment", value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>
        )}

        {showPlatformFilter && (
          <section className="mk-filtersec">
            <h3>ช่องทางการขาย</h3>
            <div className="mk-storechips">
              <button
                type="button"
                className="mk-chip mk-chip--sm"
                aria-pressed={platformFilter === "all"}
                onClick={() => {
                  setPlatformFilter("all");
                  resetPage();
                }}
              >
                ทุกช่องทาง
              </button>
              {platforms.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="mk-chip mk-chip--sm"
                  aria-pressed={platformFilter === p.id}
                  onClick={() => {
                    setPlatformFilter(p.id);
                    resetPage();
                  }}
                >
                  <PlatformLogo platform={p} size={18} />
                  {p.name}
                </button>
              ))}
              <button
                type="button"
                className="mk-chip mk-chip--sm"
                aria-pressed={platformFilter === "none"}
                onClick={() => {
                  setPlatformFilter("none");
                  resetPage();
                }}
              >
                ไม่ระบุช่องทาง
              </button>
            </div>
          </section>
        )}

        {agents.length > 0 && (
          <section className="mk-filtersec">
            <h3>ผู้ออกบิล</h3>
            <div className="mk-storechips">
              <button type="button" className="mk-chip mk-chip--sm" aria-pressed={createdBy == null} onClick={() => setUrlParam("createdBy", null)}>
                ทุกคน
              </button>
              {agents.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className="mk-chip mk-chip--sm"
                  aria-pressed={createdBy === a.id}
                  onClick={() => setUrlParam("createdBy", String(a.id))}
                >
                  {personName(a)}
                  {!a.isActive && " (ปิดใช้งาน)"}
                </button>
              ))}
            </div>
          </section>
        )}

        <div className="mk-grid2 mt-6">
          <button
            type="button"
            className="mk-btn mk-btn--outline mk-btn--lg text-error!"
            disabled={activeFilters.length === 0}
            onClick={clearAllFilters}
          >
            ล้างทั้งหมด
          </button>
          <button type="button" className="mk-btn mk-btn--primary mk-btn--lg" onClick={() => setFiltersOpen(false)}>
            ดู {filtered.length.toLocaleString("en-US")} บิล
          </button>
        </div>
      </Sheet>

      {/* Export sheet */}
      <Sheet
        open={exportSheetOpen}
        onClose={() => setExportSheetOpen(false)}
        label="Export"
      >
        <div className="mk-eyebrow">EXPORT · A4 แนวตั้ง</div>
        <h2 className="mk-h2">เลือกรูปแบบเอกสาร</h2>
        <p className="num mt-0.5 mb-4 text-[14px] text-ink-muted">
          เลือกไว้ {selectedCount} บิล · {formatBaht(selectedTotal)}
        </p>
        <button
          type="button"
          className="mk-typecard [--type-100:var(--surface-sunken)] [--type-200:var(--line)] [--type-text:var(--ink)] [--type:var(--ink)]"
          onClick={() => exportTo("summary")}
        >
          <span className="mk-typecard__ic">
            <List />
          </span>
          <span className="min-w-0 flex-1">
            <b>เอกสารสรุปสินค้า</b>
            <small>
              ตารางรวมทุกบิล + สรุปน้ำหนักต่อสินค้าและยอดรวมท้ายตาราง
            </small>
          </span>
        </button>
        <button
          type="button"
          className="mk-typecard [--type-100:var(--sand-100)] [--type-200:var(--sand-200)] [--type-text:var(--ink)] [--type:var(--sand-500)]"
          onClick={() => exportTo("receipt")}
        >
          <span className="mk-typecard__ic text-ink!">
            <FileText />
          </span>
          <span className="min-w-0 flex-1">
            <b>ใบเสร็จ / ใบสำคัญจ่าย</b>
            <small>หนึ่งใบต่อหนึ่งบิล · ครึ่งบนข้อมูลบิล ครึ่งล่างสลิป</small>
          </span>
        </button>
        <button
          type="button"
          className="mk-btn mk-btn--outline mk-btn--block mk-btn--lg mt-4"
          onClick={() => setExportSheetOpen(false)}
        >
          ยกเลิก
        </button>
      </Sheet>

      {menuBill && (
        <BillActionsSheet
          bill={menuBill}
          onClose={() => setMenuBill(null)}
          onSelectMany={() => {
            setSelectMode(true);
            setExportSheetOpen(false);
            setSelected({ [menuBill.id]: menuBill });
          }}
        />
      )}

      <BillTypeSheet
        open={typeSheetOpen}
        onClose={() => setTypeSheetOpen(false)}
        onSelect={(type) => router.push(`/create?type=${type}`)}
      />
    </div>
  );
}

function BillRow({
  bill,
  selectMode,
  selected,
  onToggle,
  onMenu,
  view,
}: {
  bill: BillListItem;
  selectMode: boolean;
  selected: boolean;
  onToggle: () => void;
  onMenu: () => void;
  view: BillListViewOptions;
}) {
  const press = useLongPress(onMenu);
  const config = BILL_TYPE_CONFIG[bill.type];
  const Arrow = bill.type === "receipt" ? ArrowDown : ArrowUp;
  const className = `mk-billrow ${config.theme} ${selectMode && selected ? "is-selected" : ""}`;

  const content = (
    <>
      {selectMode ? (
        <span className="mk-check">
          <Check strokeWidth={3} />
        </span>
      ) : (
        <span className="mk-billrow__icon">
          <Arrow strokeWidth={2.2} />
        </span>
      )}
      <span className="mk-billrow__main">
        <span className="mk-billrow__badges">
          <span className="mk-badge mk-badge--type">
            {view.showType ? `${config.title} ` : ""}
            {bill.receiptNo ? `#${bill.receiptNo}` : "ยังไม่มีเลขที่"}
          </span>
          {approvalOf(bill) !== "approved" && (
            <span
              className={`mk-badge ${approvalOf(bill) === "rejected" ? "bg-error-100! text-error!" : "bg-warning-100! text-warning-700!"}`}
            >
              {APPROVAL_LABEL[approvalOf(bill)]}
            </span>
          )}
          {view.showFulfillment && bill.type === "receipt" && !bill.deletedAt && (
            <span
              className={`mk-badge ${bill.fulfillmentType ? "" : "bg-warning-100! text-warning-700!"}`}
            >
              {bill.fulfillmentType === "stock"
                ? "คลัง"
                : bill.fulfillmentType === "supplier"
                  ? `ฝากส่ง${bill.fulfillmentSupplier ? ` · ${supplierName(bill.fulfillmentSupplier)}` : ""}`
                  : "ยังไม่ระบุช่องทาง"}
            </span>
          )}
          {bill.deliveryStatus && bill.shipDate && !bill.deletedAt && (
            <span className={`mk-badge ${DELIVERY_STYLE[bill.deliveryStatus]}`}>
              {bill.deliveryStatus === "waiting"
                ? `${bill.deliveryNote ? "เลื่อนส่ง" : "ส่ง"} ${dayShort(bill.shipDate)}`
                : DELIVERY_LABEL[bill.deliveryStatus]}
            </span>
          )}
          {bill.deletedAt && (
            <span className="mk-badge bg-error-100! text-error!">
              ยกเลิก{bill.deletedBy ? ` · ${personName(bill.deletedBy)}` : ""}
            </span>
          )}
          {!bill.hasSlip && (
            <span className="mk-badge mk-badge--noslip">
              <Paperclip />
              ยังไม่มีสลิป
            </span>
          )}
        </span>
        <span className="mk-billrow__name flex items-center gap-1.5">
          {view.showPlatform && bill.platformType && (
            <PlatformLogo platform={bill.platformType} size={20} />
          )}
          <span className="min-w-0 truncate">
            {bill.customerCompanyName ? bill.customerShopBranch || bill.customerCompanyName : bill.customerName}
          </span>
        </span>
        <span className="mk-billrow__addr block">
          {view.showStore && bill.storeName ? `${bill.storeName} · ` : ""}
          {view.showCreator && bill.createdBy
            ? `${personName(bill.createdBy)} · `
            : ""}
          {bill.customerAddress}

        </span>
      </span>
      <span className="mk-billrow__right">
        <span className="mk-billrow__amt block">
          {bill.type === "payment" ? "−" : ""}
          {formatBaht(bill.total)}
        </span>
        <span className="mk-billrow__meta block">
          {timeOf(bill.createdAt)} · {bill.itemCount} รายการ
        </span>
      </span>
      {!selectMode && <ChevronRight className="mk-billrow__chev" />}
    </>
  );

  return selectMode ? (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={selected}
      className={className}
    >
      {content}
    </button>
  ) : (
    <Link href={`/bills/${bill.id}`} className={`${className} select-none [-webkit-touch-callout:none]`} {...press}>
      {content}
    </Link>
  );
}

// Long press (about half a second, finger kept still) or right click opens
// the row's quick actions instead of following the link.
const LONG_PRESS_MS = 500;
const MOVE_TOLERANCE = 10;

function useLongPress(onLongPress: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);

  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
  };

  return {
    onPointerDown(e: React.PointerEvent) {
      if (e.button !== 0) return;
      fired.current = false;
      start.current = { x: e.clientX, y: e.clientY };
      timer.current = setTimeout(() => {
        fired.current = true;
        timer.current = null;
        navigator.vibrate?.(10);
        onLongPress();
      }, LONG_PRESS_MS);
    },
    onPointerMove(e: React.PointerEvent) {
      const s = start.current;
      if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > MOVE_TOLERANCE) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onClick(e: React.MouseEvent) {
      // The press already opened the menu: don't also open the bill.
      if (fired.current) {
        e.preventDefault();
        fired.current = false;
      }
    },
    onContextMenu(e: React.MouseEvent) {
      e.preventDefault();
      cancel();
      fired.current = false;
      onLongPress();
    },
  };
}
