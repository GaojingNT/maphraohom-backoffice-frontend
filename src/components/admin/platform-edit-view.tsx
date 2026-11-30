"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, CircleAlert, Trash2 } from "lucide-react";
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

const CODE_PATTERN = /^[a-z0-9][a-z0-9_-]{0,29}$/;

// Create (no `platform`) and edit (with `platform`) share this form. The logo
// needs an id, so after creating we land on the edit page where it can be
// uploaded.
export default function PlatformEditView({
  platform: initialPlatform,
}: {
  platform?: AdminPlatformType;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const isNew = !initialPlatform;

  const [platform, setPlatform] = useState(initialPlatform);
  const [code, setCode] = useState(initialPlatform?.code ?? "");
  const [name, setName] = useState(initialPlatform?.name ?? "");
  const [sortOrder, setSortOrder] = useState(
    String(initialPlatform?.sortOrder ?? 0),
  );
  const [isActive, setIsActive] = useState(initialPlatform?.isActive ?? true);
  const [codeError, setCodeError] = useState<string | undefined>();
  const [nameError, setNameError] = useState<string | undefined>();
  const [sortError, setSortError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleSubmit() {
    let invalid = false;

    const trimmedCode = code.trim().toLowerCase();
    if (isNew && !CODE_PATTERN.test(trimmedCode)) {
      setCodeError("ใช้ a-z 0-9 - _ ไม่เกิน 30 ตัว");
      invalid = true;
    } else {
      setCodeError(undefined);
    }

    if (!name.trim()) {
      setNameError("กรอกชื่อแพลตฟอร์ม");
      invalid = true;
    } else if (name.trim().length > 100) {
      setNameError("ชื่อยาวเกิน 100 ตัวอักษร");
      invalid = true;
    } else {
      setNameError(undefined);
    }

    const sort = Number(sortOrder);
    if (sortOrder.trim() === "" || !Number.isInteger(sort)) {
      setSortError("กรอกเป็นจำนวนเต็ม");
      invalid = true;
    } else {
      setSortError(undefined);
    }

    if (invalid) {
      showToast("กรอกข้อมูลให้ครบก่อนบันทึก", "error");
      return;
    }

    setSubmitting(true);
    try {
      if (platform) {
        const updated = await updatePlatformType(platform.id, {
          name: name.trim(),
          sortOrder: sort,
          isActive,
        });
        setPlatform(updated);
        showToast("บันทึกแพลตฟอร์มแล้ว");
        router.push("/admin/platform");
        router.refresh();
      } else {
        const created = await createPlatformType({
          code: trimmedCode,
          name: name.trim(),
          sortOrder: sort,
          isActive,
        });
        showToast("เพิ่มแพลตฟอร์มแล้ว — อัปโหลดโลโก้ต่อได้เลย");
        router.replace(`/admin/platform/${created.id}`);
        router.refresh();
      }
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
          <div className={`mk-field ${codeError ? "has-error" : ""}`}>
            <label htmlFor="platform-code" className="mk-label">
              รหัส {isNew && <span className="req">*</span>}
            </label>
            <input
              id="platform-code"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setCodeError(undefined);
              }}
              disabled={!isNew}
              placeholder="เช่น line-shop"
              autoCapitalize="none"
              autoComplete="off"
              className="mk-input num"
            />
            {codeError && (
              <div className="mk-err">
                <CircleAlert />
                {codeError}
              </div>
            )}
            <div className="mk-help">
              {isNew
                ? "ตัวพิมพ์เล็ก a-z 0-9 - _ ใช้อ้างอิงในระบบ ตั้งแล้วแก้ไม่ได้"
                : "รหัสแก้ไขไม่ได้"}
            </div>
          </div>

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

          <div className={`mk-field ${sortError ? "has-error" : ""}`}>
            <label htmlFor="platform-sort" className="mk-label">
              ลำดับที่แสดง
            </label>
            <input
              id="platform-sort"
              value={sortOrder}
              onChange={(e) => {
                setSortOrder(e.target.value);
                setSortError(undefined);
              }}
              type="number"
              inputMode="numeric"
              step={1}
              className="mk-input num"
            />
            {sortError && (
              <div className="mk-err">
                <CircleAlert />
                {sortError}
              </div>
            )}
            <div className="mk-help">เลขน้อยแสดงก่อน</div>
          </div>

          <div className="mk-field">
            <span className="mk-label">สถานะ</span>
            <div className="flex gap-2">
              <button
                type="button"
                className="mk-chip mk-chip--sm"
                aria-pressed={isActive}
                onClick={() => setIsActive(true)}
              >
                เปิดใช้งาน
              </button>
              <button
                type="button"
                className="mk-chip mk-chip--sm"
                aria-pressed={!isActive}
                onClick={() => setIsActive(false)}
              >
                ปิดใช้งาน
              </button>
            </div>
            <div className="mk-help">
              ปิดใช้งานแล้วจะไม่แสดงให้เลือกตอนสร้างบิลใหม่ บิลเดิมที่ใช้แพลตฟอร์มนี้ยังแสดงตามเดิม
            </div>
          </div>
        </div>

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

        {platform ? (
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
              body="ลบได้เฉพาะแพลตฟอร์มที่ยังไม่มีบิลใช้ ถ้ามีบิลใช้แล้วให้เปลี่ยนเป็นปิดใช้งานแทน"
              confirmLabel="ลบแพลตฟอร์ม"
              busy={deleting}
              onConfirm={handleDelete}
              onCancel={() => setConfirmDeleteOpen(false)}
            />
          </>
        ) : (
          <p className="mk-caption text-center">
            บันทึกแล้วจึงอัปโหลดโลโก้ได้
          </p>
        )}
      </div>
    </div>
  );
}
