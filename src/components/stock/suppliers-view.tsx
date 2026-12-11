"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Plus, Truck, X } from "lucide-react";
import { searchCustomers, type CustomerListItem } from "@/lib/api/customers";
import { setSupplier, supplierName, type Supplier } from "@/lib/api/stock";
import { useToast } from "@/components/toast-provider";
import { ConfirmDelete, Sheet } from "@/components/ui/overlay";
import CustomerAvatar from "@/components/customers/customer-avatar";
import { formatBaht } from "@/lib/format";
import { toNumber } from "@/lib/money";

// Suppliers (ฝากส่ง) are customers ticked as "ships for us". Each one is a
// channel on receipt bills and has a monthly statement.
export default function SuppliersView({ suppliers, tabs }: { suppliers: Supplier[]; tabs: React.ReactNode }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CustomerListItem[]>([]);
  const [removing, setRemoving] = useState<Supplier | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!adding || !query.trim()) return;
    let cancelled = false;
    const t = setTimeout(() => {
      searchCustomers(query.trim())
        .then((r) => !cancelled && setResults(r))
        .catch(() => !cancelled && setResults([]));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, adding]);

  async function add(c: CustomerListItem) {
    setBusy(true);
    try {
      await setSupplier(c.id, true);
      showToast(`เพิ่ม ${c.name} เป็นผู้รับฝากส่งแล้ว`);
      setAdding(false);
      setQuery("");
      router.refresh();
    } catch {
      showToast("เพิ่มไม่สำเร็จ", "error");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!removing) return;
    setBusy(true);
    try {
      await setSupplier(removing.id, false);
      showToast("เอาออกจากผู้รับฝากส่งแล้ว");
      setRemoving(null);
      router.refresh();
    } catch {
      showToast("ไม่สำเร็จ", "error");
    } finally {
      setBusy(false);
    }
  }

  const supplierIds = new Set(suppliers.map((s) => s.id));

  return (
    <div className="flex flex-1 flex-col pb-24">
      <div className="mk-header">
        <div>
          <div className="mk-eyebrow">ผู้รับฝากส่ง</div>
          <h1 className="mk-h1">คลัง</h1>
        </div>
      </div>
      {tabs}

      <div className="flex flex-col gap-3 px-4">
        <button type="button" className="mk-btn mk-btn--outline mk-btn--block" onClick={() => setAdding(true)}>
          <Plus />
          เพิ่มผู้รับฝากส่ง (จากรายชื่อลูกค้า)
        </button>

        {suppliers.length === 0 ? (
          <div className="mk-card">
            <div className="mk-empty">
              <div className="mk-empty__ic">
                <Truck />
              </div>
              <h3>ยังไม่มีผู้รับฝากส่ง</h3>
              <p>เลือกลูกค้าที่รับส่งของแทน เช่น เจ๊ดัก</p>
            </div>
          </div>
        ) : (
          <div className="mk-rows">
            {suppliers.map((s) => (
              <div key={s.id} className="mk-menurow">
                <CustomerAvatar name={supplierName(s)} image={s.image} size={40} />
                <Link href={`/stock/suppliers/${s.id}`} className="mk-menurow__t">
                  <b className="truncate">{supplierName(s)}</b>
                  <small className="num">
                    C{s.id}{supplierName(s) === s.name ? "" : ` ${s.name}`} · {toNumber(s.shippingRate) ? `ค่าส่ง ${formatBaht(s.shippingRate ?? 0)}/ครั้ง` : "ยังไม่ตั้งค่าส่ง"} · ดูสรุปยอด
                  </small>
                </Link>
                <button type="button" className="mk-iconbtn" aria-label={`เอา ${supplierName(s)} ออก`} onClick={() => setRemoving(s)}>
                  <X />
                </button>
                <Link href={`/stock/suppliers/${s.id}`} aria-label={`สรุปยอด ${supplierName(s)}`}>
                  <ChevronRight className="mk-billrow__chev" />
                </Link>
              </div>
            ))}
          </div>
        )}
        <p className="mk-caption">
          ตอนออกบิลรับเงิน admin เลือกได้ว่าส่งจาก &quot;คลัง&quot; หรือ &quot;ฝากส่ง&quot; กับใคร บิลที่ฝากส่งจะไปรวมในสรุปยอดของคนนั้น
        </p>
      </div>

      <Sheet open={adding} onClose={() => setAdding(false)} label="เพิ่มผู้รับฝากส่ง">
        <h2 className="mk-h2 mb-3">เพิ่มผู้รับฝากส่ง</h2>
        <div className="mk-field">
          <label htmlFor="supplier-search" className="mk-label">
            ค้นหาลูกค้า
          </label>
          <input
            id="supplier-search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ชื่อลูกค้า"
            className="mk-input"
          />
        </div>
        <div className="mk-rows">
          {query.trim() &&
            results.map((c) => (
              <button
                key={c.id}
                type="button"
                disabled={busy || supplierIds.has(c.id)}
                className="mk-menurow w-full text-left"
                onClick={() => add(c)}
              >
                <CustomerAvatar name={c.name} image={c.image} size={36} />
                <span className="mk-menurow__t">
                  <b className="truncate">{c.name}</b>
                  <small>{supplierIds.has(c.id) ? "เป็นผู้รับฝากส่งอยู่แล้ว" : c.phone || "แตะเพื่อเพิ่ม"}</small>
                </span>
              </button>
            ))}
        </div>
      </Sheet>

      <ConfirmDelete
        open={removing != null}
        title={`เอา ${removing ? supplierName(removing) : ""} ออกจากผู้รับฝากส่ง?`}
        body="บิลที่เคยฝากส่งไว้ยังอยู่ และยังดูสรุปย้อนหลังได้ แต่จะเลือกเป็นช่องทางส่งในบิลใหม่ไม่ได้"
        confirmLabel="เอาออก"
        busy={busy}
        onConfirm={remove}
        onCancel={() => setRemoving(null)}
      />
    </div>
  );
}
