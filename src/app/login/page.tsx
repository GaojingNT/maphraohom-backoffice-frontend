import type { Metadata } from "next";
import LoginForm from "@/components/auth/login-form";
import { safeNextPath } from "@/lib/auth/constants";

export const metadata: Metadata = {
  title: "เข้าสู่ระบบ · มะพร้าวหอม Backoffice",
};

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

const FEATURES = [
  "ออกบิลและรับชำระเงินของทุกร้าน",
  "รายงานยอดขายรายวัน รายเดือน รายปี",
  "พิมพ์ใบเสร็จและเอกสาร A4 ได้ทันที",
];

// Two thin rings used as a background ornament (top-left on mobile,
// bottom-right of the brand panel on desktop).
function Rings({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 520 520"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none absolute ${className}`}
    >
      <circle cx="260" cy="260" r="246" stroke="rgba(65,112,79,.07)" strokeWidth="18" />
      <circle cx="260" cy="260" r="185" stroke="rgba(212,163,115,.35)" strokeWidth="2" />
    </svg>
  );
}

export default async function LoginPage(props: PageProps<"/login">) {
  const { next, expired } = await props.searchParams;

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-[#f4ecdf] text-[#1f1a14] lg:flex-row">
      <Rings className="-top-[150px] -left-[65px] h-[520px] w-[520px] lg:hidden" />

      {/* Brand panel */}
      <section className="relative flex justify-center px-6 pt-16 pb-1 lg:flex-1 lg:flex-col lg:justify-center lg:px-14 lg:py-12">
        <Rings className="-right-[300px] -bottom-[320px] hidden h-[760px] w-[760px] lg:block" />
        <div className="relative flex flex-col gap-7 lg:max-w-[520px]">
          {/* eslint-disable-next-line @next/next/no-img-element -- static brand asset */}
          <img
            src="/brand/logo.webp"
            alt="มะพร้าวหอมอัมพวา"
            width={880}
            height={518}
            className="h-auto w-[290px] mix-blend-multiply lg:-ml-2 lg:w-[380px]"
          />
          <div className="hidden flex-col gap-7 lg:flex">
            <h2 className="text-[40px] leading-[54px] font-bold tracking-[-0.01em] text-[#2c4a35]">
              ออกบิล แนบสลิป ดูยอดร้าน
              <br />
              ครบในที่เดียว
            </h2>
            <ul className="flex flex-col gap-3 text-[15px] text-[#3d4f42]">
              {FEATURES.map((f) => (
                <li key={f} className="flex items-center gap-2.5">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-white/60">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="#d4a373"
                      strokeWidth={2.4}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      className="h-4 w-4"
                    >
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  </span>
                  {f}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Form panel */}
      <section className="relative flex flex-1 justify-center px-6 pt-4 pb-7 lg:items-center lg:px-6 lg:py-12">
        <div className="flex w-full max-w-[400px] flex-col">
          <h1 className="text-center text-[26px] leading-[34px] font-bold text-[#2c4a35] lg:text-left lg:text-[30px] lg:leading-10">
            ยินดีต้อนรับกลับมา
          </h1>
          <p className="mt-1 mb-7 text-center text-[15px] text-[#6b6258] lg:mt-1.5 lg:text-left">
            เข้าสู่ระบบด้วยอีเมลและรหัสผ่านของคุณ
          </p>
          <LoginForm
            next={safeNextPath(first(next))}
            sessionExpired={first(expired) === "1"}
          />
          <p className="mt-auto pt-6 text-center text-[13px] leading-5 text-[#6b6258] lg:mt-6 lg:pt-0">
            ลืมรหัสผ่าน? ติดต่อผู้ดูแลระบบของร้าน
          </p>
        </div>
      </section>
    </div>
  );
}
