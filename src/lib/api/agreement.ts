import { apiFetch } from "@/lib/api/fetch";
import { ApiError, type ApiFieldError } from "@/lib/api/bills";
import type { AgreementStatus } from "@/lib/types";

// The agent agreement (หนังสือข้อตกลงการทำงานออนไลน์) — backend
// agreement_module. An agent fills it in and signs on first sign-in; the
// backend refuses their other requests until then (403 AGR-1001). The
// details live on the user; each signing keeps a frozen snapshot (data)
// that the PDF prints.

export interface AgreementData {
  firstName: string;
  lastName: string;
  nickname: string;
  birthDate: string; // YYYY-MM-DD (ค.ศ.)
  nationalId: string;
  phone: string;
  lineId: string;
  address: string;
  emergencyName: string;
  emergencyRelation: string;
  emergencyPhone: string;
  bankName: string;
  bankBranch: string;
  bankAccountNo: string;
  bankAccountName: string;
  // Private object keys (agreements/<userID>/…) and their URLs.
  bankBookImage: string;
  idCardImage: string;
}

export interface AgreementDataView extends AgreementData {
  bankBookImageUrl: string;
  idCardImageUrl: string;
}

export interface AgreementRecord {
  id: number;
  version: string;
  status: "signed" | "verified" | "reopened";
  acceptTerms: boolean;
  acceptPdpa: boolean;
  certifyBank: boolean;
  signedName: string;
  signedAt: string;
  ipAddress: string;
  userAgent: string;
  verifiedAt: string | null;
  verifiedBy: string;
  reopenedAt: string | null;
  reopenedBy: string;
  reopenNote: string;
  data: AgreementDataView;
}

export interface MyAgreement {
  required: boolean;
  version: string;
  latest: AgreementRecord | null;
  // Full while required (to prefill the form); account and ID masked after.
  data: AgreementDataView;
}

export interface AgentAgreement {
  required: boolean;
  status: AgreementStatus;
  version: string;
  current: AgreementDataView;
  history: AgreementRecord[]; // newest first
}

export interface SubmitAgreementInput extends AgreementData {
  acceptTerms: boolean;
  acceptPdpa: boolean;
  certifyBank: boolean;
  signedName: string;
}

export type AgreementFileKind = "bank_book" | "id_card";

async function throwApiError(res: Response, fallback: string): Promise<never> {
  const body: { code?: string; message?: string; errors?: ApiFieldError[] } | null =
    await res.json().catch(() => null);
  const err = new ApiError(fallback, body?.errors ?? []);
  (err as ApiError & { code?: string }).code = body?.code;
  throw err;
}

export async function getMyAgreement(): Promise<MyAgreement> {
  const res = await apiFetch(`/me/agreement`, { cache: "no-store" });
  if (!res.ok) await throwApiError(res, "โหลดข้อตกลงไม่สำเร็จ");
  return res.json();
}

export async function uploadAgreementFile(
  kind: AgreementFileKind,
  file: File,
): Promise<{ key: string; url: string }> {
  const form = new FormData();
  form.append("kind", kind);
  form.append("file", file);
  const res = await apiFetch(`/me/agreement/files`, { method: "POST", body: form });
  if (!res.ok) await throwApiError(res, "อัปโหลดรูปไม่สำเร็จ");
  return res.json();
}

export async function submitAgreement(input: SubmitAgreementInput): Promise<MyAgreement> {
  const res = await apiFetch(`/me/agreement`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) await throwApiError(res, "ส่งข้อตกลงไม่สำเร็จ");
  return res.json();
}

export async function getAgentAgreement(agentId: number): Promise<AgentAgreement> {
  const res = await apiFetch(`/agents/${agentId}/agreement`, { cache: "no-store" });
  if (!res.ok) await throwApiError(res, "โหลดข้อตกลงของตัวแทนไม่สำเร็จ");
  return res.json();
}

export async function verifyAgentAgreement(agentId: number): Promise<void> {
  const res = await apiFetch(`/agents/${agentId}/agreement/verify`, { method: "POST" });
  if (!res.ok) await throwApiError(res, "บันทึกการตรวจเอกสารไม่สำเร็จ");
}

export async function reopenAgentAgreement(agentId: number, note: string): Promise<void> {
  const res = await apiFetch(`/agents/${agentId}/agreement/reopen`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ note }),
  });
  if (!res.ok) await throwApiError(res, "ขอให้กรอกใหม่ไม่สำเร็จ");
}

export const AGREEMENT_STATUS_LABEL: Record<AgreementStatus, string> = {
  none: "ยังไม่กรอกข้อตกลง",
  signed: "ยืนยันแล้ว · รอตรวจเอกสาร",
  verified: "ยืนยันแล้ว · ตรวจเอกสารแล้ว",
  reopened: "รอกรอกใหม่",
  outdated: "รอยืนยันข้อตกลงฉบับใหม่",
};

// "1234567890" → "123-4-56789-0" (Thai 10-digit style); other lengths as is.
export function formatAccountNo(no: string): string {
  return /^[0-9x]{10}$/.test(no)
    ? `${no.slice(0, 3)}-${no.slice(3, 4)}-${no.slice(4, 9)}-${no.slice(9)}`
    : no;
}
