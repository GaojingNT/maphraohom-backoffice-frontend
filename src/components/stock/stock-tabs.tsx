import Link from "next/link";

// The คลัง menu's two tabs: the warehouse and the suppliers (ฝากส่ง).
export default function StockTabs({ active }: { active: "stock" | "suppliers" }) {
  return (
    <div className="px-4 pb-3">
      <nav className="mk-seg" aria-label="คลัง">
        <Link href="/stock" aria-pressed={active === "stock"} aria-current={active === "stock" ? "page" : undefined}>
          คลังสินค้า
        </Link>
        <Link
          href="/stock/suppliers"
          aria-pressed={active === "suppliers"}
          aria-current={active === "suppliers" ? "page" : undefined}
        >
          ฝากส่ง
        </Link>
      </nav>
    </div>
  );
}
