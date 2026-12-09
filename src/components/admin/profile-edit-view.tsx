"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, CircleAlert } from "lucide-react";
import {
  deleteAvatarAction,
  deleteSignatureAction,
  updateProfileAction,
  uploadAvatarAction,
  uploadSignatureAction,
} from "@/app/actions/auth";
import { useToast } from "@/components/toast-provider";
import ImageUploadPanel from "@/components/admin/image-upload-panel";
import ChangePasswordPanel from "@/components/admin/change-password-panel";
import TopBar, { PageHeading } from "@/components/ui/top-bar";
import {
  formatNationalId,
  isValidNationalId,
  isValidPhone,
  normalizeNationalId,
} from "@/lib/national-id";
import type { Profile } from "@/lib/types";

// Loose on purpose — the backend's validator is the real check; this only
// catches obvious typos before a round-trip.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ImageUploadPanel expects throwing callbacks; the Server Actions return
// { ok, error } instead (see app/actions/auth.ts), so adapt them here.
function uploader(
  field: "signature" | "avatar",
  action: (form: FormData) => Promise<{ ok: true; data: string } | { ok: false; error: string }>,
) {
  return async (file: File): Promise<string> => {
    const form = new FormData();
    form.set(field, file);
    const result = await action(form);
    if (!result.ok) throw new Error(result.error);
    return result.data;
  };
}

function remover(action: () => Promise<{ ok: true } | { ok: false; error: string }>) {
  return async (): Promise<void> => {
    const result = await action();
    if (!result.ok) throw new Error(result.error);
  };
}

type Errors = Partial<Record<"email" | "phone" | "nationalId", string>>;

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div className="mk-err">
      <CircleAlert />
      {message}
    </div>
  );
}

