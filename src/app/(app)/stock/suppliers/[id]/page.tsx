import { notFound } from "next/navigation";
import SupplierStatementView from "@/components/stock/supplier-statement-view";
import { getSupplierStatement } from "@/lib/api/stock";
import { requireAnyPermission } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";
import { currentPeriod, isValidPeriod } from "@/lib/period";

export default async function SupplierStatementPage(props: PageProps<"/stock/suppliers/[id]">) {
  await requireAnyPermission(PERM.stockManage);
  const { id } = await props.params;
  const supplierId = Number(id);
  if (!Number.isInteger(supplierId)) notFound();
  const raw = (await props.searchParams).period;
  const requested = Array.isArray(raw) ? raw[0] : raw;
  const period = isValidPeriod(requested) ? requested : currentPeriod();
  let statement;
  try {
    statement = await getSupplierStatement(supplierId, period);
  } catch {
    notFound();
  }
  return <SupplierStatementView statement={statement} />;
}
