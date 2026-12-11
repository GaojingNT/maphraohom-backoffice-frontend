import RoundView from "@/components/delivery/round-view";
import StockTabs from "@/components/stock/stock-tabs";
import { getDeliveryRound } from "@/lib/api/deliveries";
import { requireAnyPermission } from "@/lib/auth/access";
import { isValidDay } from "@/lib/period";
import { PERM } from "@/lib/permissions";

// รอบส่ง: the bills to ship on one day (?date=YYYY-MM-DD, default today).
export default async function DeliveryRoundPage(props: PageProps<"/stock/delivery">) {
  await requireAnyPermission(PERM.deliveryManage);
  const raw = (await props.searchParams).date;
  const date = Array.isArray(raw) ? raw[0] : raw;
  const round = await getDeliveryRound(isValidDay(date) ? date : undefined);
  return <RoundView round={round} tabs={<StockTabs active="delivery" />} />;
}
