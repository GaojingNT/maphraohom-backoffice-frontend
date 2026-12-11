"use client";

import { useRef, useState } from "react";
import {
  formatAccountNo,
  submitAgreement,
  uploadAgreementFile,
  type AgreementData,
  type AgreementFileKind,
  type MyAgreement,
} from "@/lib/api/agreement";
import { ApiError } from "@/lib/api/bills";
import { agreementText, THAI_BANKS } from "@/lib/agreement-text";
import { formatDateFull } from "@/lib/format";
import { isValidNationalId, normalizeNationalId } from "@/lib/national-id";
import AgreementTextBody from "@/components/agreement/agreement-text-body";
import EmailNotificationGuide from "@/components/agreement/email-notification-guide";

type Errors = Partial<Record<string, string>>;
type Step = 0 | 1 | 2 | 3 | 4;

const STEP_NAMES = ["", "ข้อมูลส่วนตัว", "บัญชีรับเงินและเอกสาร", "อ่านข้อตกลงและลงนาม"];

// Which step each field is on — a server error jumps back to it.
const STEP_OF: Record<string, Step> = {
  firstName: 1, lastName: 1, nickname: 1, birthDate: 1, nationalId: 1, phone: 1, lineId: 1,
  address: 1, emergencyName: 1, emergencyRelation: 1, emergencyPhone: 1,
  bankName: 2, bankBranch: 2, bankAccountNo: 2, bankAccountName: 2,
  bankBookImage: 2, idCardImage: 2, certifyBank: 2,
  acceptTerms: 3, acceptPdpa: 3, signedName: 3,
};

const TAG_MESSAGE: Record<string, string> = {
  required: "กรุณากรอกช่องนี้",
  max: "ยาวเกินไป",
  date: "วันที่ไม่ถูกต้อง",
  range: "วันเกิดไม่ถูกต้อง",
  thai_national_id: "เลขบัตรประชาชนไม่ถูกต้อง",
  phone: "เบอร์โทรไม่ถูกต้อง",
  bank_account: "เลขบัญชีต้องมี 10–15 หลัก",
  agreement_file: "กรุณาแนบรูปใหม่",
  accepted: "กรุณาติ๊กยืนยัน",
  matches_name: "ต้องตรงกับชื่อ-นามสกุลในขั้นที่ 1",
};

const digits = (s: string) => s.replace(/\D/g, "");
const fullName = (d: AgreementData) => `${d.firstName} ${d.lastName}`.replace(/\s+/g, " ").trim();

function validateStep(step: Step, d: AgreementData, extra: { certifyBank: boolean; acceptTerms: boolean; acceptPdpa: boolean; signedName: string }): Errors {
  const e: Errors = {};
  const req = (k: keyof AgreementData) => {
    if (!d[k].trim()) e[k] = TAG_MESSAGE.required;
  };
  const phone = (k: keyof AgreementData) => {
    if (!d[k].trim()) e[k] = TAG_MESSAGE.required;
    else if (!/^[0-9+\-\s()]+$/.test(d[k]) || digits(d[k]).length < 9) e[k] = TAG_MESSAGE.phone;
  };
  if (step === 1) {
    (["firstName", "lastName", "birthDate", "address", "emergencyName", "emergencyRelation"] as const).forEach(req);
    const id = normalizeNationalId(d.nationalId);
    if (!id) e.nationalId = TAG_MESSAGE.required;
    else if (!isValidNationalId(id)) e.nationalId = TAG_MESSAGE.thai_national_id;
    phone("phone");
    phone("emergencyPhone");
  }
  if (step === 2) {
    (["bankName", "bankBranch", "bankAccountName"] as const).forEach(req);
    const n = digits(d.bankAccountNo).length;
    if (n === 0) e.bankAccountNo = TAG_MESSAGE.required;
    else if (n < 10 || n > 15) e.bankAccountNo = TAG_MESSAGE.bank_account;
    if (!d.bankBookImage) e.bankBookImage = "กรุณาแนบรูปหน้าสมุดบัญชี";
    if (!d.idCardImage) e.idCardImage = "กรุณาแนบรูปบัตรประชาชน";
    if (!extra.certifyBank) e.certifyBank = TAG_MESSAGE.accepted;
  }
  if (step === 3) {
    if (!extra.acceptTerms) e.acceptTerms = TAG_MESSAGE.accepted;
    if (!extra.acceptPdpa) e.acceptPdpa = TAG_MESSAGE.accepted;
    const signed = extra.signedName.replace(/\s+/g, " ").trim();
    if (!signed) e.signedName = TAG_MESSAGE.required;
    else if (signed !== fullName(d)) e.signedName = TAG_MESSAGE.matches_name;
  }
  return e;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div className="mk-err" role="alert">
      {message}
    </div>
  );
}

