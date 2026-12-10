"use client";

import { useState } from "react";
import { MapPin, Phone } from "lucide-react";
import ImageUploadPanel from "@/components/admin/image-upload-panel";
import CustomerAvatar from "@/components/customers/customer-avatar";
import TopBar, { PageHeading } from "@/components/ui/top-bar";
import {
  deleteCustomerImage,
  uploadCustomerImage,
  type CustomerAddressItem,
  type CustomerDetail,
  type CustomerPhoneItem,
} from "@/lib/api/customers";

// One customer for admins: change or remove the profile photo (saved right
// away) and see the phones and addresses kept from their bills.
export default function CustomerEditView({
  customer: initial,
  phones,
  addresses,
}: {
  customer: CustomerDetail;
  phones: CustomerPhoneItem[];
  addresses: CustomerAddressItem[];
}) {
  const [customer, setCustomer] = useState(initial);

  return (
    <div className="flex flex-1 flex-col pb-24">
      <TopBar backHref="/admin/customers" />
      <div className="flex flex-col gap-4 px-4">
        <div className="flex items-center gap-3">
          <CustomerAvatar name={customer.name} image={customer.image} size={56} />
          <div className="min-w-0">
            <PageHeading eyebrow={`ลูกค้า · C${customer.id}`} title={customer.name} />
          </div>
        </div>

        <ImageUploadPanel
          label="รูปลูกค้า"
          imageUrl={customer.image || null}
          onUpload={(file) => uploadCustomerImage(customer.id, file)}
          onDelete={() => deleteCustomerImage(customer.id)}
          onChange={(image) => setCustomer((c) => ({ ...c, image: image ?? "" }))}
          emptyLabel="แตะเพื่ออัปโหลดรูปลูกค้า"
          deleteBody="จะแสดงเป็นตัวอักษรแรกของชื่อแทน"
          helper="แสดงเป็นรูปโปรไฟล์ข้างชื่อลูกค้าในบิล"
          variant="square"
        />

        {(customer.shopBranch || customer.phone2 || customer.note) && (
          <div className="mk-card mk-card__pad">
            <h2 className="mk-title mb-2">ข้อมูลจากบิลล่าสุด</h2>
            <dl className="flex flex-col gap-1.5 text-sm">
              {customer.shopBranch && (
                <div>
                  <dt className="mk-caption">ชื่อร้าน-สาขา</dt>
                  <dd>{customer.shopBranch}</dd>
                </div>
              )}
              {customer.phone2 && (
                <div>
                  <dt className="mk-caption">เบอร์โทรสำรอง</dt>
                  <dd className="num">{customer.phone2}</dd>
                </div>
              )}
              {customer.note && (
                <div>
                  <dt className="mk-caption">หมายเหตุ</dt>
                  <dd className="whitespace-pre-line">{customer.note}</dd>
                </div>
              )}
            </dl>
          </div>
        )}

        <div className="mk-card mk-card__pad">
          <h2 className="mk-title mb-2">เบอร์โทร</h2>
          {phones.length === 0 ? (
            <p className="mk-caption">ยังไม่มีเบอร์โทร</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {phones.map((p) => (
                <li key={p.id} className="flex items-center gap-2 text-sm">
                  <Phone size={16} className="text-ink-muted" />
                  <span className="num">{p.phone}</span>
                  {p.isDefault && <span className="mk-badge">ค่าเริ่มต้น</span>}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mk-card mk-card__pad">
          <h2 className="mk-title mb-2">ที่อยู่</h2>
          {addresses.length === 0 ? (
            <p className="mk-caption">ยังไม่มีที่อยู่</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {addresses.map((a) => (
                <li key={a.id} className="flex items-start gap-2 text-sm">
                  <MapPin size={16} className="mt-0.5 flex-none text-ink-muted" />
                  <span>{a.address}</span>
                  {a.isDefault && <span className="mk-badge flex-none">ค่าเริ่มต้น</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
