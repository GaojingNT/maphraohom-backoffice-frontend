// How to get our emails out of Gmail's spam folder, shown once the
// agreement is signed: the welcome email just sent is the one to mark "not
// spam", so later bill decisions reach the inbox.

const SENDER = "maphraohomamphawa@gmail.com";

function Shot({ src, alt, width, height }: { src: string; alt: string; width: number; height: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static screenshot
    <img src={src} alt={alt} width={width} height={height} className="mt-2 h-auto w-full max-w-[300px] rounded-xl" />
  );
}

export default function EmailNotificationGuide({ email }: { email: string }) {
  const steps: { text: React.ReactNode; shot?: React.ReactNode }[] = [
    { text: "เปิดแอป Gmail" },
    { text: "กดปุ่ม 3 ขีดด้านบนซ้าย" },
    {
      text: <>เลือก <b>จดหมายขยะ</b></>,
      shot: <Shot src="/guides/gmail-spam-folder.webp" alt="เมนู Gmail ที่มีกรอบแดงรอบคำว่าจดหมายขยะ" width={297} height={340} />,
    },
    { text: <>เลือกอีเมลล่าสุดจาก <b className="break-all">{SENDER}</b></> },
    {
      text: <>กด <b>รายงานว่าไม่ใช่จดหมายขยะ</b></>,
      shot: <Shot src="/guides/gmail-not-spam.webp" alt="อีเมลจากมะพร้าวหอม Backoffice ที่มีวงแดงรอบปุ่มรายงานว่าไม่ใช่จดหมายขยะ" width={356} height={252} />,
    },
  ];

  return (
    <section aria-labelledby="mail-guide" className="flex flex-col gap-3 rounded-2xl bg-[#2f7a5b] p-4 text-white">
      <h2 id="mail-guide" className="text-[22px] leading-8 font-bold">เปิดการแจ้งเตือน</h2>
      <p className="text-[14px]">
        ระบบกำลังส่งอีเมลไปที่ <b className="break-all">{email}</b> หากไม่พบในกล่องจดหมาย ให้ทำตามขั้นตอนนี้
      </p>
      <ol className="flex flex-col gap-3 text-[15px]">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-2.5">
            <span className="num grid h-6 w-6 flex-none place-items-center rounded-full bg-white text-[13px] font-bold text-[#2f7a5b]">{i + 1}</span>
            <div className="min-w-0 flex-1">
              {s.text}
              {s.shot}
            </div>
          </li>
        ))}
      </ol>
      <p className="text-[14px]">
        ทำครั้งแรกครั้งเดียว หลังจากนั้นเมื่อบิลได้รับการอนุมัติ ส่งกลับให้แก้ไข หรือไม่อนุมัติ ระบบจะแจ้งให้ทราบทางอีเมล
      </p>
      <a
        href="https://mail.google.com/"
        target="_blank"
        rel="noreferrer"
        className="flex h-12 items-center justify-center rounded-full bg-white text-[16px] font-bold text-[#1f1a14]"
      >
        เปิด Gmail
      </a>
    </section>
  );
}
