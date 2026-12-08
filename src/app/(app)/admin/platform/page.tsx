import Link from "next/link";
import { ChevronRight, Plus, ShoppingBag } from "lucide-react";
import { getAllPlatformTypes } from "@/lib/api/platform-types";
import PlatformLogo from "@/components/bills/platform-logo";
import TopBar, { PageHeading } from "@/components/ui/top-bar";
import { requireAnyPermission } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";

export default async function PlatformListPage() {
  await requireAnyPermission(PERM.platformManage);
  const platforms = await getAllPlatformTypes();

  return (
    <div className="flex flex-1 flex-col pb-24">
      <TopBar backHref="/admin" />
      <div className="flex flex-col gap-4 px-4">
        <PageHeading eyebrow="ตั้งค่าร้าน" title="จัดการแพลตฟอร์ม" />

        <Link
          href="/admin/platform/new"
          className="mk-btn mk-btn--primary mk-btn--lg mk-btn--block"
        >
          <Plus />
          เพิ่มแพลตฟอร์ม
        </Link>

        {platforms.length > 0 ? (
          <div className="mk-rows">
            {platforms.map((platform) => (
              <Link
                key={platform.id}
                href={`/admin/platform/${platform.id}`}
                className="mk-menurow"
              >
                <PlatformLogo platform={platform} size={40} />
                <span className="mk-menurow__t">
                  <b className="truncate">{platform.name}</b>
                  <small>แก้ไขชื่อและโลโก้</small>
                </span>
                {!platform.isActive && (
                  <span className="mk-badge mk-badge--noslip">ปิดใช้งาน</span>
                )}
                <ChevronRight className="mk-billrow__chev" />
              </Link>
            ))}
          </div>
        ) : (
          <div className="mk-card">
            <div className="mk-empty">
              <div className="mk-empty__ic">
                <ShoppingBag />
              </div>
              <h3>ยังไม่มีแพลตฟอร์ม</h3>
              <p>กด “เพิ่มแพลตฟอร์ม” เพื่อเริ่มต้น</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
