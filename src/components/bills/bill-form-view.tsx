"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  CircleAlert,
  Plus,
  RefreshCw,
  Trash2,
  TriangleAlert,
  Upload,
} from "lucide-react";
import {
  AddressChoices,
  CompanyFields,
  CustomerTypeChips,
  ShipFields,
} from "@/components/bills/bill-party-fields";
import {
  emptyParty,
  partyFromBill,
  partyPayload,
  partyServerError,
  validateParty,
  type PartyErrors,
  type PartyForm,
} from "@/lib/bill-party";
import {
  ApiError,
  addSlip,
  createBill,
  MAX_SLIPS_PER_BILL,
  updateBill,
  type BillItemInput,
} from "@/lib/api/bills";
import {
  getCustomerAddresses,
  createCustomerShipAddress,
  deleteCustomerShipAddress,
  getCustomerShipAddresses,
  type ShipOption,
  getCustomerPhones,
  searchCustomers,
  type CustomerAddressItem,
  type CustomerListItem,
  type CustomerPhoneItem,
} from "@/lib/api/customers";
import {
  COMMON_UNITS,
  MAX_UNIT_LENGTH,
  normalizeProductName,
  productsForBillType,
  unitOptions,
  type ProductListItem,
} from "@/lib/api/products";
import ProductCombobox from "@/components/bills/product-combobox";
import UnitPicker from "@/components/bills/unit-picker";
import PlatformPicker from "@/components/bills/platform-picker";
import { getLastPrices } from "@/lib/api/stores";
import {
  formatBaht,
  formatQuantity,
  priceFieldLabel,
  quantityFieldLabel,
  toDatetimeLocalValue,
} from "@/lib/format";
import { subtotalBaht, toNumber, totalBaht } from "@/lib/money";
import { useToast } from "@/components/toast-provider";
import { BILL_TYPE_CONFIG, type BillType } from "@/lib/bill-type";
import type { Bill, PlatformType, Store } from "@/lib/types";
import { supplierName, type StockBalance, type Supplier } from "@/lib/api/stock";
import { currentPeriod, settleKeyLabel, shiftPeriod } from "@/lib/period";
import type { PaymentPrefill } from "@/lib/supplier-payment";
import CustomerAvatar from "@/components/customers/customer-avatar";
import { ConfirmLeave } from "@/components/ui/overlay";
import ShipDateField, { chosenShipDate, useShipProposals } from "@/components/delivery/ship-date-field";

const BOTTLE_UNIT = "ขวด";

interface FormItem {
  key: string;
  productId: number | null;
  // Payment bills only: what's typed in the item-name box (with no
  // productId it's a new item, saved by the backend), and the unit the
  // item is billed in — prefilled from a picked product, always editable.
  typedName: string;
  unit: string;
  quantity: string;
  price: string;
}

interface FormErrors extends PartyErrors {
  storeId?: string;
  customerName?: string;
  customerAddress?: string;
  customerId?: string;
  platformTypeId?: string;
  fulfillment?: string;
  settlesPeriod?: string;
  discount?: string;
  shippingFee?: string;
  note?: string;
  itemsList?: string;
  items: Record<
    string,
    { quantity?: string; price?: string; productId?: string; unit?: string }
  >;
}

function sanitizeNumberInput(raw: string): string {
  return raw.replace(/[^0-9.]/g, "");
}

function emptyErrors(): FormErrors {
  return { items: {} };
}

function hasErrors(errors: FormErrors): boolean {
  return (
    !!errors.storeId ||
    !!errors.customerName ||
    !!errors.customerAddress ||
    !!errors.customerId ||
    !!errors.platformTypeId ||
    !!errors.fulfillment ||
    !!errors.settlesPeriod ||
    !!errors.discount ||
    !!errors.shippingFee ||
    !!errors.itemsList ||
    !!errors.companyName ||
    !!errors.taxId ||
    !!errors.shipAddress ||
    Object.keys(errors.items).length > 0
  );
}

// A slip picked in the create form — uploaded right after the bill is
// created (slips attach to an existing bill).
interface PendingSlip {
  key: string;
  file: File;
  previewUrl: string;
}

let slipKeySeq = 0;

// Rows added after load take keys from this counter. The rows the form
// starts with get fixed keys instead ("init0", …): the counter lives once
// per JS runtime, so the server render and the browser's hydration would
// otherwise number them differently and the row ids (item-iN-…) wouldn't
// match — a hydration warning.
let itemKeySeq = 0;
function createFormItem(key?: string): FormItem {
  return {
    key: key ?? `i${itemKeySeq++}`,
    productId: null,
    typedName: "",
    unit: COMMON_UNITS[0],
    quantity: "",
    price: "",
  };
}

// Maps the backend's "items[N].field" validation errors back onto the form
// row at that same array position — POST/PUT always sends items in this
// exact order, so the index lines up.
function applyServerFieldErrors(
  fieldErrors: { field: string; tag: string }[],
  items: FormItem[],
): FormErrors {
  const next = emptyErrors();
  for (const err of fieldErrors) {
    const itemMatch = /^items\[(\d+)]\.(\w+)$/.exec(err.field);
    if (itemMatch) {
      const idx = Number(itemMatch[1]);
      const item = items[idx];
      if (!item) continue;
      next.items[item.key] = {
        ...next.items[item.key],
        [itemMatch[2]]: "ค่านี้ไม่ถูกต้อง",
      };
      continue;
    }
    if (err.field === "items") {
      next.itemsList = "ต้องมีสินค้าอย่างน้อย 1 รายการ";
    } else if (err.field === "discount") {
      next.discount = "ส่วนลดต้องไม่ติดลบ";
    } else if (err.field === "shippingFee") {
      next.shippingFee = "ค่าส่งต้องไม่ติดลบ";
    } else if (err.field === "customerId") {
      next.customerId = "ไม่พบลูกค้ารายนี้";
    } else if (err.field === "platformTypeId") {
      next.platformTypeId = "ช่องทางนี้ใช้ไม่ได้ เลือกใหม่อีกครั้ง";
    } else if (err.field === "fulfillmentType" || err.field === "fulfillmentSupplierId") {
      next.fulfillment = "เลือกช่องทางส่งให้ถูกต้อง";
    } else if (err.field === "shipDate") {
      next.fulfillment = "วันส่งต้องเป็นวันนี้หรือหลังจากนี้";
    } else if (err.field === "settlesSupplierPeriod") {
      next.settlesPeriod = "ผูกเดือนได้เฉพาะบิลจ่ายเงินให้ผู้รับฝากส่ง";
    } else if (err.field === "note") {
      next.note = "หมายเหตุยาวเกิน 500 ตัวอักษร";
    } else {
      const party = partyServerError(err.field);
      if (party) next[party[0]] = party[1];
    }
  }
  return next;
}

// Scroll to and focus the first field that failed (spec §7 #4).
function focusFirstError() {
  requestAnimationFrame(() => {
    const field = document.querySelector<HTMLElement>(".has-error");
    if (!field) return;
    field.scrollIntoView({ block: "center", behavior: "smooth" });
    field
      .querySelector<HTMLElement>("input, select, textarea")
      ?.focus({ preventScroll: true });
  });
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div className="mk-err">
      <CircleAlert />
      {message}
    </div>
  );
}

