import SuppliersView from "@/components/stock/suppliers-view";
import StockTabs from "@/components/stock/stock-tabs";
import { getSuppliers } from "@/lib/api/stock";
import { requireAnyPermission } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";

// ฝากส่ง: the customers who ship for us, each with a monthly statement.
export default async function SuppliersPage() {
  await requireAnyPermission(PERM.stockManage);
  const suppliers = await getSuppliers();
  return <SuppliersView suppliers={suppliers} tabs={<StockTabs active="suppliers" />} />;
}
