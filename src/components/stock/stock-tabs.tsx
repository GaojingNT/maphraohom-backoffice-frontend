import Link from "next/link";

const TABS = [
  { key: "delivery", href: "/stock/delivery", label: "รอบส่ง" },
  { key: "stock", href: "/stock", label: "คลังสินค้า" },
  { key: "suppliers", href: "/stock/suppliers", label: "ฝากส่ง" },
] as const;

// The คลัง menu's tabs: the delivery rounds, the warehouse and the suppliers
// (ฝากส่ง).
export default function StockTabs({ active }: { active: (typeof TABS)[number]["key"] }) {
  return (
    <div className="px-4 pb-3">
      <nav className="mk-seg" aria-label="คลัง">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            aria-pressed={active === t.key}
            aria-current={active === t.key ? "page" : undefined}
          >
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
