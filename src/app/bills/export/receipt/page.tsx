import ThaiBahtText from "thai-baht-text";
import ReceiptPrintToolbar from "@/components/export/receipt-print-toolbar";
import ResponsivePageScale from "@/components/export/responsive-page-scale";
import { billSlips, getBill } from "@/lib/api/bills";
import { getCurrentProfile } from "@/lib/auth/session";
import { pdfDateStamp } from "@/lib/export/file-name";
import { parseIds } from "@/lib/export/parse-ids";
import {
  formatBaht,
  formatDateFull,
  formatQuantity,
  formatQuantityByUnit,
} from "@/lib/format";
import { toNumber } from "@/lib/money";
import { BILL_TYPE_CONFIG } from "@/lib/bill-type";
import { approvalOf, type Bill } from "@/lib/types";

export default async function ExportReceiptPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const ids = parseIds((await searchParams).ids);

  // A receipt is signed by whoever is exporting it — the signature belongs
  // to the signed-in user, not the store — except on a bill an agent
  // issued: there the agent signs on the left as ผู้รับเงิน and the admin
  // who created that agent signs on the right as ผู้มีอำนาจลงนาม (see
  // agentSigners below), whoever prints it.
  const [profile, results] = await Promise.all([
    getCurrentProfile(),
    Promise.allSettled(ids.map((id) => getBill(id))),
  ]);
  const signerSignature = profile.signature || null;
  const signerName = [profile.firstName, profile.lastName]
    .filter(Boolean)
    .join(" ");
  const bills = results
    .filter((r): r is PromiseFulfilledResult<Bill> => r.status === "fulfilled")
    .map((r) => r.value)
    // Only approved bills can be printed (others have no number yet).
    .filter((b) => approvalOf(b) === "approved")
    .sort(
      (a, b) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );

  const receipts = bills.map((b) => {
    const config = BILL_TYPE_CONFIG[b.type];
    const itemsTotal = b.items.reduce((a, it) => a + toNumber(it.subtotal), 0);
    return {
      id: b.id,
      config,
      storeName: b.storeName || "—",
      storeLogo: b.storeLogo || null,
      storeAddress: b.storeAddress || "",
      storePhone: b.storePhone || "",
      bookNo: b.bookNo,
      receiptNo: b.receiptNo,
      billIdLabel: `#${b.id}`,
      customerIdLabel: b.customerId != null ? `C${b.customerId}` : "—",
      dateLabel: formatDateFull(b.createdAt),
      customerName: b.customerName,
      customerAddress: b.customerAddress,
      customerPhone: b.customerPhone,
      customerShopBranch: b.customerShopBranch?.trim() ?? "",
      customerPhone2: b.customerPhone2?.trim() ?? "",
      customerNote: b.customerNote?.trim() ?? "",
      items: b.items.map((it, i) => ({
        id: it.id,
        no: String(i + 1).padStart(2, "0"),
        productName: it.productName,
        quantityLabel: formatQuantity(it.quantity, it.unit),
        priceLabel: `${formatBaht(it.price)}/${it.unit}`,
        subtotalLabel: formatBaht(it.subtotal),
      })),
      itemCountLabel: `${b.items.length} รายการ`,
      quantitySummary: formatQuantityByUnit(b.items),
      note: b.note?.trim() ?? "",
      totals: [
        { label: "รวมราคาสินค้า", value: formatBaht(itemsTotal) },
        {
          label: "ส่วนลด",
          value: toNumber(b.discount) ? `− ${formatBaht(b.discount)}` : "฿0",
        },
        {
          label: "ค่าจัดส่ง",
          value: toNumber(b.shippingFee)
            ? `+ ${formatBaht(b.shippingFee)}`
            : "฿0",
        },
      ],
      totalLabel: formatBaht(b.total),
      // Rounded to match formatBaht's whole-baht display elsewhere in the
      // app — otherwise the words could mention satang the number doesn't.
      totalWords: ThaiBahtText(Math.round(toNumber(b.total))),
      slipUrls: billSlips(b).map((s) => s.url),
      // Bill issued by an agent → two signers (null otherwise; the footer
      // then stays as before). A missing authorizer leaves the right side
      // blank: just the line and the label.
      agentSigners: b.agentSigner
        ? {
            left: {
              name: b.agentSigner.name,
              signature: b.agentSigner.signature || null,
              label: "ผู้รับเงิน",
            },
            right: {
              name: b.authorizer?.name ?? "",
              signature: b.authorizer?.signature || null,
              label: "ผู้มีอำนาจลงนาม",
            },
          }
        : null,
    };
  });

  const slipUrls = receipts.flatMap((r) => r.slipUrls);
  // The toolbar holds the print button until these have loaded — the
  // signature is on every page, so it has to be ready too.
  const signatureUrls = new Set<string>();
  for (const r of receipts) {
    if (r.agentSigners) {
      if (r.agentSigners.left.signature) signatureUrls.add(r.agentSigners.left.signature);
      if (r.agentSigners.right.signature) signatureUrls.add(r.agentSigners.right.signature);
    } else if (signerSignature) {
      signatureUrls.add(signerSignature);
    }
  }
  const preloadUrls = [...slipUrls, ...signatureUrls];

  const documentTitles = [
    ...new Set(receipts.map((r) => r.config.documentTitle)),
  ];
  const toolbarTitle =
    documentTitles.length === 1 ? documentTitles[0] : "เอกสารบิล";
  // ASCII only — some share targets mangle Thai file names.
  const fileName =
    bills.length === 1
      ? `${bills[0].type}-${bills[0].bookNo}-${bills[0].receiptNo}.pdf`
      : `bills-${pdfDateStamp()}-${bills.length}.pdf`;

  return (
    <div className="min-h-dvh bg-[#3d423e]">
      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 0; }
          html, body { background: #fff !important; }
          .print-scale-outer { height: auto !important; }
          .print-scale-inner { transform: none !important; }
        }
      `}</style>
      <ReceiptPrintToolbar
        title={toolbarTitle}
        pagesLabel={`${receipts.length} ใบ · A4 แนวตั้ง`}
        fileName={fileName}
        slipUrls={preloadUrls}
      />
      <div className="flex justify-center overflow-x-auto px-4 py-6 print:p-0">
        <ResponsivePageScale>
          <div className="flex flex-col items-center gap-4 print:gap-0">
            {receipts.length === 0 ? (
              <div className="flex h-[297mm] w-[210mm] flex-none items-center justify-center bg-white text-[14px] text-[#6b746d] shadow-[0_8px_28px_rgba(0,0,0,0.35)]">
                ไม่พบบิลที่เลือก
              </div>
            ) : (
              receipts.map((rc) => (
                <div
                  key={rc.id}
                  data-pdf-page=""
                  className="box-border flex h-[297mm] w-[210mm] flex-none flex-col overflow-hidden break-after-page bg-white text-[#16211a] shadow-[0_8px_28px_rgba(0,0,0,0.35)] print:shadow-none"
                >
                  {/* Top half */}
                  <div className="box-border flex flex-1 flex-col border-b-2 border-dashed border-[rgba(22,33,26,0.45)] px-[44px] pt-[44px] pb-[24px]">
                    <div className="flex items-start justify-between gap-6 border-b-2 border-[#16211a] pb-3.5">
                      <div className="flex items-start gap-3">
                        {rc.storeLogo && (
                          // Real <img> (not a CSS background) so it survives
                          // "Save as PDF" without "Background graphics" on —
                          // same reasoning as the slip <img> below.
                          <img
                            src={rc.storeLogo}
                            alt={rc.storeName}
                            className="h-[60px] w-[60px] flex-none object-contain"
                          />
                        )}
                        <div>
                          <div className="text-[17px] leading-[1.3] font-bold">
                            {rc.storeName}
                          </div>
                          {rc.storeAddress && (
                            <div className="mt-[5px] max-w-[240px] text-[9px] leading-[1.5] text-[#4a544d]">
                              {rc.storeAddress}
                            </div>
                          )}
                          {rc.storePhone && (
                            <div className="font-num mt-[3px] text-[9px] leading-[1.5] text-[#4a544d]">
                              โทร {rc.storePhone}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex-none text-right">
                        <div className="text-[20px] leading-[1.2] font-bold">
                          {rc.config.documentTitle}
                        </div>
                        <div className="font-num mt-[5px] text-[9px] leading-[1.3] tracking-[.12em] text-[#4a544d]">
                          {rc.config.documentTitleEn}
                        </div>
                        <div className="font-num mt-3 text-right text-[9.5px] leading-[1.7]">
                          <div>
                            เล่มที่ <b>{rc.bookNo}</b>
                          </div>
                          <div>
                            เลขที่ <b>{rc.receiptNo}</b>
                          </div>
                          <div>วันที่ {rc.dateLabel}</div>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-[1fr_200px] gap-5 border-b border-[rgba(22,33,26,0.25)] py-3.5">
                      <div>
                        <div className="font-num text-[8.5px] leading-none tracking-[.16em] text-[#6b746d] uppercase">
                          {rc.config.counterpartyHeading}
                        </div>
                        <div className="mt-[7px] text-[13px] leading-[1.35] font-bold">
                          {rc.customerName}
                          {rc.customerShopBranch && (
                            <span className="ml-1.5 text-[10.5px] font-semibold text-[#4a544d]">
                              ({rc.customerShopBranch})
                            </span>
                          )}
                        </div>
                        <div className="mt-1 text-[9.5px] leading-[1.5] text-[#4a544d]">
                          {rc.customerAddress}
                        </div>
                        {(rc.customerPhone || rc.customerPhone2) && (
                          <div className="font-num mt-0.5 text-[9.5px] leading-[1.5] text-[#4a544d]">
                            โทร {[rc.customerPhone, rc.customerPhone2].filter(Boolean).join(" / ")}
                          </div>
                        )}
                        {rc.customerNote && (
                          <div className="mt-0.5 text-[9.5px] leading-[1.5] whitespace-pre-line text-[#4a544d]">
                            หมายเหตุ: {rc.customerNote}
                          </div>
                        )}
                      </div>
                      <div>
                        <div className="font-num text-[8.5px] leading-none tracking-[.16em] text-[#6b746d] uppercase">
                          รหัส{rc.config.partyLabel} / รหัสบิล
                        </div>
                        <div className="font-num mt-[7px] text-[10.5px] leading-[1.6] font-semibold">
                          {rc.customerIdLabel}
                          <br />
                          {rc.billIdLabel}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3.5 grid grid-cols-[30px_1fr_78px_92px_106px] bg-[#16211a] text-[9px] leading-[1.3] font-semibold text-white">
                      <div className="p-[7px_6px] text-center">#</div>
                      <div className="border-l border-white/28 p-[7px_8px]">
                        รายการ
                      </div>
                      <div className="border-l border-white/28 p-[7px_8px] text-right">
                        จำนวน
                      </div>
                      <div className="border-l border-white/28 p-[7px_8px] text-right">
                        ราคา/หน่วย
                      </div>
                      <div className="border-l border-white/28 p-[7px_8px] text-right">
                        จำนวนเงิน
                      </div>
                    </div>
                    {rc.items.map((it) => (
                      <div
                        key={it.id}
                        className="grid grid-cols-[30px_1fr_78px_92px_106px] border-b border-[rgba(22,33,26,0.2)]"
                      >
                        <div className="font-num border-l border-[rgba(22,33,26,0.2)] p-[7px_6px] text-center text-[9.5px] leading-[1.4]">
                          {it.no}
                        </div>
                        <div className="border-l border-[rgba(22,33,26,0.2)] p-[7px_8px] text-[10px] leading-[1.4] font-semibold">
                          {it.productName}
                        </div>
                        <div className="font-num border-l border-[rgba(22,33,26,0.2)] p-[7px_8px] text-right text-[9.5px] leading-[1.4]">
                          {it.quantityLabel}
                        </div>
                        <div className="font-num border-l border-[rgba(22,33,26,0.2)] p-[7px_8px] text-right text-[9.5px] leading-[1.4]">
                          {it.priceLabel}
                        </div>
                        <div className="font-num border-x border-[rgba(22,33,26,0.2)] p-[7px_8px] text-right text-[10px] leading-[1.4] font-semibold">
                          {it.subtotalLabel}
                        </div>
                      </div>
                    ))}

                    <div className="mt-auto grid grid-cols-[1fr_300px] gap-6 pt-4">
                      <div>
                        <div className="font-num text-[8.5px] leading-none tracking-[.16em] text-[#6b746d] uppercase">
                          จำนวนเงินตัวอักษร
                        </div>
                        <div className="mt-[7px] border-b border-[rgba(22,33,26,0.3)] pb-1.5 text-[11px] leading-[1.5] font-bold">
                          {rc.totalWords}
                        </div>
                        <div className="mt-2.5 text-[8.5px] leading-[1.6] text-[#6b746d]">
                          {rc.quantitySummary ? `${rc.quantitySummary} · ` : ""}
                          {rc.itemCountLabel}
                        </div>
                        {rc.note && (
                          <div className="mt-2 text-[9px] leading-[1.5] whitespace-pre-line text-[#16211a]">
                            <span className="font-bold">หมายเหตุ: </span>
                            {rc.note}
                          </div>
                        )}
                      </div>
                      <div>
                        {rc.totals.map((t) => (
                          <div
                            key={t.label}
                            className="flex justify-between gap-3.5 border-b border-[rgba(22,33,26,0.16)] py-[5px]"
                          >
                            <span className="text-[9.5px] leading-[1.35] text-[#4a544d]">
                              {t.label}
                            </span>
                            <span className="font-num text-[9.5px] leading-[1.35] font-semibold">
                              {t.value}
                            </span>
                          </div>
                        ))}
                        <div
                          className={`mt-[7px] flex items-baseline justify-between gap-3.5 px-2.5 py-[11px] text-white ${rc.config.color.bg}`}
                        >
                          <span className="text-[10.5px] leading-[1.3] font-bold">
                            ยอดสุทธิ
                          </span>
                          <span className="font-num text-[18px] leading-none font-bold">
                            {rc.totalLabel}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Bottom half */}
                  <div className="box-border flex flex-1 flex-col px-[44px] pt-[22px] pb-[40px]">
                    <div className="flex items-baseline justify-between gap-4">
                      <div className="font-num text-[9px] leading-none tracking-[.16em] text-[#6b746d] uppercase">
                        หลักฐานการชำระเงิน · สลิปโอนเงิน
                      </div>
                      <div className="font-num text-[9px] leading-[1.3] text-[#6b746d]">
                        {rc.receiptNo}
                      </div>
                    </div>

                    {rc.slipUrls.length > 0 ? (
                      <div className="mt-3 flex min-h-0 flex-1 items-center justify-center gap-[4mm] overflow-hidden border border-[rgba(22,33,26,0.3)] bg-[#f4f5f3] px-[4mm]">
                        {/* Print/Save-as-PDF drop CSS background-images unless
                        "Background graphics" is checked, so the slip is a
                        real <img>. Its cap is an absolute length (not
                        max-h-full/100%) because Chromium's print engine
                        unreliably resolves percentage heights through
                        nested flex during pagination — when it fails, the
                        image falls back to its full intrinsic size (this
                        slip is ~340mm tall, bigger than the whole page),
                        blowing out the card and corrupting every bill's
                        page break after it. overflow-hidden here and on
                        the card above are a hard backstop either way.
                        Several slips sit side by side, each in an equal
                        share of the width. */}
                        {rc.slipUrls.map((url, i) => (
                          <div
                            key={url}
                            className="flex min-w-0 flex-1 items-center justify-center"
                          >
                            <img
                              src={url}
                              alt={`สลิปโอนเงิน รูปที่ ${i + 1}`}
                              className="max-h-[100mm] max-w-full object-contain"
                            />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-3 flex flex-1 flex-col items-center justify-center border border-dashed border-[rgba(22,33,26,0.4)] text-center text-[11px] leading-[1.5] font-semibold text-[#8a938c]">
                        <div>ไม่มีสลิปโอนเงินแนบกับบิลนี้</div>
                        <div className="mt-1 text-[9.5px] leading-[1.6] font-normal">
                          (ชำระเงินสด / แนบเอกสารภายหลัง)
                        </div>
                      </div>
                    )}

                    {/* Only the issuer signs — the counterparty isn't expected
                    to co-sign a printed receipt/voucher. Each signer is one
                    centered stack: signature, full name, then the role
                    label. No image → blank space for a physical signature;
                    no name → the label moves up. A bill an agent issued has
                    two signers (agent left, authorised signatory right);
                    any other bill has just the signed-in user, right. */}
                    {rc.agentSigners ? (
                      <div className="mt-[22px] flex justify-between">
                        <SignatureStack {...rc.agentSigners.left} />
                        <SignatureStack {...rc.agentSigners.right} />
                      </div>
                    ) : (
                      <div className="mt-[22px] flex justify-end">
                        <SignatureStack
                          signature={signerSignature}
                          name={signerName}
                          label={rc.config.signatureLabels[1]}
                        />
                      </div>
                    )}

                  </div>
                </div>
              ))
            )}
          </div>
        </ResponsivePageScale>
      </div>
    </div>
  );
}

// One signature block of the receipt footer: the signature image (or blank
// space for a pen signature), the name, then the role label.
function SignatureStack({
  signature,
  name,
  label,
}: {
  signature: string | null;
  name: string;
  label: string;
}) {
  return (
    <div className="flex flex-col items-center text-center">
      {signature ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={signature}
          alt="ลายเซ็น"
          className="h-[50px] w-auto max-w-[200px] object-contain"
        />
      ) : (
        <div className="h-[50px] w-[140px]" />
      )}
      {name && (
        <div className="mt-[5px] text-[9.5px] leading-[1.4] font-semibold">
          {name}
        </div>
      )}
      <div className="mt-[3px] text-[9px] leading-[1.4] text-[#4a544d]">
        {label}
      </div>
    </div>
  );
}
