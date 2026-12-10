import { notFound } from "next/navigation";
import SupplierStatementView from "@/components/stock/supplier-statement-view";
import { getSupplierStatement, type StatementRange } from "@/lib/api/stock";
import { requireAnyPermission } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";
import { currentPeriod, isValidDay, isValidPeriod } from "@/lib/period";

function first(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

// ?from=YYYY-MM-DD&to=YYYY-MM-DD (inclusive) picks a date range; otherwise
// ?period=YYYY-MM (default this month).
export default async function SupplierStatementPage(props: PageProps<"/stock/suppliers/[id]">) {
  await requireAnyPermission(PERM.stockManage);
  const { id } = await props.params;
  const supplierId = Number(id);
  if (!Number.isInteger(supplierId)) notFound();
  const sp = await props.searchParams;
  const from = first(sp.from);
  const to = first(sp.to);
  const period = first(sp.period);
  const range: StatementRange =
    isValidDay(from) && isValidDay(to) && from <= to
      ? { from, to }
      : { period: isValidPeriod(period) ? period : currentPeriod() };
  let statement;
  try {
    statement = await getSupplierStatement(supplierId, range);
  } catch {
    notFound();
  }
  return <SupplierStatementView statement={statement} />;
}