export default function BillFormView({
  type,
  stores,
  products,
  platforms = [],
  editingBill,
  lockStore = false,
  lockPlatform = false,
  fulfillment,
  prefill,
}: {
  type: BillType;
  stores: Store[];
  products: ProductListItem[];
  platforms?: PlatformType[];
  editingBill?: Bill;
  // Agents: the server issues the bill for their own store and decides the
  // platform, so neither field is shown or sent.
  lockStore?: boolean;
  lockPlatform?: boolean;
  // Admins only (bill.fulfillment:update): the suppliers to ship with and
  // the warehouse balances, for the channel picker (receipt bills) and the
  // supplier-month link (payment bills). Absent = not shown, not sent.
  fulfillment?: { suppliers: Supplier[]; stock: StockBalance[] };
  // Create only: a payment bill started from a supplier statement.
  prefill?: PaymentPrefill;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const isEditing = !!editingBill;
  const config = BILL_TYPE_CONFIG[type];

  const productById = new Map(products.map((p) => [p.id, p]));
  // Receipt bills pick from the coconut catalog only; payment bills type
  // the item name (suggested from every product) — see ProductCombobox.
  const isPayment = type === "payment";
  const listProducts = productsForBillType(products, type);
  const units = unitOptions(listProducts);
  // The edited bill's own platform stays pickable even if it has since been
  // hidden from GET /platform-types.
  const platformOptions = lockPlatform
    ? []
    : editingBill?.platformType &&
        !platforms.some((p) => p.id === editingBill.platformType!.id)
      ? [...platforms, editingBill.platformType]
      : platforms;

  const [storeId, setStoreId] = useState<number | null>(
    editingBill?.storeId ?? null,
  );
  // Create only — prefilled with "now" so the common case needs no input,
  // but editable for entering a bill that actually happened earlier.
  // Edit doesn't touch createdAt at all (not sent in that payload branch).
  const [createdAt, setCreatedAt] = useState(() =>
    toDatetimeLocalValue(new Date()),
  );
  // Fulfillment channel of a receipt bill: "stock", "supplier:<id>" or ""
  // (not chosen yet — required before saving).
  // New receipt bills by an admin (approved right away) also get their ship
  // date here; an existing bill's date is changed from its detail page.
  const [pickedDate, setPickedDate] = useState("");
  const proposals = useShipProposals(!!fulfillment && !editingBill && type === "receipt");
  const [channel, setChannel] = useState<string>(() => {
    if (editingBill?.fulfillmentType === "stock") return "stock";
    if (editingBill?.fulfillmentType === "supplier" && editingBill.fulfillmentSupplier)
      return `supplier:${editingBill.fulfillmentSupplier.id}`;
    return "";
  });
  // Payment bill to a supplier: the statement it pays — a month
  // ("YYYY-MM") or a date range ("YYYY-MM-DD..YYYY-MM-DD") — or "".
  const [settlesPeriod, setSettlesPeriod] = useState<string>(
    editingBill?.settlesSupplierPeriod ?? prefill?.settlesPeriod ?? "",
  );
  const [customerId, setCustomerId] = useState<number | undefined>(
    editingBill?.customerId ?? prefill?.customerId,
  );
  const [note, setNote] = useState(editingBill?.note ?? prefill?.note ?? "");
  // Optional counterparty extras — prefilled from the picked customer.
  const [shopBranch, setShopBranch] = useState(editingBill?.customerShopBranch ?? prefill?.shopBranch ?? "");
  const [phone2, setPhone2] = useState(editingBill?.customerPhone2 ?? prefill?.phone2 ?? "");
  const [customerNote, setCustomerNote] = useState(editingBill?.customerNote ?? prefill?.customerNote ?? "");
  // Receipt bills: general or company customer (tax ID, ship-to).
  const [party, setParty] = useState<PartyForm>(() => (editingBill ? partyFromBill(editingBill) : emptyParty()));
  const [shipOptions, setShipOptions] = useState<ShipOption[]>([]);
  const company = !isPayment && party.company;
  // Receipt bills only — optional sales platform.
  const [platformTypeId, setPlatformTypeId] = useState<number | null>(
    editingBill?.platformTypeId ?? null,
  );
  const [lastPrices, setLastPrices] = useState<Map<number, string>>(new Map());
  const [autoFilled, setAutoFilled] = useState(false);
  const [items, setItems] = useState<FormItem[]>(() =>
    editingBill
      ? editingBill.items.map((it, idx) => ({
          key: `init${idx}`,
          productId: it.productId,
          typedName: it.productName,
          unit: it.unit,
          quantity: it.quantity,
          price: it.price,
        }))
      : prefill && prefill.items.length > 0
        ? prefill.items.map((it, idx) => ({
            key: `init${idx}`,
            productId: it.productId,
            typedName: it.productName,
            unit: it.unit,
            quantity: it.quantity,
            price: "",
          }))
        : [createFormItem("init0")],
  );
  const [customerName, setCustomerName] = useState(
    editingBill?.customerName ?? prefill?.customerName ?? "",
  );
  const [customerAddress, setCustomerAddress] = useState(
    editingBill?.customerAddress ?? prefill?.customerAddress ?? "",
  );
  const [customerPhone, setCustomerPhone] = useState(
    editingBill?.customerPhone ?? prefill?.customerPhone ?? "",
  );
  const [discount, setDiscount] = useState(editingBill?.discount ?? "");
  const [shippingFee, setShippingFee] = useState(
    editingBill?.shippingFee ?? prefill?.shippingFee ?? "",
  );
  const [pendingSlips, setPendingSlips] = useState<PendingSlip[]>([]);
  const pendingSlipsRef = useRef<PendingSlip[]>([]);
  const [errors, setErrors] = useState<FormErrors>(emptyErrors());
  const [submitting, setSubmitting] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);

  const [customerSuggestions, setCustomerSuggestions] = useState<
    CustomerListItem[]
  >([]);
  const [showCustomerSuggestions, setShowCustomerSuggestions] = useState(false);
  const [addressOptions, setAddressOptions] = useState<CustomerAddressItem[]>(
    [],
  );
  const [phoneOptions, setPhoneOptions] = useState<CustomerPhoneItem[]>([]);
  const nameBlurTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  // Debounced customer-name search.
  useEffect(() => {
    const query = customerName.trim();
    if (!query || !showCustomerSuggestions) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      searchCustomers(query)
        .then((data) => {
          if (!cancelled) setCustomerSuggestions(data);
        })
        .catch(() => {
          if (!cancelled) setCustomerSuggestions([]);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [customerName, showCustomerSuggestions]);

  // Prefill prices from this store's last-used prices for this bill type —
  // fetched whenever the store changes, applied only when the user picks a
  // product (see handleItemProductChange), never overwriting what's typed.
  // No store selected yet -> nothing to fetch; handleItemProductChange also
  // guards on storeId so a stale map from a previous store is never used.
  useEffect(() => {
    // A locked store is resolved by the server (storeId 0 = "mine").
    if (storeId == null && !lockStore) return;
    let cancelled = false;
    getLastPrices(storeId ?? 0, type)
      .then((rows) => {
        if (!cancelled) {
          setLastPrices(new Map(rows.map((r) => [r.productId, r.price])));
        }
      })
      .catch(() => {
        if (!cancelled) setLastPrices(new Map());
      });
    return () => {
      cancelled = true;
    };
  }, [storeId, type, lockStore]);

  // Revoke whatever previews are still picked when the form unmounts —
  // removing one revokes its own (see removePendingSlip).
  useEffect(() => {
    pendingSlipsRef.current = pendingSlips;
  }, [pendingSlips]);
  useEffect(
    () => () =>
      pendingSlipsRef.current.forEach((s) => URL.revokeObjectURL(s.previewUrl)),
    [],
  );

  useEffect(() => () => clearTimeout(nameBlurTimer.current), []);

  // Warn on browser/back navigation away from unsaved work — the in-app
  // "ยกเลิก" button below handles the same confirm for its own click.
  useEffect(() => {
    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (dirty) e.preventDefault();
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  function clearError(key: keyof Omit<FormErrors, "items">) {
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  }

  function clearItemError(
    itemKey: string,
    field: "productId" | "quantity" | "price" | "unit",
  ) {
    setErrors((prev) => {
      const row = prev.items[itemKey];
      if (!row?.[field]) return prev;
      const nextRow = { ...row, [field]: undefined };
      const nextItems = { ...prev.items };
      if (
        !nextRow.productId &&
        !nextRow.quantity &&
        !nextRow.price &&
        !nextRow.unit
      )
        delete nextItems[itemKey];
      else nextItems[itemKey] = nextRow;
      return { ...prev, items: nextItems };
    });
  }

  function handleStoreChange(value: string) {
    setDirty(true);
    setStoreId(value ? Number(value) : null);
    clearError("storeId");
  }

  function changeParty(next: Partial<PartyForm>, field?: keyof PartyErrors) {
    setDirty(true);
    setParty((p) => ({ ...p, ...next }));
    if (field) clearError(field);
    if (next.company === false) {
      clearError("companyName");
      clearError("taxId");
      clearError("shipAddress");
    }
  }

  // Editing: offer the customer's saved addresses (and ship-to addresses for
  // a company bill) without touching the bill's own values.
  useEffect(() => {
    const id = editingBill?.customerId;
    if (!id) return;
    getCustomerAddresses(id).then(setAddressOptions).catch(() => {});
    if (editingBill.customerTaxId && editingBill.type !== "payment") {
      getCustomerShipAddresses(id).then(setShipOptions).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveShipAddress(id: number, address: string) {
    try {
      const row = await createCustomerShipAddress(id, address);
      setShipOptions((list) => [row, ...list.filter((o) => o.id !== row.id)]);
      changeParty({ shipAddress: row.address }, "shipAddress");
      showToast("บันทึกที่อยู่แล้ว");
    } catch {
      showToast("บันทึกที่อยู่ไม่สำเร็จ", "error");
    }
  }

  async function removeShipAddress(id: number, addressId: number) {
    try {
      await deleteCustomerShipAddress(id, addressId);
      setShipOptions((list) => list.filter((o) => o.id !== addressId));
      showToast("ลบที่อยู่แล้ว");
    } catch {
      showToast("ลบที่อยู่ไม่สำเร็จ", "error");
    }
  }

  function handleCustomerNameChange(value: string) {
    setDirty(true);
    setCustomerName(value);
    setCustomerId(undefined);
    setShowCustomerSuggestions(!!value.trim());
    clearError("customerName");
    clearError("customerId");
  }

  async function handleSelectCustomer(customer: CustomerListItem) {
    setDirty(true);
    setCustomerName(customer.name);
    setCustomerId(customer.id);
    setShopBranch(customer.shopBranch ?? "");
    setPhone2(customer.phone2 ?? "");
    setCustomerNote(customer.note ?? "");
    setParty(
      customer.taxId
        ? { company: true, companyName: customer.companyName ?? "", taxId: customer.taxId, shipSame: true, shipAddress: "" }
        : emptyParty(),
    );
    setShipOptions([]);
    if (customer.taxId && !isPayment) {
      getCustomerShipAddresses(customer.id).then(setShipOptions).catch(() => {});
    }
    setShowCustomerSuggestions(false);
    setCustomerSuggestions([]);
    setAddressOptions([]);
    setPhoneOptions([]);
    try {
      const [addresses, phones] = await Promise.all([
        getCustomerAddresses(customer.id),
        getCustomerPhones(customer.id),
      ]);
      setAddressOptions(addresses);
      setPhoneOptions(phones);
      // Backend orders default-first, so [0] is the default to prefill.
      if (addresses.length > 0) {
        setCustomerAddress(addresses[0].address);
        clearError("customerAddress");
      }
      if (phones.length > 0) setCustomerPhone(phones[0].phone);
    } catch {
      // Address/phone stay editable manually either way.
    }
  }

  function addPendingSlips(files: FileList | null) {
    if (!files || files.length === 0) return;
    const room = MAX_SLIPS_PER_BILL - pendingSlips.length;
    const picked = Array.from(files).slice(0, room);
    if (files.length > room) {
      showToast(`แนบสลิปได้สูงสุด ${MAX_SLIPS_PER_BILL} รูปต่อบิล`, "error");
    }
    if (picked.length === 0) return;
    setDirty(true);
    setPendingSlips((prev) => [
      ...prev,
      ...picked.map((file) => ({
        key: `s${slipKeySeq++}`,
        file,
        previewUrl: URL.createObjectURL(file),
      })),
    ]);
  }

  function removePendingSlip(key: string) {
    setDirty(true);
    const slip = pendingSlips.find((s) => s.key === key);
    if (slip) URL.revokeObjectURL(slip.previewUrl);
    setPendingSlips((prev) => prev.filter((s) => s.key !== key));
  }

  function handleItemProductChange(key: string, productId: number | null) {
    setDirty(true);
    clearItemError(key, "productId");
    // Prefill price only when the row doesn't already have one typed.
    const row = items.find((it) => it.key === key);
    const lastPrice =
      row && productId != null && (storeId != null || lockStore) && !row.price
        ? lastPrices.get(productId)
        : undefined;
    if (lastPrice) setAutoFilled(true);
    setItems((prev) =>
      prev.map((it) =>
        it.key === key
          ? {
              ...it,
              productId,
              price: lastPrice ?? it.price,
              // Payment bills start a picked product in the unit it was last
              // billed in; the user can still change it for this bill.
              unit:
                isPayment && productId != null
                  ? (productById.get(productId)?.unit ?? it.unit)
                  : it.unit,
            }
          : it,
      ),
    );
  }
  // Payment bills: typing an existing product's exact name links the row to
  // it (same as picking it); anything else is a new item.
  function handleItemNameType(key: string, text: string) {
    const name = normalizeProductName(text).toLowerCase();
    const match = name
      ? listProducts.find((p) => p.name.toLowerCase() === name)
      : undefined;
    setItems((prev) =>
      prev.map((it) => (it.key === key ? { ...it, typedName: text } : it)),
    );
    const row = items.find((it) => it.key === key);
    if ((match?.id ?? null) !== row?.productId) {
      handleItemProductChange(key, match?.id ?? null);
    } else {
      setDirty(true);
      clearItemError(key, "productId");
    }
  }
  function handleItemNamePick(key: string, product: ProductListItem) {
    setItems((prev) =>
      prev.map((it) =>
        it.key === key ? { ...it, typedName: product.name } : it,
      ),
    );
    handleItemProductChange(key, product.id);
  }
  function updateItemUnit(key: string, unit: string) {
    setDirty(true);
    clearItemError(key, "unit");
    clearItemError(key, "quantity");
    setItems((prev) =>
      prev.map((it) => (it.key === key ? { ...it, unit } : it)),
    );
  }
  function updateItemQuantity(key: string, raw: string) {
    setDirty(true);
    clearItemError(key, "quantity");
    const quantity = sanitizeNumberInput(raw);
    setItems((prev) =>
      prev.map((it) => (it.key === key ? { ...it, quantity } : it)),
    );
  }
  function updateItemPrice(key: string, raw: string) {
    setDirty(true);
    clearItemError(key, "price");
    const price = sanitizeNumberInput(raw);
    setItems((prev) =>
      prev.map((it) => (it.key === key ? { ...it, price } : it)),
    );
  }
  function addItem() {
    setDirty(true);
    clearError("itemsList");
    setItems((prev) => [...prev, createFormItem()]);
  }
  function removeItem(key: string) {
    setDirty(true);
    setItems((prev) => prev.filter((it) => it.key !== key));
  }

  const itemsComputed = items.map((it) => {
    const product =
      it.productId != null ? productById.get(it.productId) : undefined;
    const isNew =
      isPayment && !product && normalizeProductName(it.typedName) !== "";
    const unit = isPayment
      ? normalizeProductName(it.unit)
      : (product?.unit ?? "กก.");
    const subtotal = subtotalBaht(it.quantity, it.price);
    return { ...it, product, isNew, unit, subtotal };
  });
  // Kilograms of coconut meat this bill takes, per product — compared with
  // the warehouse when the channel is คลัง. On an edit of a bill that
  // already came from stock, its own kilograms are counted back first.
  const stockWarnings = (() => {
    if (!fulfillment || isPayment || channel !== "stock") return [];
    const need = new Map<number, number>();
    for (const it of itemsComputed) {
      if (it.product?.reportGroup !== "coconut_meat") continue;
      need.set(it.product.id, (need.get(it.product.id) ?? 0) + toNumber(it.quantity));
    }
    const ownBack = new Map<number, number>();
    if (editingBill?.fulfillmentType === "stock") {
      for (const it of editingBill.items)
        ownBack.set(it.productId, (ownBack.get(it.productId) ?? 0) + toNumber(it.quantity));
    }
    const out: { name: string; have: number; need: number }[] = [];
    for (const [productId, kg] of need) {
      const row = fulfillment.stock.find((s) => s.productId === productId);
      const have = toNumber(row?.balanceKg) + (ownBack.get(productId) ?? 0);
      if (kg > have) out.push({ name: row?.productName ?? productById.get(productId)?.name ?? "", have, need: kg });
    }
    return out;
  })();
  const isSupplierCustomer =
    !!fulfillment && customerId != null && fulfillment.suppliers.some((s) => s.id === customerId);
  // Months a payment can be linked to: this month and the five before,
  // plus whatever the bill already carries.
  const periodOptions = (() => {
    const list = Array.from({ length: 6 }, (_, i) => shiftPeriod(currentPeriod(), -i));
    if (settlesPeriod && !list.includes(settlesPeriod)) list.push(settlesPeriod);
    return list;
  })();

  const subtotalCentsList = itemsComputed.map((it) =>
    Math.round(it.subtotal * 100),
  );
  const itemsSubtotal = itemsComputed.reduce((a, it) => a + it.subtotal, 0);
  const netTotal = totalBaht(subtotalCentsList, discount, shippingFee);

  function validate(): FormErrors {
    const next = emptyErrors();
    if (storeId == null && !lockStore) next.storeId = "เลือกร้านก่อน";
    if (fulfillment && !isPayment && !channel) next.fulfillment = "เลือกช่องทางส่ง";
    if (!customerName.trim())
      next.customerName = `กรอกชื่อ${config.partyLabel}`;
    if (!customerAddress.trim())
      next.customerAddress = `กรอกที่อยู่${config.partyLabel}`;
    if (!isPayment) Object.assign(next, validateParty(party));
    if (items.length === 0) next.itemsList = "ต้องมีสินค้าอย่างน้อย 1 รายการ";
    if (toNumber(discount) < 0) next.discount = "ส่วนลดต้องไม่ติดลบ";
    if (toNumber(shippingFee) < 0) next.shippingFee = "ค่าส่งต้องไม่ติดลบ";
    itemsComputed.forEach((it) => {
      const rowErr: FormErrors["items"][string] = {};
      if (!it.productId && !it.isNew) {
        rowErr.productId = isPayment
          ? "กรอกชื่อรายการ"
          : "เลือกสินค้าของรายการนี้";
      }
      if (isPayment && !it.unit) rowErr.unit = "ใส่หน่วย";
      else if (isPayment && it.unit.length > MAX_UNIT_LENGTH)
        rowErr.unit = `หน่วยยาวได้ไม่เกิน ${MAX_UNIT_LENGTH} ตัวอักษร`;
      if (!(toNumber(it.quantity) > 0)) {
        rowErr.quantity = "จำนวนต้องมากกว่า 0";
      } else if (
        it.unit === BOTTLE_UNIT &&
        !Number.isInteger(toNumber(it.quantity))
      ) {
        rowErr.quantity = "ขวดต้องเป็นจำนวนเต็ม";
      }
      if (!(toNumber(it.price) > 0)) rowErr.price = "ราคาต้องมากกว่า 0";
      if (Object.keys(rowErr).length > 0) next.items[it.key] = rowErr;
    });
    return next;
  }

  function leave() {
    setConfirmLeaveOpen(false);
    if (editingBill) {
      // Cancelling edit pops the edit page off the history. Pushing the
      // detail page instead leaves "edit" behind it, so the detail's own
      // back button lands on the edit form again instead of the bill list.
      // A page opened straight from a link has nothing behind it.
      if (window.history.length > 1) router.back();
      else router.push(`/bills/${editingBill.id}`);
    } else router.push("/");
  }

  function handleCancel() {
    if (dirty) {
      setConfirmLeaveOpen(true);
      return;
    }
    leave();
  }

  async function handleSubmit() {
    const nextErrors = validate();
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) {
      showToast("กรอกข้อมูลให้ครบก่อนบันทึก", "error");
      focusFirstError();
      return;
    }

    // A new typed-in item goes as productId 0 + its name; the backend
    // matches or creates the product. Payment bills send every item's unit
    // (the backend bills in it); receipt bills use the product's own.
    const itemInputs: BillItemInput[] = itemsComputed.map((it) => ({
      ...(it.product
        ? { productId: it.product.id }
        : { productId: 0, productName: normalizeProductName(it.typedName) }),
      ...(isPayment ? { unit: it.unit } : {}),
      quantity: it.quantity,
      price: it.price,
    }));

    const payload = {
      type,
      // Locked: the server fills in the user's own store.
      storeId: storeId ?? 0,
      customerId,
      customerName: customerName.trim(),
      customerAddress: customerAddress.trim(),
      customerPhone: customerPhone.trim(),
      customerShopBranch: shopBranch.trim(),
      customerPhone2: phone2.trim(),
      customerNote: customerNote.trim(),
      ...partyPayload(party, isPayment),
      discount: discount || "0",
      shippingFee: shippingFee || "0",
      items: itemInputs,
      note: note.trim(),
      // Receipt bills only. null on edit clears it.
      ...(isPayment || lockPlatform ? {} : { platformTypeId }),
      // Admins only. Receipt: the channel; payment: the supplier month
      // ("" clears the link; dropped server-side unless the payee is a
      // supplier, which the field below only offers for).
      ...(fulfillment && !isPayment
        ? {
            ...(channel === "stock"
              ? { fulfillmentType: "stock" as const }
              : { fulfillmentType: "supplier" as const, fulfillmentSupplierId: Number(channel.split(":")[1]) }),
            ...(editingBill
              ? {}
              : { shipDate: chosenShipDate(proposals, channel === "stock" ? "stock" : "supplier", pickedDate) }),
          }
        : {}),
      ...(fulfillment && isPayment
        ? { settlesSupplierPeriod: isSupplierCustomer ? settlesPeriod : "" }
        : {}),
      // Edit never sends this — the backend ignores it on PUT anyway, but
      // omitting it here makes that explicit. An emptied/invalid picker
      // just falls back to the backend's own "now" default rather than
      // sending a bad date.
      ...(!editingBill &&
      createdAt &&
      !Number.isNaN(new Date(createdAt).getTime())
        ? { createdAt: new Date(createdAt).toISOString() }
        : {}),
    };

    setSubmitting(true);
    try {
      let bill: Bill;
      if (editingBill) {
        bill = await updateBill(editingBill.id, payload);
        setDirty(false);
        showToast(
          editingBill.approvalStatus === "returned" && bill.approvalStatus === "pending"
            ? "แก้ไขแล้ว ส่งให้ผู้ดูแลอนุมัติอีกครั้ง"
            : "แก้ไขบิลเรียบร้อย",
        );
        if (window.history.length > 1) {
          // Pop the edit page instead of pushing the detail page on top of
          // it, so the detail's back button reaches the list rather than
          // the edit form. Back restores the detail page from the router
          // cache, so refresh it once we're there to show the saved values.
          window.addEventListener("popstate", () => router.refresh(), {
            once: true,
          });
          router.back();
        } else {
          router.push(`/bills/${bill.id}`);
        }
      } else {
        bill = await createBill(payload);
        setDirty(false);
        // One request per slip, in the order picked. A failed one doesn't
        // stop the rest — the bill exists either way, and the missing
        // slips can be attached again from its detail page.
        let failedSlips = 0;
        for (const slip of pendingSlips) {
          try {
            await addSlip(bill.id, slip.file);
          } catch {
            failedSlips++;
          }
        }
        if (failedSlips > 0) {
          showToast(
            `สร้างบิลแล้ว แต่แนบสลิปไม่สำเร็จ ${failedSlips} รูป`,
            "error",
          );
          router.push(`/bills/${bill.id}`);
          return;
        }
        showToast(
          bill.receiptNo
            ? `บันทึกบิล ${bill.receiptNo} แล้ว`
            : "ส่งบิลให้ผู้ดูแลอนุมัติแล้ว",
        );
        router.push(`/bills/${bill.id}`);
      }
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors.length > 0) {
        setErrors(applyServerFieldErrors(err.fieldErrors, items));
        showToast("กรอกข้อมูลไม่ถูกต้อง ตรวจสอบแต่ละแถว", "error");
        focusFirstError();
      } else {
        showToast(
          err instanceof Error ? err.message : "บันทึกบิลไม่สำเร็จ",
          "error",
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  const storeName =
    stores.find((s) => s.id === storeId)?.name ?? editingBill?.storeName ?? "";
  const submitLabel = submitting
    ? "กำลังบันทึก…"
    : isEditing
      ? config.editSubmitLabel
      : config.submitLabel;
  const fieldClass = (err?: string) => `mk-field ${err ? "has-error" : ""}`;

  return (
    <div className={`flex flex-1 flex-col ${config.theme}`}>
      <div className="mk-topbar">
        <button type="button" className="mk-back" onClick={handleCancel}>
          <ChevronLeft />
          ยกเลิก
        </button>
        <span className="mk-badge mk-badge--type mr-2">{config.title}</span>
      </div>

      <div className="px-4 pb-6">
        <div className="mk-eyebrow text-(--type-text)!">
          {isEditing ? `แก้ไข${config.title}` : config.createTitle}
        </div>
        <h1 className="mk-h1">{isEditing ? "แก้ไขบิล" : config.title}</h1>
        <p className="mk-caption mt-1 mb-5 text-[13px]!">
          เลขเล่มและเลขที่ ระบบออกให้อัตโนมัติ — กรอกราคาต่อหน่วยเองทุกรายการ
        </p>

        {/* Store (+ created-at on create). Skipped when nothing would be in
            it: editing a bill whose store and platform are locked (agents). */}
        {(!isEditing || !lockStore || (!isPayment && platformOptions.length > 0)) && (
        <div className="mk-card mk-card__pad">
          {!isEditing && (
            <div className="mk-field">
              <label className="mk-label" htmlFor="bill-created-at">
                เวลาที่สร้างบิล <span className="opt">(ไม่บังคับ)</span>
              </label>
              <input
                id="bill-created-at"
                type="datetime-local"
                value={createdAt}
                onChange={(e) => {
                  setDirty(true);
                  setCreatedAt(e.target.value);
                }}
                className="mk-input num"
              />
              <div className="mk-help">
                ค่าเริ่มต้นคือเวลาปัจจุบัน — แก้ไขได้ถ้ากรอกบิลย้อนหลัง
              </div>
            </div>
          )}

          {!lockStore && (
          <div className={fieldClass(errors.storeId)}>
            <label className="mk-label" htmlFor="bill-store">
              ร้าน <span className="req">*</span>
            </label>
            {isEditing ? (
              // Store and type can't change after issue (the server rejects
              // it), so edit shows the store read-only (spec §7 #5).
              <>
                <input
                  id="bill-store"
                  className="mk-input"
                  readOnly
                  value={storeName}
                />
                <div className="mk-help">
                  ร้านและประเภทบิลแก้ไขไม่ได้หลังออกบิล
                </div>
              </>
            ) : (
              <>
                <select
                  id="bill-store"
                  value={storeId ?? ""}
                  onChange={(e) => handleStoreChange(e.target.value)}
                  className="mk-input"
                >
                  <option value="">— เลือกร้าน —</option>
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <div className="mk-help">
                  เลือกร้านเพื่อดึงราคาที่เคยใช้ล่าสุดของร้านนี้มาเติมให้
                  (แก้ไขได้)
                </div>
              </>
            )}
            <FieldError message={errors.storeId} />
          </div>
          )}

          {!isPayment && platformOptions.length > 0 && (
            <div className={fieldClass(errors.platformTypeId)}>
              <span className="mk-label" id="bill-platform-label">
                ช่องทางการขาย <span className="opt">(ไม่บังคับ)</span>
              </span>
              <PlatformPicker
                platforms={platformOptions}
                value={platformTypeId}
                onChange={(id) => {
                  setDirty(true);
                  setPlatformTypeId(id);
                  clearError("platformTypeId");
                }}
              />
              <div className="mk-help">แตะอีกครั้งเพื่อยกเลิกการเลือก</div>
              <FieldError message={errors.platformTypeId} />
            </div>
          )}
        </div>
        )}

        {fulfillment && !isPayment && (
          <div className={`mk-card mk-card__pad mt-3 ${errors.fulfillment ? "has-error" : ""}`}>
            <span className="mk-label" id="bill-channel-label">
              ช่องทางส่ง <span className="req">*</span>
            </span>
            <div className="mk-storechips" role="group" aria-labelledby="bill-channel-label">
              <button
                type="button"
                aria-pressed={channel === "stock"}
                className="mk-chip"
                onClick={() => {
                  setDirty(true);
                  setChannel("stock");
                  clearError("fulfillment");
                }}
              >
                คลัง
              </button>
              {fulfillment.suppliers.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={channel === `supplier:${s.id}`}
                  className="mk-chip flex-row! items-center gap-2 ps-2!"
                  onClick={() => {
                    setDirty(true);
                    setChannel(`supplier:${s.id}`);
                    clearError("fulfillment");
                  }}
                >
                  <CustomerAvatar name={s.name} image={s.image} size={22} />
                  ฝากส่ง · {supplierName(s)}
                </button>
              ))}
            </div>
            {fulfillment.suppliers.length === 0 && (
              <div className="mk-help">ยังไม่มีผู้รับฝากส่ง — เพิ่มได้ที่ คลัง › ฝากส่ง</div>
            )}
            {stockWarnings.length > 0 && (
              <div className="mk-alert mt-2 bg-warning-100! text-warning-700!">
                <div>
                  ของในคลังไม่พอ (ยังบันทึกได้ ยอดคลังจะติดลบ):
                  {stockWarnings.map((w) => (
                    <div key={w.name} className="num">
                      · {w.name}: เหลือ {w.have.toLocaleString("en-US", { maximumFractionDigits: 3 })} กก. บิลนี้ใช้{" "}
                      {w.need.toLocaleString("en-US", { maximumFractionDigits: 3 })} กก.
                    </div>
                  ))}
                </div>
              </div>
            )}
            {channel && !editingBill && (
              <ShipDateField
                channel={channel === "stock" ? "stock" : "supplier"}
                proposals={proposals}
                picked={pickedDate}
                onPick={(day) => {
                  setDirty(true);
                  setPickedDate(day);
                  clearError("fulfillment");
                }}
              />
            )}
            <FieldError message={errors.fulfillment} />
          </div>
        )}

        {/* Party — before the items, the same order as on the paper bill */}

        <h2 className="mk-title mt-6 mb-2">{config.partyLabel}</h2>
        <div className="mk-card mk-card__pad">
          {!isPayment && <CustomerTypeChips company={party.company} onChange={changeParty} />}
          <div
            className={`${fieldClass(errors.customerName || errors.customerId)} relative`}
          >
            <label className="mk-label" htmlFor="bill-party-name">
              {company ? "ชื่อผู้รับของ" : `ชื่อ${config.partyLabel}`} <span className="req">*</span>
            </label>
            <input
              id="bill-party-name"
              value={customerName}
              onChange={(e) => handleCustomerNameChange(e.target.value)}
              onFocus={() =>
                setShowCustomerSuggestions(
                  !!customerName.trim() && customerId == null,
                )
              }
              onBlur={() => {
                nameBlurTimer.current = setTimeout(
                  () => setShowCustomerSuggestions(false),
                  120,
                );
              }}
              placeholder={company ? "เช่น คุณนิด" : "เช่น ร้านขนมป้ามาลี"}
              autoComplete="off"
              className="mk-input"
            />
            {company && <div className="mk-help">คนที่รับของ ขึ้นในข้อความส่งของ และเป็นผู้ติดต่อบนใบเสร็จ</div>}
            {showCustomerSuggestions && customerSuggestions.length > 0 && (
              <div className="mk-ac">
                {customerSuggestions.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectCustomer(c);
                    }}
                  >
                    <b>{c.name}</b>
                    <small>
                      C{c.id}
                      {c.shopBranch ? ` · ${c.shopBranch}` : ""}
                      {c.phone ? ` · ${c.phone}` : ""}
                    </small>
                  </button>
                ))}
              </div>
            )}
            {customerId == null &&
              customerName.trim() &&
              !showCustomerSuggestions && (
                <div className="mk-help">
                  {config.partyLabel}ใหม่ — จะบันทึกไว้ให้เลือกครั้งหน้า
                </div>
              )}
            <FieldError message={errors.customerName || errors.customerId} />
          </div>

          {isSupplierCustomer && isPayment && (
            <div className={fieldClass(errors.settlesPeriod)}>
              <label className="mk-label" htmlFor="bill-settles-period">
                จ่ายค่าฝากส่งของ <span className="opt">(ไม่บังคับ)</span>
              </label>
              <select
                id="bill-settles-period"
                value={settlesPeriod}
                onChange={(e) => {
                  setDirty(true);
                  setSettlesPeriod(e.target.value);
                  clearError("settlesPeriod");
                }}
                className="mk-input"
              >
                <option value="">— ไม่ผูกกับสรุปฝากส่ง —</option>
                {periodOptions.map((p) => (
                  <option key={p} value={p}>
                    {settleKeyLabel(p)}
                  </option>
                ))}
              </select>
              <div className="mk-help">
                ผูกแล้ว หน้าสรุปฝากส่งของช่วงนั้นจะขึ้นว่า &quot;จ่ายแล้ว&quot;
              </div>
              <FieldError message={errors.settlesPeriod} />
            </div>
          )}

          <div className="mk-field">
            <label className="mk-label" htmlFor="bill-party-shop">
              {company ? "ชื่อร้าน" : "ชื่อร้าน-สาขา"} <span className="opt">(ไม่บังคับ · ไม่มีก็เว้นว่าง)</span>
            </label>
            <input
              id="bill-party-shop"
              value={shopBranch}
              maxLength={255}
              onChange={(e) => {
                setDirty(true);
                setShopBranch(e.target.value);
              }}
              placeholder="เช่น ร้านป้ามาลี สาขาตลาดน้ำ"
              autoComplete="off"
              className="mk-input"
            />
            {company && <div className="mk-help">ขึ้นในรายการบิล รอบส่ง และพิมพ์บนใบเสร็จใต้ชื่อบริษัท</div>}
          </div>

          {company && <CompanyFields party={party} errors={errors} onChange={changeParty} />}

          <div className={fieldClass(errors.customerAddress)}>
            <label className="mk-label" htmlFor="bill-party-address">
              {company ? "ที่อยู่ตามที่จดทะเบียน" : `ที่อยู่${config.partyLabel}`} <span className="req">*</span>
            </label>
            {!company && (
              <AddressChoices
                options={[...new Set(addressOptions.map((a) => a.address))]}
                value={customerAddress}
                onPick={(address) => {
                  setDirty(true);
                  setCustomerAddress(address);
                  clearError("customerAddress");
                }}
                onNew={() => {
                  setDirty(true);
                  setCustomerAddress("");
                  requestAnimationFrame(() => document.getElementById("bill-party-address")?.focus());
                }}
              />
            )}
            <textarea
              id="bill-party-address"
              value={customerAddress}
              onChange={(e) => {
                setDirty(true);
                setCustomerAddress(e.target.value);
                clearError("customerAddress");
              }}
              rows={2}
              placeholder="บ้านเลขที่ ตำบล อำเภอ จังหวัด"
              className="mk-input"
            />
            {company && <div className="mk-help">พิมพ์บนใบเสร็จ</div>}
            <FieldError message={errors.customerAddress} />
          </div>

          {company && (
            <ShipFields
              party={party}
              errors={errors}
              onChange={changeParty}
              options={shipOptions}
              onSave={customerId == null ? undefined : (address) => saveShipAddress(customerId, address)}
              onDelete={customerId == null ? undefined : (id) => removeShipAddress(customerId, id)}
            />
          )}

          <div className="mk-field">
            <label className="mk-label" htmlFor="bill-party-note">
              หมายเหตุการจัดส่ง <span className="opt">(ไม่บังคับ)</span>
            </label>
            <textarea
              id="bill-party-note"
              value={customerNote}
              maxLength={500}
              onChange={(e) => {
                setDirty(true);
                setCustomerNote(e.target.value);
              }}
              rows={2}
              placeholder="เช่น ขนส่ง จุดวางของ"
              className="mk-input"
            />
            <div className="mk-help">จำไว้กับ{config.partyLabel}รายนี้ ครั้งหน้าจะเติมให้อัตโนมัติ</div>
          </div>

          <div className="mk-field">
            <label className="mk-label" htmlFor="bill-party-phone">
              เบอร์โทรศัพท์{config.partyLabel}{" "}
              <span className="opt">(ไม่บังคับ)</span>
            </label>
            {phoneOptions.length > 1 && (
              <div className="mk-chips mb-2">
                {phoneOptions.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="mk-chip mk-chip--sm num"
                    aria-pressed={customerPhone === p.phone}
                    onClick={() => {
                      setDirty(true);
                      setCustomerPhone(p.phone);
                    }}
                  >
                    {p.phone}
                    {p.isDefault && (
                      <span className="mk-badge mk-badge--default">
                        ค่าเริ่มต้น
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
            <input
              id="bill-party-phone"
              value={customerPhone}
              onChange={(e) => {
                setDirty(true);
                setCustomerPhone(e.target.value);
              }}
              type="tel"
              inputMode="tel"
              placeholder="เช่น 0812345678"
              autoComplete="off"
              className="mk-input num"
            />
          </div>

          <div className="mk-field">
            <label className="mk-label" htmlFor="bill-party-phone2">
              เบอร์โทรสำรอง <span className="opt">(ไม่บังคับ)</span>
            </label>
            <input
              id="bill-party-phone2"
              value={phone2}
              maxLength={50}
              onChange={(e) => {
                setDirty(true);
                setPhone2(e.target.value);
              }}
              type="tel"
              inputMode="tel"
              placeholder="เช่น 0898765432"
              autoComplete="off"
              className="mk-input num"
            />
          </div>

        </div>

        {/* Items */}
        <div className="mt-6 mb-2 flex items-baseline justify-between">
          <h2 className="mk-title">รายการสินค้า</h2>
          <span className="mk-caption">{items.length} รายการ</span>
        </div>
        {errors.itemsList && (
          <div className="has-error mb-2">
            <FieldError message={errors.itemsList} />
          </div>
        )}
        {autoFilled && (storeName || lockStore) && (
          <div className="mk-alert mk-alert--auto mb-2">
            <RefreshCw />
            {lockStore
              ? "เติมราคาล่าสุดให้แล้ว — แก้ได้"
              : `เติมราคาล่าสุดของ ${storeName} ให้แล้ว — แก้ได้`}
          </div>
        )}

        {itemsComputed.map((it, idx) => {
          const rowErr = errors.items[it.key];
          const isBottle = it.unit === BOTTLE_UNIT;
          const n = String(idx + 1).padStart(2, "0");
          return (
            <div
              key={it.key}
              className={`mk-item ${rowErr ? "has-error" : ""}`}
            >
              <div className="mk-item__h">
                <span className="mk-item__n">รายการ {n}</span>
                <button
                  type="button"
                  onClick={() => removeItem(it.key)}
                  disabled={items.length <= 1}
                  aria-label={`ลบรายการ ${n}`}
                  className="mk-iconbtn mk-iconbtn--danger h-10! w-10! disabled:opacity-35"
                >
                  <Trash2 />
                </button>
              </div>
              <div className={fieldClass(rowErr?.productId)}>
                <label className="mk-label" htmlFor={`item-${it.key}-product`}>
                  {isPayment ? "รายการ" : "สินค้า"}{" "}
                  <span className="req">*</span>
                </label>
                {isPayment ? (
                  <ProductCombobox
                    id={`item-${it.key}-product`}
                    text={it.typedName}
                    selectedId={it.productId}
                    products={listProducts}
                    onType={(text) => handleItemNameType(it.key, text)}
                    onPick={(p) => handleItemNamePick(it.key, p)}
                  />
                ) : (
                  <select
                    id={`item-${it.key}-product`}
                    value={it.productId ?? ""}
                    onChange={(e) =>
                      handleItemProductChange(
                        it.key,
                        e.target.value ? Number(e.target.value) : null,
                      )
                    }
                    className="mk-input"
                  >
                    <option value="">— เลือกสินค้า —</option>
                    {listProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.unit})
                      </option>
                    ))}
                  </select>
                )}
                {it.isNew && (
                  <div className="mk-help">
                    รายการใหม่ — จะบันทึกไว้ให้เลือกครั้งหน้า
                  </div>
                )}
                <FieldError message={rowErr?.productId} />
              </div>
              {isPayment && (
                <div className={`${fieldClass(rowErr?.unit)} mt-3`}>
                  <label className="mk-label" htmlFor={`item-${it.key}-unit`}>
                    หน่วย <span className="req">*</span>
                  </label>
                  <UnitPicker
                    id={`item-${it.key}-unit`}
                    value={it.unit}
                    options={units}
                    onChange={(unit) => updateItemUnit(it.key, unit)}
                  />
                  <FieldError message={rowErr?.unit} />
                </div>
              )}
              <div className="mk-grid2 mt-3">
                <div className={fieldClass(rowErr?.quantity)}>
                  <label className="mk-label" htmlFor={`item-${it.key}-qty`}>
                    {quantityFieldLabel(it.unit)} <span className="req">*</span>
                  </label>
                  <input
                    id={`item-${it.key}-qty`}
                    value={it.quantity}
                    onChange={(e) => updateItemQuantity(it.key, e.target.value)}
                    inputMode={isBottle ? "numeric" : "decimal"}
                    placeholder="0"
                    className="mk-input num"
                  />
                  {isBottle && !rowErr?.quantity && (
                    <div className="mk-help">จำนวนเต็มเท่านั้น</div>
                  )}
                  <FieldError message={rowErr?.quantity} />
                </div>
                <div className={fieldClass(rowErr?.price)}>
                  <label className="mk-label" htmlFor={`item-${it.key}-price`}>
                    {priceFieldLabel(it.unit)} <span className="req">*</span>
                  </label>
                  <input
                    id={`item-${it.key}-price`}
                    value={it.price}
                    onChange={(e) => updateItemPrice(it.key, e.target.value)}
                    inputMode="decimal"
                    placeholder="0"
                    className="mk-input num"
                  />
                  <FieldError message={rowErr?.price} />
                </div>
              </div>
              <div className="mk-item__sum">
                <span className="num">
                  {(it.product || it.isNew) && it.quantity && it.price
                    ? `${formatQuantity(it.quantity, it.unit)} × ฿${toNumber(it.price).toLocaleString("en-US", { maximumFractionDigits: 2 })}`
                    : "กรอกจำนวนและราคา"}
                </span>
                <b>รวม {formatBaht(it.subtotal)}</b>
              </div>
            </div>
          );
        })}
        <button
          type="button"
          onClick={addItem}
          className="mk-btn mk-btn--outline mk-btn--block mt-3 border-dashed!"
        >
          <Plus />
          เพิ่มสินค้าอีกรายการ
        </button>

        {/* Adjustments + slip */}
        <h2 className="mk-title mt-6 mb-2">ปรับยอด</h2>
        <div className="mk-card mk-card__pad">
          <div className="mk-grid2">
            <div className={fieldClass(errors.discount)}>
              <label className="mk-label" htmlFor="bill-discount">
                ส่วนลด <span className="opt">(ไม่บังคับ)</span>
              </label>
              <div className="mk-input-wrap">
                <input
                  id="bill-discount"
                  value={discount}
                  onChange={(e) => {
                    setDirty(true);
                    setDiscount(sanitizeNumberInput(e.target.value));
                    clearError("discount");
                  }}
                  inputMode="decimal"
                  placeholder="0"
                  className="mk-input num"
                />
                <span className="mk-unit">฿</span>
              </div>
              <FieldError message={errors.discount} />
            </div>
            <div className={fieldClass(errors.shippingFee)}>
              <label className="mk-label" htmlFor="bill-shipping">
                ค่าส่ง <span className="opt">(ไม่บังคับ)</span>
              </label>
              <div className="mk-input-wrap">
                <input
                  id="bill-shipping"
                  value={shippingFee}
                  onChange={(e) => {
                    setDirty(true);
                    setShippingFee(sanitizeNumberInput(e.target.value));
                    clearError("shippingFee");
                  }}
                  inputMode="decimal"
                  placeholder="0"
                  className="mk-input num"
                />
                <span className="mk-unit">฿</span>
              </div>
              <FieldError message={errors.shippingFee} />
            </div>
          </div>

          <div className={`${fieldClass(errors.note)} mt-3`}>
            <label className="mk-label" htmlFor="bill-note">
              หมายเหตุ <span className="opt">(ไม่บังคับ · แสดงบนบิล)</span>
            </label>
            <textarea
              id="bill-note"
              value={note}
              maxLength={500}
              onChange={(e) => {
                setDirty(true);
                setNote(e.target.value);
                clearError("note");
              }}
              className="mk-input"
              rows={2}
            />
            <FieldError message={errors.note} />
          </div>

          {/* Slip — create only; edit manages the slip from the detail page */}
          {!isEditing && (
            <div className="mk-field">
              <div className="mk-label">
                สลิปโอนเงิน{" "}
                <span className="opt">
                  (ไม่บังคับ · {pendingSlips.length}/{MAX_SLIPS_PER_BILL} รูป)
                </span>
              </div>
              <div className="flex flex-col gap-2">
                {pendingSlips.map((slip, i) => (
                  <div key={slip.key} className="mk-thumbrow">
                    {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview */}
                    <img
                      src={slip.previewUrl}
                      alt={`สลิปที่แนบ รูปที่ ${i + 1}`}
                      className="mk-thumb"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14px] font-semibold">
                        {slip.file.name}
                      </div>
                      <div className="mk-caption">
                        {(slip.file.size / 1024 / 1024).toFixed(1)} MB ·
                        อัปโหลดหลังบันทึกบิล
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removePendingSlip(slip.key)}
                      className="mk-btn mk-btn--sm mk-btn--danger-ghost"
                    >
                      ลบสลิป
                    </button>
                  </div>
                ))}
                {pendingSlips.length < MAX_SLIPS_PER_BILL && (
                  <label
                    className={`mk-upload ${pendingSlips.length > 0 ? "min-h-[64px]!" : "min-h-[88px]!"}`}
                  >
                    {pendingSlips.length > 0 ? <Plus /> : <Upload />}
                    {pendingSlips.length > 0
                      ? "เพิ่มรูปสลิป"
                      : "แนบรูปสลิป (ไม่บังคับ)"}
                    <small>
                      JPG · PNG · WebP ไม่เกิน 10 MB · สูงสุด{" "}
                      {MAX_SLIPS_PER_BILL} รูป
                    </small>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      onChange={(e) => {
                        addPendingSlips(e.target.files);
                        e.target.value = "";
                      }}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Summary */}
        <h2 className="mk-title mt-6 mb-2">สรุปยอด</h2>
        <div className="mk-card mk-card__pad">
          <div className="mk-sumrows">
            <div>
              <span>จำนวนรายการ</span>
              <span>{items.length} รายการ</span>
            </div>
            <div>
              <span>ยอดรวมสินค้า</span>
              <span className="num">
                {itemsSubtotal ? formatBaht(itemsSubtotal) : "—"}
              </span>
            </div>
            <div>
              <span>ส่วนลด</span>
              <span className="num">
                {toNumber(discount) ? `− ${formatBaht(discount)}` : "฿0"}
              </span>
            </div>
            <div>
              <span>ค่าจัดส่ง</span>
              <span className="num">
                {toNumber(shippingFee) ? `+ ${formatBaht(shippingFee)}` : "฿0"}
              </span>
            </div>
            <div className="is-total">
              <span>ยอดสุทธิ</span>
              <span className="num">
                {netTotal < 0 ? "−" : ""}
                {formatBaht(Math.abs(netTotal))}
              </span>
            </div>
          </div>
          {netTotal < 0 && (
            <div className="mk-alert mk-alert--warning mt-3">
              <TriangleAlert />
              ยอดสุทธิติดลบ — ส่วนลดมากกว่ายอดรวมสินค้ารวมค่าส่ง
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleCancel}
          disabled={submitting}
          className="mk-btn mk-btn--outline mk-btn--block mt-4"
        >
          ยกเลิก
        </button>
      </div>

      {/* Sticky footer: net total + save always in reach (spec §7 #2) */}
      <div className="mk-footer">
        <div className="mk-footer__total">
          <small>ยอดสุทธิ · {items.length} รายการ</small>
          <b>
            {netTotal < 0 ? "−" : ""}
            {formatBaht(Math.abs(netTotal))}
          </b>
        </div>
        <button
          type="button"
          onClick={handleSubmit}
          disabled={submitting}
          className="mk-btn mk-btn--type mk-btn--lg"
        >
          {submitting && <span className="mk-spin" />}
          {submitLabel}
        </button>
      </div>

      <ConfirmLeave
        open={confirmLeaveOpen}
        title={isEditing ? "ทิ้งการแก้ไข?" : "ยกเลิกบิลนี้?"}
        body={
          isEditing
            ? "การแก้ไขที่ยังไม่บันทึกจะหายไป บิลเดิมยังอยู่ครบ"
            : "ข้อมูลที่กรอกไว้จะหายไปทั้งหมด"
        }
        stayLabel={isEditing ? "แก้ไขต่อ" : "กรอกต่อ"}
        leaveLabel={isEditing ? "ทิ้งการแก้ไข" : "ยกเลิกบิล"}
        onStay={() => setConfirmLeaveOpen(false)}
        onLeave={leave}
      />
    </div>
  );
}
