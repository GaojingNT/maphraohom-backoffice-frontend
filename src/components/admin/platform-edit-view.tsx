"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, CircleAlert, ImagePlus, RefreshCw, Trash2 } from "lucide-react";
import {
  createPlatformType,
  deletePlatformLogo,
  deletePlatformType,
  updatePlatformType,
  uploadPlatformLogo,
} from "@/lib/api/platform-types";
import { useToast } from "@/components/toast-provider";
import ImageUploadPanel from "@/components/admin/image-upload-panel";
import { ConfirmDelete } from "@/components/ui/overlay";
import TopBar, { PageHeading } from "@/components/ui/top-bar";
import type { AdminPlatformType } from "@/lib/types";

const MAX_LOGO_BYTES = 10 * 1024 * 1024;
const LOGO_TYPES = ["image/jpeg", "image/png", "image/webp"];

// Add (no `platform`) and edit (with `platform`) share this form — a name and
// a logo, nothing else. Code, order and active state are the backend's job.
export default function PlatformEditView({
  platform: initialPlatform,
}: {
  platform?: AdminPlatformType;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const isNew = !initialPlatform;

  const [platform, setPlatform] = useState(initialPlatform);
  const [name, setName] = useState(initialPlatform?.name ?? "");
  const [nameError, setNameError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Add mode only: the logo is picked now and uploaded right after the
  // platform is created (it needs the new platform's id).
  const [pending, setPending] = useState<{ file: File; url: string } | null>(
    null,
  );
  const pendingLogo = pending?.file ?? null;
  const pendingLogoUrl = pending?.url ?? null;

  // Free the preview's object URL when it's replaced, removed or on leave.
  const pendingUrlRef = useRef<string | null>(null);
  useEffect(() => {
    pendingUrlRef.current = pendingLogoUrl;
  }, [pendingLogoUrl]);
  useEffect(
    () => () => {
      if (pendingUrlRef.current) URL.revokeObjectURL(pendingUrlRef.current);
    },
    [],
  );

  function setPendingLogo(file: File | null) {
    if (pendingUrlRef.current) URL.revokeObjectURL(pendingUrlRef.current);
    setPending(file ? { file, url: URL.createObjectURL(file) } : null);
  }

  function pickLogo(file: File | null) {
    if (!file) return;
    if (!LOGO_TYPES.includes(file.type)) {
      showToast("รองรับเฉพาะไฟล์ JPG, PNG, WebP", "error");
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      showToast("ไฟล์ใหญ่เกิน 10 MB", "error");
      return;
    }
    setPendingLogo(file);
  }

  async function handleSubmit() {
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError("กรอกชื่อแพลตฟอร์ม");
      showToast("กรอกข้อมูลให้ครบก่อนบันทึก", "error");
      return;
    }
    if (trimmed.length > 100) {
      setNameError("ชื่อยาวเกิน 100 ตัวอักษร");
      return;
    }
    setNameError(undefined);

    setSubmitting(true);
    try {
      if (platform) {
        const updated = await updatePlatformType(platform.id, trimmed);
        setPlatform(updated);
        showToast("บันทึกแพลตฟอร์มแล้ว");
        router.push("/admin/platform");
        router.refresh();
        return;
      }

      const created = await createPlatformType(trimmed);
      if (pendingLogo) {
        try {
          await uploadPlatformLogo(created.id, pendingLogo);
        } catch (err) {
          // The platform exists already — send them to its page to retry the
          // logo rather than leaving them on a form that would create a copy.
          showToast(
            `เพิ่มแพลตฟอร์มแล้ว แต่อัปโหลดโลโก้ไม่สำเร็จ: ${
              err instanceof Error ? err.message : "ลองใหม่อีกครั้ง"
            }`,
            "error",
          );
          router.replace(`/admin/platform/${created.id}`);
          router.refresh();
          return;
        }
      }
      showToast("เพิ่มแพลตฟอร์มแล้ว");
      router.push("/admin/platform");
      router.refresh();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "บันทึกไม่สำเร็จ",
        "error",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    if (!platform) return;
    setDeleting(true);
    try {
      await deletePlatformType(platform.id);
      showToast("ลบแพลตฟอร์มแล้ว");
      router.push("/admin/platform");
      router.refresh();
    } catch (err) {
      setConfirmDeleteOpen(false);
      showToast(
        err instanceof Error ? err.message : "ลบแพลตฟอร์มไม่สำเร็จ",
        "error",
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col pb-28">
      <TopBar backHref="/admin/platform" />
      <div className="flex flex-col gap-4 px-4">
        <PageHeading
          eyebrow={isNew ? "เพิ่มแพลตฟอร์ม" : "ข้อมูลแพลตฟอร์ม"}
          title={platform?.name ?? "แพลตฟอร์มใหม่"}
        />

        <div className="mk-card mk-card__pad">
          <div className={`mk-field ${nameError ? "has-error" : ""}`}>
            <label htmlFor="platform-name" className="mk-label">
              ชื่อแพลตฟอร์ม <span className="req">*</span>
            </label>
            <input
              id="platform-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setNameError(undefined);
              }}
              placeholder="เช่น Line Shop"
              className="mk-input"
            />
            {nameError && (
              <div className="mk-err">
                <CircleAlert />
                {nameError}
              </div>
            )}
          </div>
        </div>

        {isNew && (
          <div className="mk-card mk-card__pad">
            <h2 className="mk-title mb-2">โลโก้แพลตฟอร์ม</h2>
            {pendingLogoUrl ? (
              <div className="flex items-center gap-3">
                <span className="mk-logotile h-[72px]! w-[72px]! rounded-[18px]!">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={pendingLogoUrl} alt="โลโก้ที่เลือก" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <label className="mk-btn mk-btn--outline cursor-pointer">
                    <RefreshCw />
                    เปลี่ยนรูป
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        pickLogo(e.target.files?.[0] ?? null);
                        e.target.value = "";
                      }}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setPendingLogo(null)}
                    className="mk-btn mk-btn--outline text-error!"
                  >
                    <Trash2 />
                    เอารูปออก
                  </button>
                </div>
              </div>
            ) : (
              <label className="mk-upload">
                <ImagePlus />
                แตะเพื่อเลือกโลโก้
                <small>JPG · PNG · WebP ไม่เกิน 10 MB (ไม่ใส่ก็ได้)</small>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    pickLogo(e.target.files?.[0] ?? null);
                    e.target.value = "";
                  }}
                  className="hidden"
                />
              </label>
            )}
            <div className="mk-help">
              ไม่ใส่โลโก้ จะแสดงเป็นตัวอักษรแรกของชื่อแทน
            </div>
          </div>
        )}

        <div className="mk-grid2">
          <Link
            href="/admin/platform"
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
            {submitting ? "กำลังบันทึก…" : isNew ? "เพิ่ม" : "บันทึก"}
          </button>
        </div>

        {platform && (
          <>
            <ImageUploadPanel
              label="โลโก้แพลตฟอร์ม"
              imageUrl={platform.logoUrl || null}
              onUpload={(file) => uploadPlatformLogo(platform.id, file)}
              onDelete={() => deletePlatformLogo(platform.id)}
              onChange={(logoUrl) =>
                setPlatform((p) => (p ? { ...p, logoUrl: logoUrl ?? "" } : p))
              }
              emptyLabel="แตะเพื่ออัปโหลดโลโก้"
              deleteBody="แพลตฟอร์มนี้จะแสดงเป็นตัวอักษรแรกของชื่อแทน"
              variant="square"
            />

            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="mk-btn mk-btn--outline mk-btn--lg mk-btn--block text-error!"
            >
              <Trash2 />
              ลบแพลตฟอร์มนี้
            </button>

            <ConfirmDelete
              open={confirmDeleteOpen}
              title="ลบแพลตฟอร์มนี้?"
              body="ลบได้เฉพาะแพลตฟอร์มที่ยังไม่มีบิลใช้"
              confirmLabel="ลบแพลตฟอร์ม"
              busy={deleting}
              onConfirm={handleDelete}
              onCancel={() => setConfirmDeleteOpen(false)}
            />
          </>
        )}
      </div>
    </div>
  );
}
