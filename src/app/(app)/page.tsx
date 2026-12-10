import BillListView, {
  type BillListFilter,
} from "@/components/bills/bill-list-view";
import { getBills } from "@/lib/api/bills";
import { getStores } from "@/lib/api/stores";
import { getPlatformTypes } from "@/lib/api/platform-types";
import { getAgents } from "@/lib/api/agents";
import { getAccess } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

// Optional ?mode=&period=&store= let the report's bars and store rows open
// the list already filtered (spec §7 #10). ?store= is also what the list's
// store chips navigate to — bills are fetched for that store server-side.
// ?createdBy= ("issued by") and ?deleted=only (cancelled bills) are for
// users allowed them; for everyone else they're ignored here and by the
// backend.
export default async function Home(props: PageProps<"/">) {
  const searchParams = await props.searchParams;
  const { access } = await getAccess();
  const mode = first(searchParams.mode);
  const store = Number(first(searchParams.store));
  const createdByParam = Number(first(searchParams.createdBy));
  const fulfillmentParam = first(searchParams.fulfillment);
  const fulfillment =
    access.can(PERM.billFulfillment) &&
    (fulfillmentParam === "stock" || fulfillmentParam === "supplier" || fulfillmentParam === "none")
      ? fulfillmentParam
      : null;
  const approvalParam = first(searchParams.approval);
  const approval =
    approvalParam === "pending" || approvalParam === "returned" || approvalParam === "rejected"
      ? approvalParam
      : null;
  const deleted =
    access.canViewDeleted && first(searchParams.deleted) === "only"
      ? "only"
      : null;

  // Agents never see stores, platforms or other agents.
  const [stores, platforms, agents] = await Promise.all([
    access.showStore ? getStores() : Promise.resolve([]),
    access.showPlatform ? getPlatformTypes() : Promise.resolve([]),
    access.canFilterCreator && access.can(PERM.userView)
      ? getAgents().catch(() => [])
      : Promise.resolve([]),
  ]);
  // A ?store= that isn't one of the user's stores means every store.
  const storeId =
    Number.isInteger(store) && stores.some((s) => s.id === store)
      ? store
      : null;
  const createdBy =
    access.canFilterCreator && Number.isInteger(createdByParam) && createdByParam > 0
      ? createdByParam
      : null;
  const initialFilter: BillListFilter = {
    mode: mode === "day" || mode === "month" || mode === "year" ? mode : "all",
    period: first(searchParams.period) ?? null,
    storeId,
    createdBy,
    deleted: deleted === "only",
    fulfillment,
    approval,
  };
  // Users without the shop totals (agents) filter by status on the page, so
  // their summary cards can count every status — fetch all of their bills.
  const showTotals = access.can(PERM.reportView);
  const bills = await getBills({
    storeId,
    createdBy,
    deleted,
    fulfillment,
    approvalStatus: showTotals ? approval : null,
  });
  return (
    <BillListView
      bills={bills}
      stores={stores}
      platforms={platforms}
      agents={agents}
      initialFilter={initialFilter}
      view={{
        showStore: access.showStore,
        showPlatform: access.showPlatform,
        showType: access.showType,
        canViewDeleted: access.canViewDeleted,
        showCreator: access.canFilterCreator,
        showFulfillment: access.can(PERM.billFulfillment),
        showTotals,
      }}
    />
  );
}