export default function AgreementOnboarding({ initial, email }: { initial: MyAgreement; email: string }) {
  const text = agreementText(initial.version);
  const reopened = initial.latest?.status === "reopened" ? initial.latest : null;
  // Signed before, but under an older text (ข้อ 6).
  const outdated = !reopened && !!initial.latest && initial.latest.version !== initial.version;

  const [step, setStep] = useState<Step>(0);
  const [data, setData] = useState<AgreementData>(() => {
    const d = { ...initial.data };
    return {
      firstName: d.firstName, lastName: d.lastName, nickname: d.nickname, birthDate: d.birthDate,
      nationalId: d.nationalId, phone: d.phone, lineId: d.lineId, address: d.address,
      emergencyName: d.emergencyName, emergencyRelation: d.emergencyRelation, emergencyPhone: d.emergencyPhone,
      bankName: d.bankName, bankBranch: d.bankBranch, bankAccountNo: d.bankAccountNo, bankAccountName: d.bankAccountName,
      bankBookImage: d.bankBookImage, idCardImage: d.idCardImage,
    };
  });
  const [previews, setPreviews] = useState<Record<AgreementFileKind, string>>({
    bank_book: initial.data.bankBookImageUrl,
    id_card: initial.data.idCardImageUrl,
  });
  const [uploading, setUploading] = useState<AgreementFileKind | null>(null);
  const [certifyBank, setCertifyBank] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptPdpa, setAcceptPdpa] = useState(false);
  const [signedName, setSignedName] = useState("");
  const [readToEnd, setReadToEnd] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<MyAgreement | null>(null);
  const mainRef = useRef<HTMLElement>(null);

  const set = (k: keyof AgreementData) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const value = e.target.value;
    setData((d) => ({ ...d, [k]: value }));
    setErrors((er) => ({ ...er, [k]: undefined }));
  };

  const go = (s: Step) => {
    setStep(s);
    setFormError("");
    mainRef.current?.scrollTo({ top: 0 });
  };

  async function handleUpload(kind: AgreementFileKind, file: File | undefined) {
    if (!file) return;
    setUploading(kind);
    setFormError("");
    try {
      const { key, url } = await uploadAgreementFile(kind, file);
      setData((d) => ({ ...d, [kind === "bank_book" ? "bankBookImage" : "idCardImage"]: key }));
      setPreviews((p) => ({ ...p, [kind]: url }));
      setErrors((er) => ({ ...er, [kind === "bank_book" ? "bankBookImage" : "idCardImage"]: undefined }));
    } catch {
      setFormError("อัปโหลดรูปไม่สำเร็จ ใช้ไฟล์ JPG, PNG หรือ WEBP ขนาดไม่เกิน 10MB");
    } finally {
      setUploading(null);
    }
  }

  async function handleSubmit() {
    setSubmitting(true);
    setFormError("");
    try {
      const res = await submitAgreement({
        ...data,
        nationalId: normalizeNationalId(data.nationalId),
        acceptTerms,
        acceptPdpa,
        certifyBank,
        signedName,
      });
      setResult(res);
      go(4);
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors.length > 0) {
        const next: Errors = {};
        let first: Step = 3;
        for (const fe of err.fieldErrors) {
          next[fe.field] = TAG_MESSAGE[fe.tag] ?? "ข้อมูลไม่ถูกต้อง";
          first = Math.min(first, STEP_OF[fe.field] ?? 3) as Step;
        }
        setErrors(next);
        go(first);
        setFormError("มีข้อมูลที่ต้องแก้ ตรวจช่องที่ขึ้นสีแดง");
      } else if ((err as { code?: string }).code === "AGR-1002") {
        // A full load on purpose: the profile (agreementRequired) is read
        // per request on the server.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/");
      } else {
        setFormError("ส่งข้อตกลงไม่สำเร็จ ลองใหม่อีกครั้ง");
      }
    } finally {
      setSubmitting(false);
    }
  }

  function next() {
    if (step === 0) return go(1);
    if (step === 4) {
      // Full load: the server re-reads the profile, now without the gate.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/");
      return;
    }
    const e = validateStep(step, data, { certifyBank, acceptTerms, acceptPdpa, signedName });
    setErrors(e);
    if (Object.keys(e).length > 0) {
      setFormError("กรอกข้อมูลให้ครบก่อน");
      return;
    }
    if (step === 3) void handleSubmit();
    else go((step + 1) as Step);
  }

  const fieldClass = (k: string) => `mk-field ${errors[k] ? "has-error" : ""}`;
  const primaryLabel = ["เริ่มกรอกข้อมูล", "ถัดไป", "ถัดไป", submitting ? "กำลังส่ง…" : "ยืนยันและลงนาม", "เข้าใช้งานระบบ"][step];

  const uploadBox = (kind: AgreementFileKind, label: string, field: "bankBookImage" | "idCardImage") => (
    <div className={fieldClass(field)}>
      <div className="mk-label">{label} *</div>
      <label className={`mk-upload ${uploading === kind ? "is-busy" : ""}`} style={previews[kind] ? { padding: 6 } : undefined}>
        {previews[kind] ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={previews[kind]} alt={label} className="h-[96px] w-full rounded-md object-cover" />
            <span className="text-[13px] text-receipt-600">✓ แนบแล้ว · แตะเพื่อเปลี่ยนรูป</span>
          </>
        ) : (
          <>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m17 8-5-5-5 5" /><path d="M12 3v12" /></svg>
            {uploading === kind ? "กำลังอัปโหลด…" : "ถ่าย / เลือกรูป"}
          </>
        )}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={uploading !== null}
          onChange={(e) => {
            void handleUpload(kind, e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </label>
      <FieldError message={errors[field]} />
    </div>
  );

  return (
    <div className="flex min-h-dvh justify-center bg-frame">
      <div className="mk relative flex h-dvh w-full max-w-[430px] flex-col bg-bg">
        <header className="flex flex-col gap-2.5 border-b border-line px-4 pt-4 pb-3">
          <div className="flex items-center justify-between">
            <span className="mk-eyebrow">{text.employer} · ข้อตกลงตัวแทน</span>
            <a href="/logout" className="mk-btn mk-btn--link mk-btn--sm">ออกจากระบบ</a>
          </div>
          {step >= 1 && step <= 3 && (
            <div className="flex flex-col gap-1.5">
              <div className="flex gap-1.5" aria-hidden="true">
                {[1, 2, 3].map((i) => (
                  <div key={i} className={`h-[5px] flex-1 rounded-full ${i <= step ? "bg-receipt-600" : "bg-line"}`} />
                ))}
              </div>
              <div className="mk-caption">
                ขั้นที่ <span className="num">{step}</span> จาก 3 · {STEP_NAMES[step]}
              </div>
            </div>
          )}
        </header>

        <main ref={mainRef} className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
          {step === 0 && (
            <>
              <div>
                <div className="mk-eyebrow">ก่อนเริ่มใช้งาน</div>
                <h1 className="mk-h1 mt-1">กรอกข้อมูลและยืนยันข้อตกลงการทำงาน</h1>
              </div>
              {reopened && (
                <div className="mk-alert mk-alert--warning">
                  admin ขอให้กรอกข้อมูลใหม่{reopened.reopenNote ? `: ${reopened.reopenNote}` : ""}
                </div>
              )}
              {outdated && (
                <div className="mk-alert mk-alert--warning">
                  ข้อตกลงมีการปรับปรุงเป็นฉบับ {initial.version} กรุณาตรวจข้อมูลเดิม อ่านข้อตกลงฉบับใหม่ และลงนามอีกครั้ง
                </div>
              )}
              <p className="text-ink-muted">
                ต้องทำให้เสร็จก่อนจึงจะใช้งานระบบได้ ใช้เวลาประมาณ 5 นาที เตรียมรูปหน้าสมุดบัญชีและบัตรประชาชนไว้ด้วย
              </p>
              <ol className="flex flex-col gap-2.5">
                {[
                  ["ข้อมูลส่วนตัว", "ชื่อ วันเกิด บัตรประชาชน ที่อยู่ ผู้ติดต่อฉุกเฉิน"],
                  ["บัญชีรับเงินและเอกสาร", "ธนาคาร เลขบัญชี รูปสมุดบัญชี รูปบัตรประชาชน"],
                  ["อ่านข้อตกลงและลงนาม", "ติ๊กยอมรับ 2 ข้อ และพิมพ์ชื่อจริง"],
                ].map(([t, s], i) => (
                  <li key={t} className="mk-card mk-card__pad flex items-center gap-3">
                    <span className="num grid h-8 w-8 flex-none place-items-center rounded-full bg-sand-100 font-bold text-sand-700">{i + 1}</span>
                    <div>
                      <div className="font-semibold">{t}</div>
                      <div className="mk-caption">{s}</div>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="mk-alert mk-alert--info">ส่งแล้วแก้เองไม่ได้ ถ้าข้อมูลผิดให้แจ้ง admin เพื่อเปิดให้กรอกใหม่</div>
            </>
          )}

          {step === 1 && (
            <div>
              <h1 className="mk-h2 mb-4">ข้อมูลส่วนตัว</h1>
              <div className="mk-grid2">
                <div className={fieldClass("firstName")}>
                  <label className="mk-label" htmlFor="agr-first">ชื่อ *</label>
                  <input id="agr-first" className="mk-input" value={data.firstName} onChange={set("firstName")} autoComplete="given-name" />
                  <FieldError message={errors.firstName} />
                </div>
                <div className={fieldClass("lastName")}>
                  <label className="mk-label" htmlFor="agr-last">นามสกุล *</label>
                  <input id="agr-last" className="mk-input" value={data.lastName} onChange={set("lastName")} autoComplete="family-name" />
                  <FieldError message={errors.lastName} />
                </div>
              </div>
              <div className="mk-grid2 mt-4">
                <div className="mk-field">
                  <label className="mk-label" htmlFor="agr-nick">ชื่อเล่น <span className="font-normal text-ink-muted">(ไม่บังคับ)</span></label>
                  <input id="agr-nick" className="mk-input" value={data.nickname} onChange={set("nickname")} />
                </div>
                <div className={fieldClass("birthDate")}>
                  <label className="mk-label" htmlFor="agr-dob">วันเกิด *</label>
                  <input id="agr-dob" type="date" className="mk-input num" value={data.birthDate} onChange={set("birthDate")} />
                  <FieldError message={errors.birthDate} />
                </div>
              </div>
              <div className={`${fieldClass("nationalId")} mt-4`}>
                <label className="mk-label" htmlFor="agr-id">เลขบัตรประชาชน *</label>
                <input id="agr-id" className="mk-input num" inputMode="numeric" value={data.nationalId} onChange={set("nationalId")} />
                <FieldError message={errors.nationalId} />
              </div>
              <div className="mk-grid2 mt-4">
                <div className={fieldClass("phone")}>
                  <label className="mk-label" htmlFor="agr-tel">เบอร์โทร *</label>
                  <input id="agr-tel" type="tel" className="mk-input num" value={data.phone} onChange={set("phone")} autoComplete="tel" />
                  <FieldError message={errors.phone} />
                </div>
                <div className="mk-field">
                  <label className="mk-label" htmlFor="agr-line">LINE ID <span className="font-normal text-ink-muted">(ไม่บังคับ)</span></label>
                  <input id="agr-line" className="mk-input" value={data.lineId} onChange={set("lineId")} />
                </div>
              </div>
              <div className={`${fieldClass("address")} mt-4`}>
                <label className="mk-label" htmlFor="agr-addr">ที่อยู่ปัจจุบัน *</label>
                <textarea id="agr-addr" rows={3} className="mk-input" value={data.address} onChange={set("address")} />
                <FieldError message={errors.address} />
              </div>
              <div className="mt-4 rounded-[14px] bg-sunken p-3.5">
                <div className="mb-2.5 font-semibold">ผู้ติดต่อฉุกเฉิน *</div>
                <div className={fieldClass("emergencyName")}>
                  <label className="mk-label" htmlFor="agr-ec">ชื่อ</label>
                  <input id="agr-ec" className="mk-input" value={data.emergencyName} onChange={set("emergencyName")} />
                  <FieldError message={errors.emergencyName} />
                </div>
                <div className="mk-grid2 mt-4">
                  <div className={fieldClass("emergencyRelation")}>
                    <label className="mk-label" htmlFor="agr-er">ความสัมพันธ์</label>
                    <input id="agr-er" className="mk-input" value={data.emergencyRelation} onChange={set("emergencyRelation")} placeholder="เช่น พ่อ แม่ คู่สมรส" />
                    <FieldError message={errors.emergencyRelation} />
                  </div>
                  <div className={fieldClass("emergencyPhone")}>
                    <label className="mk-label" htmlFor="agr-et">เบอร์โทร</label>
                    <input id="agr-et" type="tel" className="mk-input num" value={data.emergencyPhone} onChange={set("emergencyPhone")} />
                    <FieldError message={errors.emergencyPhone} />
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <h1 className="mk-h2 mb-4">บัญชีรับเงินเดือน</h1>
              <div className={fieldClass("bankName")}>
                <label className="mk-label" htmlFor="agr-bank">ธนาคาร *</label>
                <select id="agr-bank" className="mk-input" value={data.bankName} onChange={set("bankName")}>
                  <option value="">เลือกธนาคาร</option>
                  {[...new Set([...THAI_BANKS, ...(data.bankName ? [data.bankName] : [])])].map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
                <FieldError message={errors.bankName} />
              </div>
              <div className={fieldClass("bankBranch")}>
                <label className="mk-label" htmlFor="agr-br">สาขา *</label>
                <input id="agr-br" className="mk-input" value={data.bankBranch} onChange={set("bankBranch")} />
                <FieldError message={errors.bankBranch} />
              </div>
              <div className={fieldClass("bankAccountNo")}>
                <label className="mk-label" htmlFor="agr-acc">เลขที่บัญชี *</label>
                <input id="agr-acc" className="mk-input num" inputMode="numeric" value={data.bankAccountNo} onChange={set("bankAccountNo")} />
                <FieldError message={errors.bankAccountNo} />
              </div>
              <div className={fieldClass("bankAccountName")}>
                <label className="mk-label" htmlFor="agr-accn">ชื่อบัญชี *</label>
                <input id="agr-accn" className="mk-input" value={data.bankAccountName} onChange={set("bankAccountName")} placeholder="เช่น น.ส. สมหญิง ใจดี" />
                <div className="mk-help">ต้องเป็นบัญชีชื่อของคุณเอง</div>
                <FieldError message={errors.bankAccountName} />
              </div>
              <div className="mk-grid2 mt-4">
                {uploadBox("bank_book", "รูปหน้าสมุดบัญชี", "bankBookImage")}
                {uploadBox("id_card", "รูปบัตรประชาชน", "idCardImage")}
              </div>
              <p className="mk-help mt-2">รูปเอกสารเก็บเป็นไฟล์ส่วนตัว เห็นได้เฉพาะคุณและ admin</p>
              <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl bg-sunken p-3 text-[14px] leading-[1.55]">
                <input type="checkbox" className="mt-0.5 h-5 w-5 flex-none accent-receipt-600" checked={certifyBank} onChange={(e) => { setCertifyBank(e.target.checked); setErrors((er) => ({ ...er, certifyBank: undefined })); }} />
                <span>{text.certifyBank} *</span>
              </label>
              <FieldError message={errors.certifyBank} />
            </div>
          )}

          {step === 3 && (
            <div className="flex flex-col gap-3.5">
              <h1 className="mk-h2">{text.title}</h1>
              <div
                className="h-[300px] overflow-y-auto rounded-xl border border-line bg-surface p-3.5 text-[13px] leading-[1.7]"
                tabIndex={0}
                aria-label="ข้อความข้อตกลงฉบับเต็ม"
                onScroll={(e) => {
                  const el = e.currentTarget;
                  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 24) setReadToEnd(true);
                }}
              >
                <AgreementTextBody text={text} />
              </div>
              {!readToEnd && (
                <div className="text-[12px] font-medium text-sand-700">เลื่อนอ่านจนจบก่อน ช่องยืนยันด้านล่างจึงจะกดได้</div>
              )}
              <label className={`flex items-start gap-2.5 text-[14px] leading-[1.55] ${readToEnd ? "cursor-pointer" : "opacity-50"}`}>
                <input type="checkbox" disabled={!readToEnd} className="mt-0.5 h-5 w-5 flex-none accent-receipt-600" checked={acceptTerms} onChange={(e) => { setAcceptTerms(e.target.checked); setErrors((er) => ({ ...er, acceptTerms: undefined })); }} />
                <span><b>ยินยอมรับเงื่อนไข:</b> {text.acceptTerms}</span>
              </label>
              <FieldError message={errors.acceptTerms} />
              <label className={`flex items-start gap-2.5 text-[14px] leading-[1.55] ${readToEnd ? "cursor-pointer" : "opacity-50"}`}>
                <input type="checkbox" disabled={!readToEnd} className="mt-0.5 h-5 w-5 flex-none accent-receipt-600" checked={acceptPdpa} onChange={(e) => { setAcceptPdpa(e.target.checked); setErrors((er) => ({ ...er, acceptPdpa: undefined })); }} />
                <span><b>ยินยอมให้ข้อมูลส่วนบุคคล (PDPA):</b> {text.acceptPdpa}</span>
              </label>
              <FieldError message={errors.acceptPdpa} />
              <div className={fieldClass("signedName")}>
                <label className="mk-label" htmlFor="agr-sign">ลงชื่อ (พิมพ์ชื่อ-นามสกุลจริงเพื่อยืนยัน) *</label>
                <input id="agr-sign" className="mk-input text-[18px]" value={signedName} onChange={(e) => { setSignedName(e.target.value); setErrors((er) => ({ ...er, signedName: undefined })); }} placeholder={fullName(data)} />
                <FieldError message={errors.signedName} />
              </div>
              <p className="mk-help">เมื่อกดยืนยัน ระบบจะบันทึกวันเวลา รหัสผู้ใช้ IP และอุปกรณ์ของคุณไว้เป็นหลักฐาน (ข้อ 5.3)</p>
            </div>
          )}

          {step === 4 && result && (
            <div className="flex flex-col gap-4 pt-6">
              <div className="grid h-16 w-16 place-items-center self-center rounded-full bg-receipt-100 text-receipt-600">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-8 w-8"><path d="M20 6 9 17l-5-5" /></svg>
              </div>
              <h1 className="mk-h1 text-center">ยืนยันข้อตกลงเรียบร้อย</h1>
              <p className="text-center text-ink-muted">เริ่มใช้งานระบบได้เลย admin จะตรวจเอกสารก่อนโอนเงินเดือนครั้งแรก</p>
              <div className="mk-card mk-card__pad flex flex-col gap-2.5 text-[14px]">
                {result.latest && (
                  <div className="flex justify-between gap-3"><span className="text-ink-muted">ยืนยันเมื่อ</span><span className="num">{formatDateFull(result.latest.signedAt)}</span></div>
                )}
                <div className="flex justify-between gap-3"><span className="text-ink-muted">ฉบับข้อตกลง</span><span className="num">{result.version}</span></div>
                <div className="flex justify-between gap-3"><span className="text-ink-muted">บัญชีรับเงิน</span><span className="num">{result.data.bankName} · {formatAccountNo(result.data.bankAccountNo)}</span></div>
                <div className="flex items-center justify-between gap-3"><span className="text-ink-muted">เอกสาร</span><span className="mk-badge mk-badge--default">รอ admin ตรวจ</span></div>
              </div>
              <EmailNotificationGuide email={email} />
              <p className="mk-caption text-center">ดูข้อตกลงย้อนหลังได้ที่ ตั้งค่า › โปรไฟล์ › ข้อตกลงของฉัน</p>
            </div>
          )}

          {formError && <div className="mk-alert mk-alert--error" role="alert">{formError}</div>}
        </main>

        <footer className="mk-footer">
          {step >= 1 && step <= 3 && (
            <button type="button" className="mk-btn mk-btn--outline mk-btn--lg" onClick={() => go((step - 1) as Step)} disabled={submitting}>
              ย้อนกลับ
            </button>
          )}
          <button
            type="button"
            className={`mk-btn mk-btn--lg flex-1 ${step === 3 ? "mk-btn--type is-receipt" : "mk-btn--primary"}`}
            onClick={next}
            disabled={submitting || uploading !== null}
          >
            {primaryLabel}
          </button>
        </footer>
      </div>
    </div>
  );
}
