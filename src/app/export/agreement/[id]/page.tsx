import { notFound } from "next/navigation";
import ReceiptPrintToolbar from "@/components/export/receipt-print-toolbar";
import ResponsivePageScale from "@/components/export/responsive-page-scale";
import { getAgent } from "@/lib/api/agents";
import { formatAccountNo, getAgentAgreement, type AgreementRecord } from "@/lib/api/agreement";
import { getStore } from "@/lib/api/stores";
import { agreementText } from "@/lib/agreement-text";
import { requireAnyPermission } from "@/lib/auth/access";
import { formatCalendarDate } from "@/lib/format";
import { formatNationalId } from "@/lib/national-id";
import { PERM } from "@/lib/permissions";
import type { Store } from "@/lib/types";

// dd/mm/yyyy(พ.ศ.) hh:mm:ss in Thai time, for the signing record.
function stamp(iso: string): string {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat("th-TH-u-ca-buddhist", {
    timeZone: "Asia/Bangkok",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")}:${get("second")}`;
}

function shortAgent(ua: string): string {
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\/(\d+)/.exec(ua)?.[0].replace("/", " ") ?? (/Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "");
  const os = /Android [\d.]+/.exec(ua)?.[0] ?? (/iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "macOS" : "");
  return [browser, os].filter(Boolean).join(" · ") || ua.slice(0, 60) || "—";
}

function Kv({ k, v, num }: { k: string; v: React.ReactNode; num?: boolean }) {
  return (
    <>
      <dt className="text-[#6b746d]">{k}</dt>
      <dd className={`m-0 ${num ? "font-num" : ""}`}>{v || "—"}</dd>
    </>
  );
}

// The signed agent agreement as an A4 document: the agreement text of the
// version that was signed, with the agent's details frozen at signing
// (the record's snapshot, never their current details), the documents,
// and the electronic-signature record (ข้อ 5.3). Admins only.
export default async function AgreementExportPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requireAnyPermission(PERM.userView);
  const agentId = Number((await props.params).id);
  if (!Number.isInteger(agentId)) notFound();
  const recordParam = Number((await props.searchParams).record);

  let agent, agreement;
  try {
    [agent, agreement] = await Promise.all([getAgent(agentId), getAgentAgreement(agentId)]);
  } catch {
    notFound();
  }
  const record: AgreementRecord | undefined = Number.isInteger(recordParam)
    ? agreement.history.find((h) => h.id === recordParam)
    : agreement.history.find((h) => h.status !== "reopened");
  if (!record) notFound();

  let store: Store | null = null;
  if (agent.store) store = await getStore(agent.store.id).catch(() => null);

  const text = agreementText(record.version);
  const d = record.data;
  const name = `${d.firstName} ${d.lastName}`.trim();
  const docNo = `AGR-${agentId}-${String(record.id).padStart(3, "0")}`;
  const signedAt = stamp(record.signedAt);
  const employer = store?.name || text.employer;
  const images = [d.bankBookImageUrl, d.idCardImageUrl].filter(Boolean);
  const p = "mb-[6px] indent-[24px] break-inside-avoid";

  return (
    <div className="min-h-dvh bg-[#3d423e]">
      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 12mm 0; }
          @page :first { margin-top: 0; }
          html, body { background: #fff !important; }
          .print-scale-outer { height: auto !important; }
          .print-scale-inner { transform: none !important; }
        }
      `}</style>
      <ReceiptPrintToolbar
        title={text.title}
        pagesLabel={`${name} · ฉบับ ${record.version} · A4 แนวตั้ง`}
        fileName={`agreement-${agentId}-${record.id}.pdf`}
        slipUrls={images}
        notReadyLabel="กำลังโหลดเอกสาร…"
      />
      <div className="flex justify-center overflow-x-auto px-4 py-6 print:p-0">
        <ResponsivePageScale>
          <div
            data-pdf-page=""
            className="box-border flex min-h-[297mm] w-[210mm] flex-none flex-col bg-white px-[56px] pt-[48px] pb-[40px] text-[11.5px] leading-[1.62] text-[#16211a] shadow-[0_8px_28px_rgba(0,0,0,0.35)] print:shadow-none"
          >
            {record.status === "reopened" && (
              <div className="mb-3 rounded border border-[#b42318] px-3 py-1.5 text-[11px] text-[#b42318]">
                ฉบับนี้ถูกขอให้กรอกใหม่เมื่อ {record.reopenedAt ? stamp(record.reopenedAt) : "—"}
                {record.reopenNote && ` (${record.reopenNote})`} — เก็บไว้เป็นประวัติ
              </div>
            )}
            <div className="flex items-end justify-between gap-6 border-b-[1.5px] border-[#16211a] pb-3">
              <div className="flex items-end gap-3">
                {store?.logo && (
                  // eslint-disable-next-line @next/next/no-img-element -- store logo via the API gateway
                  <img src={store.logo} alt={employer} className="h-[52px] w-[52px] object-contain" />
                )}
                <div>
                  <div className="text-[11px] text-[#6b746d]">{text.employer}</div>
                  <div className="text-[20px] leading-[1.3] font-bold">{text.title}</div>
                </div>
              </div>
              <div className="text-right text-[10.5px] leading-[1.5] text-[#4a544d]">
                <div>
                  เลขที่เอกสาร <span className="font-num">{docNo}</span>
                </div>
                <div>
                  ฉบับข้อตกลง <span className="font-num">{record.version}</span> · ยืนยันเมื่อ{" "}
                  <span className="font-num">{signedAt}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-5 border-b border-[rgba(22,33,26,0.2)] py-3.5 break-inside-avoid">
              <div>
                <div className="mb-1 text-[10px] text-[#6b746d]">ผู้ว่าจ้าง</div>
                <div className="text-[13px] font-bold">{employer}</div>
                {store?.address && <div className="text-[11px] text-[#4a544d]">{store.address}</div>}
                {store?.phone && <div className="font-num text-[11px] text-[#4a544d]">โทร {store.phone}</div>}
              </div>
              <div>
                <div className="mb-1 text-[10px] text-[#6b746d]">
                  ผู้รับจ้าง (พนักงาน) · รหัส <span className="font-num">{agentId}</span>
                </div>
                <dl className="m-0 grid grid-cols-[112px_1fr] gap-x-2.5 gap-y-[3px] text-[11px]">
                  <Kv k="ชื่อ-นามสกุล" v={<><b>{name}</b>{d.nickname && ` (${d.nickname})`}</>} />
                  <Kv k="วันเกิด" v={d.birthDate && formatCalendarDate(d.birthDate)} />
                  <Kv k="เลขบัตรประชาชน" v={formatNationalId(d.nationalId)} num />
                  <Kv k="เบอร์โทร / LINE" v={[d.phone, d.lineId].filter(Boolean).join(" · ")} />
                  <Kv k="ที่อยู่" v={d.address} />
                  <Kv k="ผู้ติดต่อฉุกเฉิน" v={d.emergencyName && `${d.emergencyName} (${d.emergencyRelation}) · ${d.emergencyPhone}`} />
                </dl>
              </div>
            </div>

            <div className="flex-1 pt-1.5">
              <div className="mt-3.5 mb-1.5 text-[13px] font-bold break-inside-avoid">คำนำ</div>
              {text.preamble.map((t) => (
                <p key={t} className={p}>{t}</p>
              ))}
              {text.sections.map((s) => (
                <section key={s.title} className={s.pageBreakBefore ? "break-before-page" : undefined}>
                  <div className="mt-3.5 mb-1.5 text-[13px] font-bold break-inside-avoid">{s.title}</div>
                  {s.clauses.map((c) => (
                    <p
                      key={c.text}
                      className={c.example ? "mb-[6px] ml-[24px] rounded bg-[#f4f1ea] px-2.5 py-1.5 text-[11px] break-inside-avoid" : p}
                    >
                      {c.lead && <b>{c.lead} </b>}
                      {c.text}
                    </p>
                  ))}
                  {s.bankDetails && (
                    <>
                      <div className="my-1.5 flex flex-col gap-3 rounded-md border border-[rgba(22,33,26,0.2)] px-3.5 py-3 break-inside-avoid">
                        <dl className="m-0 grid grid-cols-[100px_1fr_100px_1fr] gap-x-2.5 gap-y-[2px] text-[11px]">
                          <Kv k="ชื่อธนาคาร" v={d.bankName} />
                          <Kv k="สาขาธนาคาร" v={d.bankBranch} />
                          <Kv k="เลขที่บัญชีธนาคาร" v={<b>{formatAccountNo(d.bankAccountNo)}</b>} num />
                          <Kv k="ชื่อบัญชี" v={d.bankAccountName} />
                        </dl>
                        <div className="grid grid-cols-2 gap-3.5">
                          {[
                            [d.bankBookImageUrl, "แนบ 1: หน้าสมุดบัญชีธนาคาร"],
                            [d.idCardImageUrl, "แนบ 2: บัตรประจำตัวประชาชน"],
                          ].map(([url, label]) => (
                            <div key={label}>
                              {url ? (
                                // eslint-disable-next-line @next/next/no-img-element -- private document via the API gateway
                                <img src={url} alt={label} className="h-[340px] w-full rounded border border-[#d6d2c8] bg-[#f4f1ea] object-contain" />
                              ) : (
                                <div className="h-[340px] rounded border border-[#d6d2c8] bg-[#f4f1ea]" />
                              )}
                              <div className="mt-1 text-[10px] text-[#6b746d]">{label}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                      <p className="mb-1 break-inside-avoid">{record.certifyBank ? "☑" : "☐"} {text.certifyBank}</p>
                    </>
                  )}
                </section>
              ))}

              <div className="mt-3 rounded-md border-[1.5px] border-[#16211a] px-3.5 py-3 break-inside-avoid">
                <div className="mb-1.5 text-[12.5px] font-bold">การยืนยันและลงนามอิเล็กทรอนิกส์</div>
                <p className="mb-[3px]">
                  {record.acceptTerms ? "☑" : "☐"} <b>ยินยอมรับเงื่อนไข:</b> {text.acceptTerms}
                </p>
                <p className="mb-2">
                  {record.acceptPdpa ? "☑" : "☐"} <b>ยินยอมให้ข้อมูลส่วนบุคคล (PDPA):</b> {text.acceptPdpa}
                </p>
                <div className="grid grid-cols-2 gap-4 border-t border-[rgba(22,33,26,0.2)] pt-2">
                  <div>
                    <div className="text-[10px] text-[#6b746d]">ลงชื่อ (พิมพ์ชื่อ-นามสกุลจริงเพื่อยืนยัน)</div>
                    <div className="border-b border-dotted border-[#16211a] py-0.5 text-[17px] font-semibold">{record.signedName}</div>
                    <div className="mt-0.5 text-[10px] text-[#6b746d]">
                      วันที่และเวลาที่ยืนยัน <span className="font-num text-[#16211a]">{signedAt}</span>
                    </div>
                  </div>
                  <dl className="m-0 grid grid-cols-[96px_1fr] gap-x-2.5 gap-y-[2px] text-[10px]">
                    <Kv k="รหัสผู้ใช้ (User ID)" v={String(agentId)} num />
                    <Kv k="IP Address" v={record.ipAddress} num />
                    <Kv k="อุปกรณ์" v={shortAgent(record.userAgent)} />
                    <Kv k="ฉบับข้อตกลง" v={record.version} num />
                    {record.verifiedAt && <Kv k="ตรวจเอกสารโดย" v={`${record.verifiedBy} · ${stamp(record.verifiedAt)}`} />}
                  </dl>
                </div>
              </div>
            </div>

            <div className="mt-4 flex justify-between border-t border-[rgba(22,33,26,0.2)] pt-2 text-[9.5px] text-[#6b746d]">
              <span>
                {docNo} · ข้อตกลง {record.version} · ลงนามอิเล็กทรอนิกส์โดย {record.signedName}
              </span>
              <span className="font-num">ออกเอกสาร {stamp(new Date().toISOString())}</span>
            </div>
          </div>
        </ResponsivePageScale>
      </div>
    </div>
  );
}
