import { notFound } from "next/navigation";
import AgreementTextBody from "@/components/agreement/agreement-text-body";
import TopBar, { PageHeading } from "@/components/ui/top-bar";
import { AGREEMENT_STATUS_LABEL, formatAccountNo, getMyAgreement } from "@/lib/api/agreement";
import { agreementText } from "@/lib/agreement-text";
import { getAccess } from "@/lib/auth/access";
import { formatDateFull } from "@/lib/format";

// ข้อตกลงของฉัน: what the agent signed, read-only. Their bank account is
// masked; corrections go through an admin ("ขอให้กรอกใหม่").
export default async function MyAgreementPage() {
  const { profile } = await getAccess();
  if (profile.role?.name !== "agent") notFound();
  const agreement = await getMyAgreement();
  const latest = agreement.latest;
  if (!latest) notFound();
  const text = agreementText(latest.version);
  const d = agreement.data;

  return (
    <div className="flex flex-1 flex-col pb-28">
      <TopBar backHref="/admin/profile" />
      <div className="flex flex-col gap-4 px-4">
        <PageHeading eyebrow="โปรไฟล์" title="ข้อตกลงของฉัน" />
        <div className="mk-card mk-card__pad flex flex-col gap-2.5 text-[14px]">
          <div className="flex justify-between gap-3">
            <span className="text-ink-muted">สถานะ</span>
            <span>{AGREEMENT_STATUS_LABEL[latest.status]}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-ink-muted">ยืนยันเมื่อ</span>
            <span className="num">{formatDateFull(latest.signedAt)}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-ink-muted">ฉบับข้อตกลง</span>
            <span className="num">{latest.version}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-ink-muted">บัญชีรับเงิน</span>
            <span className="num text-right">
              {d.bankName} · {formatAccountNo(d.bankAccountNo)}
            </span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-ink-muted">ลงชื่อ</span>
            <span>{latest.signedName}</span>
          </div>
        </div>
        <p className="mk-help">ถ้าข้อมูลไม่ถูกต้อง แจ้ง admin เพื่อเปิดให้กรอกใหม่</p>
        <div className="mk-card mk-card__pad text-[13px] leading-[1.7]">
          <h2 className="mk-title mb-2">{text.title}</h2>
          <AgreementTextBody text={text} />
        </div>
      </div>
    </div>
  );
}
