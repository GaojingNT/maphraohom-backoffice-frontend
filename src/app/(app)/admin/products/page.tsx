import Link from "next/link";
import { ChevronRight, Package, Plus } from "lucide-react";
import { getProducts, type ProductListItem, type ReportGroup } from "@/lib/api/products";
import { requireAnyPermission } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";
import { toNumber } from "@/lib/money";
import TopBar, { PageHeading } from "@/components/ui/top-bar";

const GROUP_ORDER: ReportGroup[] = ["coconut_meat", "coconut_water", "other"];
const GROUP_HEADING: Record<ReportGroup, string> = {
  coconut_meat: "เนื้อมะพร้าว · นับเข้าเป้า (กก.)",
  coconut_water: "น้ำมะพร้าว · นับเป็นลิตร",
  other: "อื่นๆ",
};

function subtitle(p: ProductListItem) {
  const parts = [`หน่วย ${p.unit}`];
  if (p.litersPerUnit) parts.push(`${toNumber(p.litersPerUnit).toLocaleString("en-US", { maximumFractionDigits: 3 })} ลิตร/${p.unit}`);
  parts.push(p.billScope === "payment" ? "เฉพาะบิลจ่ายเงิน" : "ใช้ได้ทุกบิล");
  return parts.join(" · ");
}

// Admin-only product catalog, grouped by where each product's sales land on
// the agent dashboard.
export default async function ProductListPage() {
  await requireAnyPermission(PERM.productManage);
  const products = await getProducts();
  const groups = GROUP_ORDER.map((g) => ({
    group: g,
    items: products.filter((p) => (p.reportGroup ?? "other") === g),
  })).filter((g) => g.items.length > 0);

  return (
    <div className="flex flex-1 flex-col pb-24">
      <TopBar backHref="/admin">
        <Link href="/admin/products/new" className="mk-btn mk-btn--primary">
          <Plus />
          เพิ่มสินค้า
        </Link>
      </TopBar>
      <div className="flex flex-col gap-4 px-4">
        <PageHeading eyebrow="ตั้งค่า" title="จัดการสินค้า" />
        {groups.length === 0 && (
          <div className="mk-card">
            <div className="mk-empty">
              <div className="mk-empty__ic">
                <Package />
              </div>
              <h3>ยังไม่มีสินค้า</h3>
            </div>
          </div>
        )}
        {groups.map(({ group, items }) => (
          <div key={group}>
            <div className="mk-daygroup">
              <span>{GROUP_HEADING[group]}</span>
              <span className="num">{items.length} รายการ</span>
            </div>
            <div className="mk-rows">
              {items.map((p) => (
                <Link key={p.id} href={`/admin/products/${p.id}`} className="mk-menurow">
                  <span className="mk-menurow__ic">
                    <Package />
                  </span>
                  <span className="mk-menurow__t">
                    <b className="truncate">{p.name}</b>
                    <small className="truncate">{subtitle(p)}</small>
                  </span>
                  <ChevronRight className="mk-billrow__chev" />
                </Link>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
