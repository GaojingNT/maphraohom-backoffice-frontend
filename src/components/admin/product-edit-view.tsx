"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, CircleAlert } from "lucide-react";
import {
  createProduct,
  REPORT_GROUP_LABEL,
  updateProduct,
  type ProductListItem,
  type ReportGroup,
} from "@/lib/api/products";
import { toNumber } from "@/lib/money";
import { useToast } from "@/components/toast-provider";
import TopBar, { PageHeading } from "@/components/ui/top-bar";

const KG = "กก.";

// Create (no product) or edit a catalog product. The report group decides
// where its sales count on the agent dashboard: coconut meat is sold by the
// kilogram and counts toward targets; coconut water needs the litres in one
// unit (a 1-litre bottle = 1, a 250 ml bottle = 0.25). Bills already issued
// keep what they were billed with, so editing never changes past months.
export default function ProductEditView({ product }: { product?: ProductListItem }) {
  const router = useRouter();
  const { showToast } = useToast();
  const isEditing = !!product;

  const [name, setName] = useState(product?.name ?? "");
  const [group, setGroup] = useState<ReportGroup>(product?.reportGroup ?? "coconut_meat");
  const [unit, setUnit] = useState(product?.unit ?? KG);
  const [billScope, setBillScope] = useState<"all" | "payment">(product?.billScope ?? "all");
  const [liters, setLiters] = useState(
    product?.litersPerUnit ? String(toNumber(product.litersPerUnit)) : "",
  );
  const [error, setError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  function pickGroup(next: ReportGroup) {
    setGroup(next);
    if (next === "coconut_meat") setUnit(KG);
    if (next === "coconut_water" && unit === KG) setUnit("ขวด");
  }

  async function handleSubmit() {
    if (!name.trim()) return setError("กรอกชื่อสินค้า");
    if (!unit.trim()) return setError("กรอกหน่วย");
    const l = liters.trim();
    if (group === "coconut_water" && !(Number(l) > 0)) return setError("น้ำมะพร้าวต้องระบุลิตรต่อหน่วย มากกว่า 0");
    if (l && (Number.isNaN(Number(l)) || Number(l) < 0)) return setError("ลิตรต่อหน่วยต้องเป็นตัวเลขไม่ติดลบ");
    setError(undefined);

    setSubmitting(true);
    try {
      const input = {
        name: name.trim(),
        unit: group === "coconut_meat" ? KG : unit.trim(),
        billScope,
        reportGroup: group,
        litersPerUnit: group === "coconut_water" ? l : l || null,
      };
      if (isEditing) await updateProduct(product.id, input);
      else await createProduct(input);
      showToast(isEditing ? "บันทึกสินค้าแล้ว" : "เพิ่มสินค้าแล้ว");
      router.push("/admin/products");
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ", "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col pb-28">
      <TopBar backHref="/admin/products" />
      <div className="flex flex-col gap-4 px-4">
        <PageHeading eyebrow="สินค้า" title={isEditing ? product.name : "เพิ่มสินค้า"} />

        <div className="mk-card mk-card__pad">
          <div className="mk-field">
            <label htmlFor="product-name" className="mk-label">
              ชื่อสินค้า <span className="req">*</span>
            </label>
            <input
              id="product-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mk-input"
              maxLength={255}
              autoComplete="off"
            />
          </div>

          <div className="mk-field">
            <span className="mk-label">กลุ่มสินค้า (สำหรับแดชบอร์ดตัวแทน)</span>
            <div className="flex flex-col gap-2" role="radiogroup" aria-label="กลุ่มสินค้า">
              {(Object.keys(REPORT_GROUP_LABEL) as ReportGroup[]).map((g) => (
                <label key={g} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="product-group"
                    checked={group === g}
                    onChange={() => pickGroup(g)}
                    className="h-4 w-4"
                  />
                  <span>{REPORT_GROUP_LABEL[g]}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="mk-grid2">
            <div className="mk-field">
              <label htmlFor="product-unit" className="mk-label">
                หน่วย <span className="req">*</span>
              </label>
              <input
                id="product-unit"
                value={group === "coconut_meat" ? KG : unit}
                onChange={(e) => setUnit(e.target.value)}
                disabled={group === "coconut_meat"}
                className="mk-input"
                maxLength={20}
                autoComplete="off"
              />
              {group === "coconut_meat" && (
                <div className="mk-help">เนื้อมะพร้าวขายเป็น กก. เสมอ</div>
              )}
            </div>
            <div className="mk-field">
              <label htmlFor="product-liters" className="mk-label">
                ลิตรต่อหน่วย {group === "coconut_water" ? <span className="req">*</span> : <span className="opt">(ไม่บังคับ)</span>}
              </label>
              <input
                id="product-liters"
                inputMode="decimal"
                value={liters}
                onChange={(e) => setLiters(e.target.value.replace(/[^\d.]/g, ""))}
                placeholder={group === "coconut_water" ? "เช่น 1 หรือ 0.25" : "—"}
                className="mk-input num"
                autoComplete="off"
              />
            </div>
          </div>

          <div className="mk-field">
            <span className="mk-label">ใช้กับบิล</span>
            <div className="mk-seg" role="group" aria-label="ใช้กับบิล">
              <button type="button" aria-pressed={billScope === "all"} onClick={() => setBillScope("all")}>
                ทุกบิล
              </button>
              <button type="button" aria-pressed={billScope === "payment"} onClick={() => setBillScope("payment")}>
                เฉพาะบิลจ่ายเงิน
              </button>
            </div>
            <div className="mk-help">บิลรับเงิน (รวมถึงของตัวแทน) เลือกได้เฉพาะสินค้า &quot;ทุกบิล&quot;</div>
          </div>

          {error && (
            <div className="has-error">
              <div className="mk-err">
                <CircleAlert />
                {error}
              </div>
            </div>
          )}
          {isEditing && (
            <p className="mk-help mt-2">
              บิลที่ออกไปแล้วยังใช้หน่วย กลุ่ม และลิตรต่อหน่วยแบบเดิม ยอดของเดือนที่ผ่านมาจะไม่เปลี่ยน
            </p>
          )}
        </div>

        <div className="mk-grid2">
          <Link href="/admin/products" className="mk-btn mk-btn--outline mk-btn--lg">
            ยกเลิก
          </Link>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className="mk-btn mk-btn--primary mk-btn--lg"
          >
            {submitting ? <span className="mk-spin" /> : <Check />}
            {submitting ? "กำลังบันทึก…" : "บันทึก"}
          </button>
        </div>
      </div>
    </div>
  );
}
