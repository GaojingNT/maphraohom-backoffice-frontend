import Link from "next/link";
import { ChevronLeft, ChevronRight, Search, Users } from "lucide-react";
import { getCustomersPage } from "@/lib/api/customers";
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

// Admin customer list — search by name or phone, open one to change its
// profile photo.
export default async function CustomerListPage(props: PageProps<"/admin/customers">) {
  await requireAnyPermission(PERM.customerUpdate);
  const searchParams = await props.searchParams;
  const q = (first(searchParams.q) ?? "").trim();
  const requested = Number(first(searchParams.page) ?? "1");
  const page = Number.isInteger(requested) && requested > 0 ? requested : 1;
  const result = await getCustomersPage(q, page);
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
              <span>{q ? `ผลการค้นหา “${q}”` : "ลูกค้าทั้งหมด"}</span>
              <span className="num">{result.totalRows} ราย</span>
            </div>
            <div className="mk-rows">
              {result.data.map((c) => (
                <Link key={c.id} href={`/admin/customers/${c.id}`} className="mk-menurow">
                  <CustomerAvatar name={c.name} image={c.image} size={36} />
                  <span className="mk-menurow__t">
                    <b className="truncate">{c.name}</b>
                    <small className="truncate num">
                      C{c.id}
                      {c.phone ? ` · ${c.phone}` : ""}
                      {c.image ? "" : " · ยังไม่มีรูป"}
                    </small>
                  </span>
                  <ChevronRight className="mk-billrow__chev" />
                </Link>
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
