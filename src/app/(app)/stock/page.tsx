import StockView from "@/components/stock/stock-view";
import StockTabs from "@/components/stock/stock-tabs";
import { getStock, getStockMovements } from "@/lib/api/stock";
import { requireAnyPermission } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";
import { currentPeriod, isValidPeriod } from "@/lib/period";

// คลัง: coconut-meat stock in kilograms (admins only).
export default async function StockPage(props: PageProps<"/stock">) {
  await requireAnyPermission(PERM.stockManage);
  const raw = (await props.searchParams).period;
  const requested = Array.isArray(raw) ? raw[0] : raw;
  const period = isValidPeriod(requested) ? requested : currentPeriod();
  const [balances, movements] = await Promise.all([getStock(), getStockMovements(period)]);
  return (
    <StockView
      key={period}
      period={period}
      balances={balances}
      movements={movements}
      tabs={<StockTabs active="stock" />}
    />
  );
}
