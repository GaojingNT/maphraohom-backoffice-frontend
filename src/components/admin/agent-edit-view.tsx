"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, CircleAlert, KeyRound } from "lucide-react";
import {
  agentErrorMessage,
  createAgent,
  resetAgentPassword,
  updateAgent,
} from "@/lib/api/agents";
import { useToast } from "@/components/toast-provider";
import PasswordInput from "@/components/password-input";
import TopBar, { PageHeading } from "@/components/ui/top-bar";
import Avatar from "@/components/ui/avatar";
import {
  formatNationalId,
  isValidNationalId,
  isValidPhone,
  normalizeNationalId,
} from "@/lib/national-id";
import type { Agent, Store } from "@/lib/types";

type Errors = Partial<
  Record<"firstName" | "email" | "password" | "storeId" | "phone" | "nationalId", string>
>;

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div className="mk-err">
      <CircleAlert />
      {message}
    </div>
  );
}

// Create (no `agent`) or edit an agent: name, email, the one store they
// issue bills for, and whether they can sign in. On create the admin also
// sets their first password; on edit it can be reset separately.
export default function AgentEditView({
  agent,
  stores,
  agreementPanel,
}: {
  agent?: Agent;
  stores: Store[];
  // The agent agreement (status, bank account, documents) — edit only.
  agreementPanel?: React.ReactNode;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const isEditing = !!agent;

  const [firstName, setFirstName] = useState(agent?.firstName ?? "");
  const [lastName, setLastName] = useState(agent?.lastName ?? "");
  const [email, setEmail] = useState(agent?.email ?? "");
  const [password, setPassword] = useState("");
  const [storeId, setStoreId] = useState<number | null>(
    agent?.store?.id ?? (stores.length === 1 ? stores[0].id : null),
  );
  const [isActive, setIsActive] = useState(agent?.isActive ?? true);
  const [phone, setPhone] = useState(agent?.phone ?? "");
  const [address, setAddress] = useState(agent?.address ?? "");
  const [nationalId, setNationalId] = useState(
    agent?.nationalId ? formatNationalId(agent.nationalId) : "",
  );
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);

  const [newPassword, setNewPassword] = useState("");
  const [resetting, setResetting] = useState(false);

  function validate(): Errors {
    const next: Errors = {};
    if (!firstName.trim()) next.firstName = "กรอกชื่อ";
    if (!email.trim()) next.email = "กรอกอีเมล";
    if (!isEditing && password.length < 8)
      next.password = "รหัสผ่านอย่างน้อย 8 ตัวอักษร";
    if (storeId == null) next.storeId = "เลือกร้านที่ตัวแทนสังกัด";
    if (!isValidPhone(phone)) next.phone = "เบอร์โทรใช้ได้เฉพาะตัวเลข - + ( ) และเว้นวรรค";
    const id = normalizeNationalId(nationalId);
    if (id && !isValidNationalId(id)) next.nationalId = "เลขบัตรประชาชนไม่ถูกต้อง (13 หลัก)";
    return next;
  }

  async function handleSubmit() {
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0) {
      showToast("กรอกข้อมูลให้ครบก่อนบันทึก", "error");
      return;
    }
    setSubmitting(true);
    try {
      const base = {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        storeId: storeId!,
        phone: phone.trim(),
        address: address.trim(),
        nationalId: normalizeNationalId(nationalId),
      };
      if (isEditing) {
        await updateAgent(agent.id, { ...base, isActive });
        showToast("บันทึกข้อมูลตัวแทนแล้ว");
      } else {
        await createAgent({ ...base, password });
        showToast("เพิ่มตัวแทนแล้ว");
      }
      router.push("/admin/agents");
      router.refresh();
    } catch (err) {
      showToast(agentErrorMessage(err, "บันทึกไม่สำเร็จ"), "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetPassword() {
    if (!agent) return;
    if (newPassword.length < 8) {
      showToast("รหัสผ่านอย่างน้อย 8 ตัวอักษร", "error");
      return;
    }
    setResetting(true);
    try {
      await resetAgentPassword(agent.id, newPassword);
      setNewPassword("");
      showToast("ตั้งรหัสผ่านใหม่แล้ว");
    } catch (err) {
      showToast(agentErrorMessage(err, "ตั้งรหัสผ่านไม่สำเร็จ"), "error");
    } finally {
      setResetting(false);
    }
  }

  const fieldClass = (err?: string) => `mk-field ${err ? "has-error" : ""}`;

  return (
    <div className="flex flex-1 flex-col pb-28">
      <TopBar backHref="/admin/agents" />
      <div className="flex flex-col gap-4 px-4">
        <div className="flex items-center gap-3">
          {isEditing && <Avatar src={agent.avatar} size={56} alt="รูปโปรไฟล์" />}
          <PageHeading
            eyebrow="ตัวแทนขาย"
            title={isEditing ? [agent.firstName, agent.lastName].filter(Boolean).join(" ") || agent.email : "เพิ่มตัวแทน"}
          />
        </div>
        {isEditing && (
          <p className="mk-caption -mt-2">
            สร้างโดย {agent.createdBy?.name || "— (ไม่มีข้อมูล)"} · ผู้มีอำนาจลงนามบนใบเสร็จของตัวแทนคนนี้
            {!agent.createdBy && " จะเว้นว่างไว้"}
          </p>
        )}
        {agreementPanel}

        <div className="mk-card mk-card__pad">
          <div className={fieldClass(errors.firstName)}>
            <label htmlFor="agent-first" className="mk-label">
              ชื่อ <span className="req">*</span>
            </label>
            <input
              id="agent-first"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="mk-input"
              autoComplete="off"
            />
            <FieldError message={errors.firstName} />
          </div>
          <div className="mk-field">
            <label htmlFor="agent-last" className="mk-label">
              นามสกุล
            </label>
            <input
              id="agent-last"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="mk-input"
              autoComplete="off"
            />
          </div>
          <div className={fieldClass(errors.email)}>
            <label htmlFor="agent-email" className="mk-label">
              อีเมล (ใช้เข้าสู่ระบบ) <span className="req">*</span>
            </label>
            <input
              id="agent-email"
              type="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mk-input"
              autoComplete="off"
            />
            <FieldError message={errors.email} />
          </div>
          {!isEditing && (
            <div className={fieldClass(errors.password)}>
              <label htmlFor="agent-password" className="mk-label">
                รหัสผ่านเริ่มต้น <span className="req">*</span>
              </label>
              <PasswordInput
                id="agent-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
              />
              <div className="mk-help">อย่างน้อย 8 ตัวอักษร — แจ้งตัวแทนให้เปลี่ยนเองภายหลัง</div>
              <FieldError message={errors.password} />
            </div>
          )}
          <div className={fieldClass(errors.phone)}>
            <label htmlFor="agent-phone" className="mk-label">
              เบอร์โทร
            </label>
            <input
              id="agent-phone"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mk-input num"
              maxLength={30}
              autoComplete="off"
            />
            <div className="mk-help">ตัวแทนแก้เบอร์โทรของตัวเองได้</div>
            <FieldError message={errors.phone} />
          </div>
          <div className="mk-field">
            <label htmlFor="agent-address" className="mk-label">
              ที่อยู่
            </label>
            <textarea
              id="agent-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              rows={2}
              placeholder="บ้านเลขที่ ตำบล อำเภอ จังหวัด"
              className="mk-input"
            />
          </div>
          <div className={fieldClass(errors.nationalId)}>
            <label htmlFor="agent-national-id" className="mk-label">
              เลขบัตรประชาชน
            </label>
            <input
              id="agent-national-id"
              inputMode="numeric"
              value={nationalId}
              onChange={(e) => setNationalId(e.target.value)}
              placeholder="13 หลัก"
              className="mk-input num"
              maxLength={17}
              autoComplete="off"
            />
            <div className="mk-help">ตัวแทนจะไม่เห็นเลขนี้ในระบบ</div>
            <FieldError message={errors.nationalId} />
          </div>
          <div className={fieldClass(errors.storeId)}>
            <label htmlFor="agent-store" className="mk-label">
              ร้านที่สังกัด <span className="req">*</span>
            </label>
            <select
              id="agent-store"
              value={storeId ?? ""}
              onChange={(e) => setStoreId(e.target.value ? Number(e.target.value) : null)}
              className="mk-input"
            >
              <option value="">— เลือกร้าน —</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <div className="mk-help">
              บิลทุกใบที่ตัวแทนออกจะเป็นของร้านนี้ ตัวแทนจะไม่เห็นชื่อร้านในระบบ
            </div>
            <FieldError message={errors.storeId} />
          </div>
          {isEditing && (
            <label className="mk-field flex items-center gap-3">
              <input
                type="checkbox"
                checked={isActive}
                aria-label="เปิดใช้งานตัวแทน"
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-5 w-5"
              />
              <span>
                <b>เปิดใช้งาน</b>
                <span className="mk-help block">
                  ปิดแล้วตัวแทนจะเข้าสู่ระบบไม่ได้ บิลและลูกค้าที่เคยสร้างยังอยู่ครบ
                </span>
              </span>
            </label>
          )}
        </div>

        <div className="mk-grid2">
          <Link href="/admin/agents" className="mk-btn mk-btn--outline mk-btn--lg">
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

        {isEditing && (
          <div className="mk-card mk-card__pad">
            <h2 className="mk-title mb-2">ตั้งรหัสผ่านใหม่</h2>
            <div className="mk-field">
              <label htmlFor="agent-new-password" className="mk-label">
                รหัสผ่านใหม่
              </label>
              <PasswordInput
                id="agent-new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
              />
              <div className="mk-help">ใช้เมื่อตัวแทนลืมรหัสผ่าน — อย่างน้อย 8 ตัวอักษร</div>
            </div>
            <button
              type="button"
              onClick={handleResetPassword}
              disabled={resetting || !newPassword}
              className="mk-btn mk-btn--outline mk-btn--block"
            >
              {resetting ? <span className="mk-spin" /> : <KeyRound />}
              ตั้งรหัสผ่านใหม่
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
