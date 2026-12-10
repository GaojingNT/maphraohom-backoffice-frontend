"use client";

import { useActionState, useState } from "react";
import {
  ArrowRight,
  CircleAlert,
  Eye,
  EyeOff,
  Info,
  Lock,
  Mail,
} from "lucide-react";
import { signInAction, type SignInState } from "@/app/actions/auth";

const INITIAL_STATE: SignInState = {};

const FIELD =
  "flex h-[52px] items-center gap-2.5 rounded-[14px] border-[1.5px] border-[#d9cdb9] bg-white transition-[border-color,box-shadow] focus-within:border-[#41704f] focus-within:shadow-[0_0_0_4px_rgba(65,112,79,.14)]";
const INPUT =
  "min-w-0 flex-1 border-0 bg-transparent text-[15px] outline-none placeholder:text-[#9c8f7b]";
const LABEL = "mb-1.5 text-[13px] font-semibold";

export default function LoginForm({
  next,
  sessionExpired = false,
}: {
  next: string;
  sessionExpired?: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    signInAction,
    INITIAL_STATE,
  );
  const [showPassword, setShowPassword] = useState(false);

  return (
    <form action={formAction} className="flex flex-col">
      <input type="hidden" name="next" value={next} />

      {/* F2: a token that ran out mid-use used to drop the owner here with no
          explanation. */}
      {sessionExpired && !state.error && (
        <div className="mb-5 flex items-start gap-2.5 rounded-[14px] bg-[#e6f4f8] px-3.5 py-3 text-sm leading-[21px] text-[#0e7490]">
          <Info className="mt-0.5 h-[18px] w-[18px] flex-none" />
          <span>
            หมดเวลาเข้าสู่ระบบ — เข้าสู่ระบบอีกครั้งแล้วจะกลับไปหน้าเดิมให้
          </span>
        </div>
      )}

      <label htmlFor="login-email" className={LABEL}>
        อีเมล
      </label>
      <div className={`${FIELD} px-3.5`}>
        <Mail className="h-5 w-5 flex-none text-[#9c8f7b]" aria-hidden="true" />
        <input
          id="login-email"
          name="email"
          type="email"
          required
          autoComplete="username"
          inputMode="email"
          defaultValue={state.email}
          placeholder="name@example.com"
          className={INPUT}
        />
      </div>

      <label htmlFor="login-password" className={`${LABEL} mt-4`}>
        รหัสผ่าน
      </label>
      <div className={`${FIELD} pr-1 pl-3.5`}>
        <Lock className="h-5 w-5 flex-none text-[#9c8f7b]" aria-hidden="true" />
        <input
          id="login-password"
          name="password"
          type={showPassword ? "text" : "password"}
          required
          autoComplete="current-password"
          // Visible passwords must not be autocorrected/capitalized by mobile
          // keyboards, or what's shown stops matching what's typed.
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="รหัสผ่าน"
          className={INPUT}
        />
        <button
          type="button"
          onClick={() => setShowPassword((v) => !v)}
          aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
          aria-pressed={showPassword}
          className="grid h-11 w-11 flex-none cursor-pointer place-items-center rounded-[10px] text-[#6b6258] hover:bg-[#f4ecdf]"
        >
          {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
      </div>

      {state.error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-[14px] bg-[#fbeae7] px-3.5 py-3 text-sm leading-[21px] text-[#b42318]"
        >
          <CircleAlert className="mt-0.5 h-[18px] w-[18px] flex-none" />
          <span>{state.error}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={pending}
        className="mt-6 flex h-[52px] cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-[#41704f] text-base font-bold text-white shadow-[0_6px_16px_rgba(65,112,79,.28)] transition-colors hover:bg-[#385f44] disabled:cursor-wait disabled:opacity-80 lg:mt-7"
      >
        {pending && (
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
        )}
        {pending ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ"}
        {!pending && <ArrowRight size={18} strokeWidth={2.2} />}
      </button>
    </form>
  );
}
