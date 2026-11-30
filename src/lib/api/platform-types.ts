import { apiFetch } from "@/lib/api/fetch";
import type { AdminPlatformType, PlatformType } from "@/lib/types";

// Active sales platforms (Facebook, TikTok, ...) in display order — GET
// /platform-types. Returns [] instead of throwing so the bill pages still
// work against a backend that doesn't have platforms yet (the picker and
// filter just don't show).
export async function getPlatformTypes(): Promise<PlatformType[]> {
  try {
    const res = await apiFetch(`/platform-types`, { cache: "no-store" });
    if (!res.ok) return [];
    return await res.json();
  } catch {
    return [];
  }
}

// --- Settings page (CRUD) ---------------------------------------------------

// The backend hides error messages in production, so map the error `code`
// to Thai text here instead of relying on `message`.
const ERROR_MESSAGES: Record<string, string> = {
  "PLATFORM-1001": "รหัสนี้ถูกใช้แล้ว ลองรหัสอื่น",
  "PLATFORM-1002":
    "แพลตฟอร์มนี้ถูกใช้ในบิลแล้ว ลบไม่ได้ — ปิดการใช้งานแทน",
  "STORE-1001": "รองรับเฉพาะไฟล์ JPG, PNG, WebP",
  "STORE-1002": "ไฟล์ใหญ่เกิน 10 MB",
};

async function throwPlatformApiError(
  res: Response,
  fallback: string,
): Promise<never> {
  const body: { code?: string; message?: string } | null = await res
    .json()
    .catch(() => null);
  throw new Error(
    (body?.code && ERROR_MESSAGES[body.code]) || body?.message || fallback,
  );
}

// Every platform including inactive ones, in display order.
export async function getAllPlatformTypes(): Promise<AdminPlatformType[]> {
  const res = await apiFetch(`/platform-types?all=true`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(
      `GET /platform-types?all=true failed with status ${res.status}`,
    );
  }
  return await res.json();
}

export async function getPlatformType(id: number): Promise<AdminPlatformType> {
  const res = await apiFetch(`/platform-types/${id}`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`GET /platform-types/${id} failed with status ${res.status}`);
  }
  return await res.json();
}

export interface CreatePlatformTypeInput {
  code: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
}

export async function createPlatformType(
  input: CreatePlatformTypeInput,
): Promise<AdminPlatformType> {
  const res = await apiFetch(`/platform-types`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) await throwPlatformApiError(res, "เพิ่มแพลตฟอร์มไม่สำเร็จ");
  return await res.json();
}

export interface UpdatePlatformTypeInput {
  name: string;
  sortOrder: number;
  isActive: boolean;
}

// The code is fixed once created, so it isn't part of an update.
export async function updatePlatformType(
  id: number,
  input: UpdatePlatformTypeInput,
): Promise<AdminPlatformType> {
  const res = await apiFetch(`/platform-types/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) await throwPlatformApiError(res, "บันทึกไม่สำเร็จ");
  return await res.json();
}

// Refused (409) when any bill uses the platform — deactivate it instead.
export async function deletePlatformType(id: number): Promise<void> {
  const res = await apiFetch(`/platform-types/${id}`, { method: "DELETE" });
  if (!res.ok) await throwPlatformApiError(res, "ลบแพลตฟอร์มไม่สำเร็จ");
}

// The logo is attached/replaced/removed through its own endpoints, saved
// immediately — same split as a store's logo.
export async function uploadPlatformLogo(
  id: number,
  file: File,
): Promise<string> {
  const form = new FormData();
  form.set("logo", file);
  const res = await apiFetch(`/platform-types/${id}/logo`, {
    method: "PUT",
    body: form,
  });
  if (!res.ok) await throwPlatformApiError(res, "อัปโหลดโลโก้ไม่สำเร็จ");
  const body: { logoUrl: string } = await res.json();
  return body.logoUrl;
}

export async function deletePlatformLogo(id: number): Promise<void> {
  const res = await apiFetch(`/platform-types/${id}/logo`, {
    method: "DELETE",
  });
  if (!res.ok) await throwPlatformApiError(res, "ลบโลโก้ไม่สำเร็จ");
}
