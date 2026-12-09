import { apiFetch } from "@/lib/api/fetch";
import { ApiError, type ApiFieldError } from "@/lib/api/bills";
import type { Agent, AgentDashboard, AgentTargetRow } from "@/lib/types";

// Agents (users with the agent role), their monthly targets and the
// per-agent dashboard — see the backend's agent_module. Every call needs
// the matching permission (user:*, target:manage, dashboard:view:*); the
// pages that use them check it first.

async function throwAgentApiError(res: Response, fallback: string): Promise<never> {
  const body: { code?: string; message?: string; errors?: ApiFieldError[] } | null =
    await res.json().catch(() => null);
  const err = new ApiError(body?.message || fallback, body?.errors ?? []);
  (err as ApiError & { code?: string }).code = body?.code;
  throw err;
}

export async function getAgents(): Promise<Agent[]> {
  const res = await apiFetch(`/agents`, { cache: "no-store" });
  if (!res.ok) await throwAgentApiError(res, "GET /agents failed");
  return res.json();
}

export async function getAgent(id: number): Promise<Agent> {
  const res = await apiFetch(`/agents/${id}`, { cache: "no-store" });
  if (!res.ok) await throwAgentApiError(res, `GET /agents/${id} failed`);
  return res.json();
}

export interface CreateAgentInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  storeId: number;
  phone: string;
  address: string;
  nationalId: string;
}

export async function createAgent(input: CreateAgentInput): Promise<Agent> {
  const res = await apiFetch(`/agents`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) await throwAgentApiError(res, "เพิ่มตัวแทนไม่สำเร็จ");
  return res.json();
}

export interface UpdateAgentInput {
  firstName: string;
  lastName: string;
  email: string;
  storeId: number;
  isActive: boolean;
  phone: string;
  address: string;
  nationalId: string;
}

export async function updateAgent(id: number, input: UpdateAgentInput): Promise<Agent> {
  const res = await apiFetch(`/agents/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) await throwAgentApiError(res, "บันทึกตัวแทนไม่สำเร็จ");
  return res.json();
}

export async function resetAgentPassword(id: number, password: string): Promise<void> {
  const res = await apiFetch(`/agents/${id}/password`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
  if (!res.ok) await throwAgentApiError(res, "ตั้งรหัสผ่านไม่สำเร็จ");
}

export async function getTargets(period: string): Promise<AgentTargetRow[]> {
  const res = await apiFetch(`/agents/targets?period=${encodeURIComponent(period)}`, {
    cache: "no-store",
  });
  if (!res.ok) await throwAgentApiError(res, "GET /agents/targets failed");
  return res.json();
}

// kg is a decimal string in kilograms of coconut meat, e.g. "200".
export async function setTarget(agentId: number, period: string, kg: string): Promise<void> {
  const res = await apiFetch(`/agents/${agentId}/targets/${encodeURIComponent(period)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ targetKg: kg }),
  });
  if (!res.ok) await throwAgentApiError(res, "บันทึกเป้าไม่สำเร็จ");
}

// Gives every agent without a target in `period` last month's. Returns how
// many were created.
export async function copyPreviousTargets(period: string): Promise<number> {
  const res = await apiFetch(`/agents/targets/copy-previous?period=${encodeURIComponent(period)}`, {
    method: "POST",
  });
  if (!res.ok) await throwAgentApiError(res, "คัดลอกเป้าไม่สำเร็จ");
  const body: { created: number } = await res.json();
  return body.created;
}

export async function getAgentDashboard(period: string): Promise<AgentDashboard> {
  const res = await apiFetch(`/dashboard/agents?period=${encodeURIComponent(period)}`, {
    cache: "no-store",
  });
  if (!res.ok) await throwAgentApiError(res, "GET /dashboard/agents failed");
  return res.json();
}

// Thai message for an agent API error.
export function agentErrorMessage(err: unknown, fallback: string): string {
  const e = err as ApiError & { code?: string };
  if (e?.code === "A-3003") return "อีเมลนี้มีผู้ใช้อื่นใช้อยู่แล้ว";
  if (e?.fieldErrors?.some((f) => f.field.toLowerCase().includes("password")))
    return "รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร";
  if (e?.fieldErrors?.some((f) => f.field.toLowerCase().includes("email")))
    return "อีเมลไม่ถูกต้อง";
  if (e?.fieldErrors?.some((f) => f.field.toLowerCase().includes("national")))
    return "เลขบัตรประชาชนไม่ถูกต้อง (13 หลัก)";
  if (e?.fieldErrors?.some((f) => f.field.toLowerCase().includes("phone")))
    return "เบอร์โทรไม่ถูกต้อง";
  if (e?.fieldErrors?.some((f) => f.field.toLowerCase().includes("store")))
    return "เลือกร้านให้ถูกต้อง";
  if (e?.fieldErrors?.length) return "กรอกข้อมูลให้ครบและถูกต้อง";
  return fallback;
}
