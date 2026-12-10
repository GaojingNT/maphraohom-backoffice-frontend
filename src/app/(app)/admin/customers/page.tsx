import Link from "next/link";
import { ChevronLeft, ChevronRight, Search, Truck, Users } from "lucide-react";
import { getCustomersPage, type CustomerListItem } from "@/lib/api/customers";
import { getSuppliers, type Supplier } from "@/lib/api/stock";
import { requireAnyPermission } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";
import TopBar, { PageHeading } from "@/components/ui/top-bar";
import CustomerAvatar from "@/components/customers/customer-avatar";

function first(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

function pageHref(q: string, page: number) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/admin/customers?${query}` : "/admin/customers";
}

function CustomerRow({ c, supplier }: { c: CustomerListItem | Supplier; supplier: boolean }) {
  return (
    <Link href={`/admin/customers/${c.id}`} className="mk-menurow">
      <CustomerAvatar name={c.name} image={c.image} size={36} />
      <span className="mk-menurow__t">
        <b className="flex min-w-0 items-center gap-1.5">
          <span className="truncate">{c.name}</span>
          {supplier && (
            <span className="mk-badge flex-none">
              <Truck />
              ฝากส่ง
            </span>
          )}
        </b>
        <small className="truncate num">
          C{c.id}
          {c.phone ? ` · ${c.phone}` : ""}
          {c.image ? "" : " · ยังไม่มีรูป"}
        </small>
      </span>
      <ChevronRight className="mk-billrow__chev" />
    </Link>
  );
}

// Admin customer list — search by name or phone, open one to change its
// profile photo. Without a search, ฝากส่ง customers (suppliers) come first
// in their own zone and the rest are paged below; a search lists every
// match together, suppliers badged.
export default async function CustomerListPage(props: PageProps<"/admin/customers">) {
  const { access } = await requireAnyPermission(PERM.customerUpdate);
  const searchParams = await props.searchParams;
  const q = (first(searchParams.q) ?? "").trim();
  const requested = Number(first(searchParams.page) ?? "1");
  const page = Number.isInteger(requested) && requested > 0 ? requested : 1;
  const zoned = !q && access.can(PERM.stockManage);
  const [result, suppliers] = await Promise.all([
    getCustomersPage(q, page, { excludeSuppliers: zoned }),
    zoned && page === 1 ? getSuppliers().catch(() => []) : Promise.resolve([] as Supplier[]),
  ]);
  const totalPages = Math.max(1, result.totalPages || 1);

  return (
    <div className="flex flex-1 flex-col pb-24">
      <TopBar backHref="/admin" />
      <div className="flex flex-col gap-4 px-4">
        <PageHeading eyebrow="ตั้งค่า" title="จัดการลูกค้า" />

        <form action="/admin/customers" className="mk-input-wrap" role="search">
          <input
            name="q"
            defaultValue={q}
            className="mk-input"
            placeholder="ค้นหาชื่อหรือเบอร์โทร"
            aria-label="ค้นหาลูกค้า"
            enterKeyHint="search"
          />
          <button type="submit" className="mk-affix" aria-label="ค้นหา">
            <Search size={18} />
          </button>
        </form>

        {suppliers.length > 0 && (
          <div>
            <div className="mk-daygroup">
              <span>ผู้รับฝากส่ง</span>
              <span className="num">{suppliers.length} ราย</span>
            </div>
            <div className="mk-rows">
              {suppliers.map((c) => (
                <CustomerRow key={c.id} c={c} supplier />
              ))}
            </div>
          </div>
        )}

        {result.data.length === 0 ? (
          <div className="mk-card">
            <div className="mk-empty">
              <div className="mk-empty__ic">
                <Users />
              </div>
              <h3>{q ? "ไม่พบลูกค้าที่ค้นหา" : "ยังไม่มีลูกค้า"}</h3>
              {q && <p>ลองค้นด้วยคำอื่น</p>}
            </div>
          </div>
        ) : (
          <>
            <div className="mk-daygroup">
              <span>{q ? `ผลการค้นหา “${q}”` : zoned ? "ลูกค้าทั่วไป" : "ลูกค้าทั้งหมด"}</span>
              <span className="num">{result.totalRows} ราย</span>
            </div>
            <div className="mk-rows">
              {result.data.map((c) => (
                <CustomerRow key={c.id} c={c} supplier={!!c.isSupplier} />
              ))}
            </div>
            {totalPages > 1 && (
              <nav className="flex items-center justify-between" aria-label="เปลี่ยนหน้า">
                {page > 1 ? (
                  <Link href={pageHref(q, page - 1)} className="mk-btn mk-btn--outline" aria-label="หน้าก่อน">
                    <ChevronLeft />
                  </Link>
                ) : (
                  <span />
                )}
                <span className="mk-caption num">
                  หน้า {page}/{totalPages}
                </span>
                {page < totalPages ? (
                  <Link href={pageHref(q, page + 1)} className="mk-btn mk-btn--outline" aria-label="หน้าถัดไป">
                    <ChevronRight />
                  </Link>
                ) : (
                  <span />
                )}
              </nav>
            )}
          </>
        )}
      </div>
    </div>
  );
}
