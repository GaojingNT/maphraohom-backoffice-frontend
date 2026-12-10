import { notFound } from "next/navigation";
import CustomerEditView from "@/components/admin/customer-edit-view";
import {
  getCustomer,
  getCustomerAddresses,
  getCustomerPhones,
} from "@/lib/api/customers";
import { requireAnyPermission } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";

export default async function CustomerEditPage(
  props: PageProps<"/admin/customers/[id]">,
) {
  await requireAnyPermission(PERM.customerUpdate);
  const { id } = await props.params;
  const customerId = Number(id);
  if (!Number.isInteger(customerId)) notFound();

  let customer;
  try {
    customer = await getCustomer(customerId);
  } catch {
    notFound();
  }
  const [phones, addresses] = await Promise.all([
    getCustomerPhones(customerId).catch(() => []),
    getCustomerAddresses(customerId).catch(() => []),
  ]);

  return <CustomerEditView customer={customer} phones={phones} addresses={addresses} />;
}