// Everyone edits their own name, phone, picture, signature and password.
// Email, address and national ID are edited here only by admins
// (canEditIdentity); for anyone else email and address are shown
// read-only and the national ID isn't shown at all (the API never sends it
// to them).
export default function ProfileEditView({
  profile,
  canEditIdentity,
}: {
  profile: Profile;
  canEditIdentity: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [firstName, setFirstName] = useState(profile.firstName);
  const [lastName, setLastName] = useState(profile.lastName);
  const [phone, setPhone] = useState(profile.phone);
  const [email, setEmail] = useState(profile.email);
  const [address, setAddress] = useState(profile.address);
  const [nationalId, setNationalId] = useState(
    profile.nationalId ? formatNationalId(profile.nationalId) : "",
  );
  const [signature, setSignature] = useState(profile.signature);
  const [avatar, setAvatar] = useState(profile.avatar);
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);

  function validate(): Errors {
    const next: Errors = {};
    if (!isValidPhone(phone)) next.phone = "เบอร์โทรใช้ได้เฉพาะตัวเลข - + ( ) และเว้นวรรค";
    if (canEditIdentity) {
      const trimmedEmail = email.trim();
      if (!trimmedEmail) next.email = "กรอกอีเมล";
      else if (!EMAIL_PATTERN.test(trimmedEmail)) next.email = "รูปแบบอีเมลไม่ถูกต้อง";
      const id = normalizeNationalId(nationalId);
      if (id && !isValidNationalId(id)) next.nationalId = "เลขบัตรประชาชนไม่ถูกต้อง (13 หลัก)";
    }
    return next;
  }

  async function handleSubmit() {
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0) {
      showToast("กรอกข้อมูลให้ถูกต้องก่อนบันทึก", "error");
      return;
    }

    setSubmitting(true);
    try {
      const result = await updateProfileAction({
        firstName,
        lastName,
        phone,
        ...(canEditIdentity
          ? { email: email.trim(), address, nationalId: normalizeNationalId(nationalId) }
          : {}),
      });
      if (!result.ok) {
        showToast(result.error, "error");
        return;
      }
      showToast("บันทึกโปรไฟล์แล้ว");
      router.push("/admin/profile");
    } finally {
      setSubmitting(false);
    }
  }

  const fieldClass = (err?: string) => `mk-field ${err ? "has-error" : ""}`;

  return (
    <div className="flex flex-1 flex-col pb-28">
      <TopBar backHref="/admin/profile" />
      <div className="flex flex-col gap-4 px-4">
        <PageHeading eyebrow="โปรไฟล์" title="แก้ไขโปรไฟล์" />

        {/* Saves on its own, like the signature below. */}
        <ImageUploadPanel
          label="รูปโปรไฟล์"
          imageUrl={avatar || null}
          onUpload={uploader("avatar", uploadAvatarAction)}
          onDelete={remover(deleteAvatarAction)}
          onChange={(url) => setAvatar(url ?? "")}
          emptyLabel="แตะเพื่ออัปโหลดรูปโปรไฟล์"
          deleteBody="จะแสดงเป็นไอคอนแทนรูป"
          variant="square"
        />

        <div className="mk-card mk-card__pad">
          <div className="mk-grid2">
            <div className="mk-field">
              <label htmlFor="profile-first-name" className="mk-label">
                ชื่อ
              </label>
              <input
                id="profile-first-name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="ชื่อ"
                autoComplete="given-name"
                maxLength={100}
                className="mk-input"
              />
            </div>
            <div className="mk-field">
              <label htmlFor="profile-last-name" className="mk-label">
                นามสกุล
              </label>
              <input
                id="profile-last-name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="นามสกุล"
                autoComplete="family-name"
                maxLength={100}
                className="mk-input"
              />
            </div>
          </div>

          <div className={`${fieldClass(errors.phone)} mt-4`}>
            <label htmlFor="profile-phone" className="mk-label">
              เบอร์โทร
            </label>
            <input
              id="profile-phone"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                setErrors((x) => ({ ...x, phone: undefined }));
              }}
              placeholder="เช่น 0812345678"
              autoComplete="tel"
              maxLength={30}
              className="mk-input num"
            />
            <FieldError message={errors.phone} />
          </div>

          {canEditIdentity ? (
            <>
              <div className={`${fieldClass(errors.email)} mt-4`}>
                <label htmlFor="profile-email" className="mk-label">
                  อีเมล <span className="req">*</span>
                </label>
                <input
                  id="profile-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setErrors((x) => ({ ...x, email: undefined }));
                  }}
                  placeholder="name@example.com"
                  autoComplete="email"
                  inputMode="email"
                  maxLength={100}
                  className="mk-input"
                />
                <FieldError message={errors.email} />
                <div className="mk-help">ใช้อีเมลนี้เข้าสู่ระบบ</div>
              </div>
              <div className="mk-field mt-4">
                <label htmlFor="profile-address" className="mk-label">
                  ที่อยู่
                </label>
                <textarea
                  id="profile-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  rows={2}
                  placeholder="บ้านเลขที่ ตำบล อำเภอ จังหวัด"
                  className="mk-input"
                />
              </div>
              <div className={`${fieldClass(errors.nationalId)} mt-4`}>
                <label htmlFor="profile-national-id" className="mk-label">
                  เลขบัตรประชาชน
                </label>
                <input
                  id="profile-national-id"
                  inputMode="numeric"
                  value={nationalId}
                  onChange={(e) => {
                    setNationalId(e.target.value);
                    setErrors((x) => ({ ...x, nationalId: undefined }));
                  }}
                  placeholder="13 หลัก"
                  autoComplete="off"
                  maxLength={17}
                  className="mk-input num"
                />
                <FieldError message={errors.nationalId} />
              </div>
            </>
          ) : (
            <dl className="mk-dl mt-4">
              <div>
                <dt>อีเมล</dt>
                <dd className="break-all">{profile.email || "—"}</dd>
              </div>
              <div>
                <dt>ที่อยู่</dt>
                <dd className="whitespace-pre-line">{profile.address || "—"}</dd>
              </div>
              <p className="mk-help">อีเมลและที่อยู่ แก้ไขได้โดยผู้ดูแลระบบ</p>
            </dl>
          )}

          <ChangePasswordPanel email={profile.email} />
        </div>

        <div className="mk-grid2">
          <Link
            href="/admin/profile"
            className="mk-btn mk-btn--outline mk-btn--lg"
          >
            ยกเลิก
          </Link>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className="mk-btn mk-btn--primary mk-btn--lg"
          >
            {submitting ? <span className="mk-spin" /> : <Check />}
            {submitting ? "กำลังบันทึก…" : "บันทึก"}
          </button>
        </div>

        {/* Saves on its own — kept out of the form above so "ยกเลิก" is never
            mistaken for undoing a signature change. */}
        <ImageUploadPanel
          label="ลายเซ็น"
          imageUrl={signature || null}
          onUpload={uploader("signature", uploadSignatureAction)}
          onDelete={remover(deleteSignatureAction)}
          onChange={(url) => setSignature(url ?? "")}
          emptyLabel="แตะเพื่ออัปโหลดลายเซ็น"
          deleteBody="ใบเสร็จที่ส่งออกหลังจากนี้จะเว้นช่องลายเซ็นว่างไว้"
          helper="ใช้พิมพ์บนใบเสร็จ/ใบสำคัญจ่ายที่คุณออก"
        />
      </div>
    </div>
  );
}
