import Link from "next/link";
import {
  ChevronRight,
  LogOut,
  Package,
  ShoppingBag,
  Store as StoreIcon,
  Truck,
  UserRound,
  UserRoundPen,
  Users,
} from "lucide-react";
import { signOutAction } from "@/app/actions/auth";
import { getAccess } from "@/lib/auth/access";
import { hasMenu, PERM } from "@/lib/permissions";

// Settings landing page — a menu of settings sections, each shown only to
// roles that may open it (agents: their own profile only).
export default async function AdminPage() {
  const { profile, access, menuKeys } = await getAccess();
  const showStore =
    hasMenu(menuKeys, "settings.store") && access.can(PERM.storeManage);
  const showPlatform =
    hasMenu(menuKeys, "settings.platform") && access.can(PERM.platformManage);
  const showProducts =
    hasMenu(menuKeys, "settings.products") && access.can(PERM.productManage);
  const showAgents =
    hasMenu(menuKeys, "settings.agents") && access.can(PERM.userView);
  const showCustomers =
    hasMenu(menuKeys, "settings.customers") && access.can(PERM.customerUpdate);
  const fullName = [profile.firstName, profile.lastName]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="flex flex-1 flex-col pb-24">
      <div className="mk-header">
        <div>
          <div className="mk-eyebrow">ตั้งค่า</div>
          <h1 className="mk-h1">จัดการ</h1>
        </div>
      </div>

      <div className="flex flex-col gap-4 px-4">
        <div className="mk-rows">
          <Link href="/admin/profile" className="mk-menurow">
            <span className="mk-menurow__ic">
              <UserRound />
            </span>
            <span className="mk-menurow__t">
              <b>จัดการโปรไฟล์</b>
              <small className="truncate">
                {fullName ? `${fullName} · ` : ""}ชื่อ อีเมล ลายเซ็น
              </small>
            </span>
            <ChevronRight className="mk-billrow__chev" />
          </Link>
          {showAgents && (
          <Link href="/admin/agents" className="mk-menurow">
            <span className="mk-menurow__ic">
              <Users />
            </span>
            <span className="mk-menurow__t">
              <b>จัดการตัวแทน</b>
              <small>เพิ่มตัวแทน ผูกร้าน ตั้งเป้ารายเดือน</small>
            </span>
            <ChevronRight className="mk-billrow__chev" />
          </Link>
          )}
          {showCustomers && (
          <Link href="/admin/customers" className="mk-menurow">
            <span className="mk-menurow__ic">
              <UserRoundPen />
            </span>
            <span className="mk-menurow__t">
              <b>จัดการลูกค้า</b>
              <small>ค้นหาลูกค้า เปลี่ยนรูปโปรไฟล์</small>
            </span>
            <ChevronRight className="mk-billrow__chev" />
          </Link>
          )}
          {showProducts && (
          <Link href="/admin/products" className="mk-menurow">
            <span className="mk-menurow__ic">
              <Package />
            </span>
            <span className="mk-menurow__t">
              <b>จัดการสินค้า</b>
              <small>เพิ่ม แก้ไข สินค้า หน่วย กลุ่ม ลิตรต่อหน่วย</small>
            </span>
            <ChevronRight className="mk-billrow__chev" />
          </Link>
          )}
          {showStore && (
          <Link href="/admin/store" className="mk-menurow">
            <span className="mk-menurow__ic">
              <StoreIcon />
            </span>
            <span className="mk-menurow__t">
              <b>จัดการร้านค้า</b>
              <small>ชื่อ โลโก้ ที่อยู่ เบอร์โทร ของแต่ละร้าน</small>
            </span>
            <ChevronRight className="mk-billrow__chev" />
          </Link>
          )}
          {access.can(PERM.deliveryManage) && (
          <Link href="/admin/delivery" className="mk-menurow">
            <span className="mk-menurow__ic">
              <Truck />
            </span>
            <span className="mk-menurow__t">
              <b>ตั้งค่ารอบส่ง</b>
              <small>เวลาตัดรอบ วันหยุดส่ง</small>
            </span>
            <ChevronRight className="mk-billrow__chev" />
          </Link>
          )}
          {showPlatform && (
          <Link href="/admin/platform" className="mk-menurow">
            <span className="mk-menurow__ic">
              <ShoppingBag />
            </span>
            <span className="mk-menurow__t">
              <b>จัดการแพลตฟอร์ม</b>
              <small>เพิ่ม แก้ไข ลบ ช่องทางขาย เช่น Facebook TikTok</small>
            </span>
            <ChevronRight className="mk-billrow__chev" />
          </Link>
          )}
        </div>

        <form action={signOutAction} className="pt-2">
          <button
            type="submit"
            className="mk-btn mk-btn--outline mk-btn--lg mk-btn--block text-error!"
          >
            <LogOut />
            ออกจากระบบ
          </button>
          <p className="mk-caption mt-2 text-center">
            เข้าสู่ระบบในชื่อ {profile.email}
          </p>
        </form>
      </div>
    </div>
  );
}
