import ProductEditView from "@/components/admin/product-edit-view";
import { requireAnyPermission } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";

export default async function NewProductPage() {
  await requireAnyPermission(PERM.productManage);
  return <ProductEditView />;
}
