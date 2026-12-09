import { notFound } from "next/navigation";
import ProductEditView from "@/components/admin/product-edit-view";
import { getProduct } from "@/lib/api/products";
import { requireAnyPermission } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";

export default async function EditProductPage(
  props: PageProps<"/admin/products/[id]">,
) {
  await requireAnyPermission(PERM.productManage);
  const { id } = await props.params;
  const productId = Number(id);
  if (!Number.isInteger(productId)) notFound();

  let product;
  try {
    product = await getProduct(productId);
  } catch {
    notFound();
  }
  return <ProductEditView product={product} />;
}
