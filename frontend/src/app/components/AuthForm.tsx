"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Eye, EyeOff, KeyRound, LoaderCircle, ShieldCheck } from "lucide-react";
import AuthShell from "./AuthShell";
import { authApi } from "../lib/api";
import { useI18n } from "../lib/i18n";

type Mode = "login" | "register" | "verify" | "forgot" | "reset";
const titles: Record<Mode, { title: string; subtitle: string }> = {
  login: { title: "Welcome back", subtitle: "Sign in with your email address and password." },
  register: { title: "Create your account", subtitle: "Verify your email address once with a one-time code to activate your account." },
  verify: { title: "Verify your account", subtitle: "Enter the six-digit code sent to your email address. Contact your administrator if no code arrives." },
  forgot: { title: "Reset your password", subtitle: "Request a one-time code. If delivery is available, it will go to your registered email address." },
  reset: { title: "Choose a new password", subtitle: "Verify the reset code and secure your account again." },
};

function resolveNextDestination(searchNext: string | null): string {
  const next = searchNext || sessionStorage.getItem("soil_next");
  sessionStorage.removeItem("soil_next");
  if (!next) return "/dashboard";
  const candidate = new URL(next, window.location.origin);
  const roots = ["/dashboard", "/analysis", "/records", "/images", "/settings", "/admin"];
  if (candidate.origin === window.location.origin && roots.some((root) => candidate.pathname === root || candidate.pathname.startsWith(`${root}/`))) {
    return candidate.pathname + candidate.search;
  }
  return "/dashboard";
}

export default function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const search = useSearchParams();
  const { tx } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const showEmailSetupHelp = error.toLowerCase().includes("email otp is not configured");
  const [notice, setNotice] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [identifier, setIdentifier] = useState("");
  const [hasStoredIdentifier, setHasStoredIdentifier] = useState(true);
  const [purpose, setPurpose] = useState<"register" | "login">("login");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const stored = sessionStorage.getItem("soil_identifier") || "";
      setIdentifier(stored);
      setHasStoredIdentifier(Boolean(stored));
      setPurpose(sessionStorage.getItem("soil_otp_purpose") === "register" ? "register" : "login");
      const resendAt = Number(sessionStorage.getItem("soil_resend_at") || 0);
      setSeconds(Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!["login", "register", "forgot"].includes(mode)) return;
    let active = true;
    authApi.me().then(() => {
      if (active) router.replace("/dashboard");
    }).catch(() => undefined);
    return () => { active = false; };
  }, [mode, router]);
  useEffect(() => {
    if (seconds <= 0) return;
    const timer = window.setTimeout(() => setSeconds((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [seconds]);

  function saveFlow(value: string, nextPurpose: string) {
    sessionStorage.setItem("soil_identifier", value.trim());
    sessionStorage.setItem("soil_otp_purpose", nextPurpose);
    sessionStorage.setItem("soil_resend_at", String(Date.now() + 60_000));
    setIdentifier(value.trim());
    if (nextPurpose === "register" || nextPurpose === "login") {
      setPurpose(nextPurpose);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    const values = new FormData(event.currentTarget);
    const text = (key: string) => String(values.get(key) || "").trim();
    try {
      if (mode === "login") {
        const id = text("identifier");
        const data = await authApi.login(id, text("password"), values.get("remember_me") === "on");
        if (data.verification_required) {
          saveFlow(id, data.purpose === "register" ? "register" : "login");
          setSeconds(60);
          setNotice(data.message);
          if (search.get("next")) sessionStorage.setItem("soil_next", search.get("next") || "");
          router.push("/verify-otp");
        } else {
          sessionStorage.removeItem("soil_otp_purpose");
          router.replace(resolveNextDestination(search.get("next")));
        }
      } else if (mode === "register") {
        const id = text("identifier");
        if (text("password") !== text("confirm_password")) throw new Error("Passwords do not match.");
        if (values.get("terms") !== "on") throw new Error("Accept the terms to create an account.");
        await authApi.register({
          full_name: text("full_name"),
          email: id,
          password: text("password"),
          terms_accepted: values.get("terms") === "on",
        });
        saveFlow(id, "register"); setSeconds(60); router.push("/verify-otp");
      } else if (mode === "verify") {
        const activeId = (identifier || text("identifier")).trim();
        if (!activeId) throw new Error("Enter your email address.");
        const data = await authApi.verifyOtp(activeId, text("code"), purpose);
        sessionStorage.removeItem("soil_otp_purpose");
        router.replace(resolveNextDestination(search.get("next")));
        void data;
      } else if (mode === "forgot") {
        const id = text("identifier");
        await authApi.forgotPassword(id); saveFlow(id, "password_reset"); setSeconds(60);
        router.push("/reset-password");
      } else {
        const password = text("password");
        if (password !== text("confirm_password")) throw new Error("Passwords do not match.");
        await authApi.resetPassword(identifier, text("code"), password);
        sessionStorage.removeItem("soil_identifier");
        setNotice("Password updated. You can now sign in with your new password.");
        router.push("/login");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We couldn’t complete that request. Please try again.");
    } finally { setBusy(false); }
  }

  async function resend() {
    if (!identifier || seconds > 0) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const otpPurpose = mode === "reset" ? "password_reset" : purpose;
      await authApi.sendOtp(identifier, otpPurpose);
        sessionStorage.setItem("soil_resend_at", String(Date.now() + 60_000));
        setSeconds(60); setNotice("A code may arrive if the account is eligible and provider delivery succeeds. Contact your administrator if it does not.");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Unable to request another code.";
      setError(message);
    }
    finally { setBusy(false); }
  }

  const inputClass = "mt-1.5 h-12 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-700 focus:ring-4 focus:ring-emerald-800/8";
  const labelClass = "text-[13px] font-medium text-slate-700";
  const isPasswordMode = mode === "login" || mode === "register" || mode === "reset";

  return <AuthShell>
    <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_16px_45px_-30px_rgba(22,50,34,.25)] sm:p-9">
      <div className="mb-7">
        <span className="mb-4 grid h-11 w-11 place-items-center rounded-xl bg-emerald-50 text-emerald-800"><ShieldCheck size={21} /></span>
        <h2 className="text-[26px] font-semibold tracking-tight text-slate-900">{tx(titles[mode].title)}</h2>
        <p className="mt-1.5 text-sm leading-6 text-slate-500">{tx(titles[mode].subtitle)}</p>
        {(mode === "verify" || mode === "reset") && identifier && <p className="mt-3 break-all text-xs font-medium text-emerald-800">{identifier}</p>}
      </div>
      <form className="space-y-4" onSubmit={submit}>
        {mode === "register" && <div><label className={labelClass} htmlFor="full_name">Full name</label><input className={inputClass} id="full_name" name="full_name" autoComplete="name" required minLength={2} maxLength={160} placeholder="Your name" /></div>}
        {(mode === "login" || mode === "register" || mode === "forgot" || ((mode === "verify" || mode === "reset") && !hasStoredIdentifier)) && <div><label className={labelClass} htmlFor="identifier">{tx("Email address")}</label><input className={inputClass} id="identifier" name="identifier" type="email" autoComplete="email" value={mode === "verify" || mode === "reset" ? identifier : undefined} onChange={mode === "verify" || mode === "reset" ? (e) => setIdentifier(e.target.value) : undefined} required minLength={3} placeholder="you@example.com" /></div>}
        {(mode === "login" || mode === "register" || mode === "reset") && <div><label className={labelClass} htmlFor="password">{mode === "reset" ? "New password" : tx("Password")}</label><div className="relative"><input className={`${inputClass} pr-12`} id="password" name="password" type={showPassword ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={mode === "login" ? 1 : 5} maxLength={128} placeholder={mode === "login" ? "Enter your password" : "At least 5 characters"} /><button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700" aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></div>}
        {mode === "register" && <div><label className={labelClass} htmlFor="confirm_password">Confirm password</label><input className={inputClass} id="confirm_password" name="confirm_password" type="password" autoComplete="new-password" required minLength={5} maxLength={128} /></div>}
        {(mode === "verify" || mode === "reset") && <div><label className={labelClass} htmlFor="code">Six-digit verification code</label><input className={`${inputClass} text-center font-mono text-lg tracking-[.4em]`} id="code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required placeholder="••••••" /></div>}
        {mode === "reset" && <div><label className={labelClass} htmlFor="confirm_password">Confirm new password</label><input className={inputClass} id="confirm_password" name="confirm_password" type="password" autoComplete="new-password" required minLength={5} maxLength={128} /></div>}
        {mode === "register" && <label className="flex items-start gap-2.5 pt-1 text-xs leading-5 text-slate-600"><input className="mt-1 accent-emerald-800" type="checkbox" name="terms" required /><span>I accept the terms of use and privacy policy.</span></label>}
        {mode === "login" && <div className="-mt-1 flex justify-end"><Link className="text-xs font-semibold text-emerald-800 hover:text-emerald-950" href="/forgot-password">{tx("Forgot password?")}</Link></div>}
        {mode === "login" && <label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" name="remember_me" className="accent-emerald-800" /> {tx("Keep me signed in for 30 days")}</label>}
        {error && (
          <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-5 text-rose-800">
            <p>{error}</p>
            {mode === "register" && error.toLowerCase().includes("already exists") && (
              <p className="mt-1.5 flex items-center gap-3 font-semibold text-rose-900">
                <Link className="underline hover:text-emerald-900" href="/login">Sign in instead</Link>
                <Link className="underline hover:text-emerald-900" href="/forgot-password">Forgot password?</Link>
              </p>
            )}
          </div>
        )}
        {showEmailSetupHelp && <p className="-mt-2 text-xs leading-5 text-slate-600">To send real email, configure SMTP in the project <code>.env</code> file and restart the API. For local testing only, set <code>OTP_DELIVERY_PROVIDER=console</code>; the code will appear in the backend terminal instead of being emailed. Never use console delivery in production.</p>}
        {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs leading-5 text-emerald-900">{notice}</p>}
        <button disabled={busy} type="submit" className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#174b35] px-4 text-sm font-semibold text-white transition hover:bg-[#103c2a] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-800/20 disabled:cursor-wait disabled:opacity-60">
          {busy ? <LoaderCircle size={17} className="animate-spin" /> : null}
          {mode === "login" ? tx("Continue securely") : mode === "register" ? tx("Create account") : mode === "verify" ? "Verify and continue" : mode === "forgot" ? "Send reset code" : "Update password"}
          {!busy && <ArrowRight size={16} />}
        </button>
      </form>
      {(mode === "verify" || mode === "reset") && <div className="mt-5 flex items-center justify-between text-xs"><span className="text-slate-500">Didn’t receive a code?</span><button type="button" disabled={busy || seconds > 0} onClick={() => void resend()} className="font-semibold text-emerald-800 disabled:text-slate-400">{seconds > 0 ? `Resend in ${seconds}s` : "Resend code"}</button></div>}
      <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-500">
        {mode === "login" && <>{tx("New to SoilSense?")} <Link className="font-semibold text-emerald-800" href="/register">{tx("Create account")}</Link></>}
        {mode === "register" && <>Already registered? <Link className="font-semibold text-emerald-800" href="/login">{tx("Sign in")}</Link></>}
        {mode === "verify" && <Link className="inline-flex items-center gap-1 font-semibold text-slate-600" href={purpose === "register" ? "/register" : "/login"}><ArrowLeft size={14} /> Back</Link>}
        {(mode === "forgot" || mode === "reset") && <Link className="inline-flex items-center gap-1 font-semibold text-slate-600" href="/login"><ArrowLeft size={14} /> Back to sign in</Link>}
      </div>
      {isPasswordMode && <p className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-slate-400"><KeyRound size={13} /> {tx("Passwords are securely hashed and never stored in plain text.")}</p>}
    </div>
  </AuthShell>;
}
