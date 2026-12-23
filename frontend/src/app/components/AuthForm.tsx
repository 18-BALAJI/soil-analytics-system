"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Eye, EyeOff, LoaderCircle } from "lucide-react";
import AuthShell from "./AuthShell";
import { authApi } from "../lib/api";
import { useI18n } from "../lib/i18n";

type Mode = "login" | "register" | "verify" | "forgot" | "reset";
const titles: Record<Mode, { title: string; subtitle: string }> = {
  login: { title: "Welcome back", subtitle: "Sign in to view your fields and soil reports." },
  register: { title: "Create your account", subtitle: "Enter your email to get started." },
  verify: { title: "Verify your email", subtitle: "Enter the 6-digit code sent to your email." },
  forgot: { title: "Reset your password", subtitle: "Enter your registered email to receive a reset code." },
  reset: { title: "Choose a new password", subtitle: "Enter the code from your email and your new password." },
};

function resolveNextDestination(searchNext: string | null): string {
  const next = searchNext || sessionStorage.getItem("soil_next");
  sessionStorage.removeItem("soil_next");
  if (!next) return "/dashboard";
  const candidate = new URL(next, window.location.origin);
  const roots = ["/dashboard", "/analysis", "/records", "/images", "/settings", "/admin"];
  if (
    candidate.origin === window.location.origin &&
    roots.some((root) => candidate.pathname === root || candidate.pathname.startsWith(`${root}/`))
  ) {
    return candidate.pathname + candidate.search;
  }
  return "/dashboard";
}

export default function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const search = useSearchParams();
  const { tx, txf } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [identifier, setIdentifier] = useState("");
  const [hasStoredIdentifier, setHasStoredIdentifier] = useState(true);
  const [purpose, setPurpose] = useState<"register" | "login">("login");
  const [rememberMe, setRememberMe] = useState(false);
  const [googleState, setGoogleState] = useState<
    "checking" | "enabled" | "disabled" | "unavailable"
  >("checking");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const stored = sessionStorage.getItem("soil_identifier") || "";
      setIdentifier(stored);
      setHasStoredIdentifier(Boolean(stored));
      setPurpose(
        sessionStorage.getItem("soil_otp_purpose") === "register" ? "register" : "login",
      );
      const resendAt = Number(sessionStorage.getItem("soil_resend_at") || 0);
      setSeconds(Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!["login", "register", "forgot"].includes(mode)) return;
    let active = true;
    const oauthErr = search.get("oauth_error");
    const googleComplete = search.get("google_complete");

    if (mode === "login" && oauthErr) {
      const errorMap: Record<string, string> = {
        google_cancelled: "Google sign-in was cancelled.",
        google_email_unverified: "Google account email is not verified.",
        google_not_configured:
          "Google sign-in needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET configured in .env.",
        account_disabled: "This account has been disabled by an administrator.",
      };
      const mapped =
        errorMap[oauthErr] || "Google sign-in could not be verified. Please try again.";
      window.setTimeout(() => {
        if (active) setError(tx(mapped));
      }, 0);
    }

    if (mode === "login" || mode === "register") {
      const checkProviders = (attempt: number) => {
        authApi
          .providers()
          .then((res) => {
            if (!active) return;
            setGoogleState(res.google_enabled ? "enabled" : "disabled");
          })
          .catch(() => {
            if (!active) return;
            if (attempt < 2) {
              window.setTimeout(() => {
                if (active) checkProviders(attempt + 1);
              }, 2000);
            } else {
              setGoogleState("unavailable");
            }
          });
      };
      checkProviders(0);
    }

    authApi
      .me()
      .then(() => {
        if (!active) return;
        const nextDest =
          googleComplete === "1"
            ? resolveNextDestination(search.get("next"))
            : "/dashboard";
        router.replace(nextDest);
      })
      .catch(() => {
        if (active && googleComplete === "1") {
          setError(tx("Google sign-in could not be verified. Please try again."));
        }
      });
    return () => {
      active = false;
    };
  }, [mode, router, search, tx]);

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
    setBusy(true);
    setError("");
    setNotice("");
    const values = new FormData(event.currentTarget);
    const text = (key: string) => String(values.get(key) || "").trim();
    try {
      if (mode === "login") {
        const id = text("identifier");
        const data = await authApi.login(
          id,
          text("password"),
          values.get("remember_me") === "on",
        );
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
        if (text("password") !== text("confirm_password")) {
          throw new Error("Passwords do not match.");
        }
        if (values.get("terms") !== "on") {
          throw new Error("Please accept the terms to create an account.");
        }
        await authApi.register({
          full_name: text("full_name"),
          email: id,
          password: text("password"),
          terms_accepted: values.get("terms") === "on",
        });
        saveFlow(id, "register");
        setSeconds(60);
        router.push("/verify-otp");
      } else if (mode === "verify") {
        const activeId = (identifier || text("identifier")).trim();
        if (!activeId) throw new Error("Enter your email address.");
        await authApi.verifyOtp(activeId, text("code"), purpose);
        sessionStorage.removeItem("soil_otp_purpose");
        router.replace(resolveNextDestination(search.get("next")));
      } else if (mode === "forgot") {
        const id = text("identifier");
        await authApi.forgotPassword(id);
        saveFlow(id, "password_reset");
        setSeconds(60);
        router.push("/reset-password");
      } else {
        const password = text("password");
        if (password !== text("confirm_password")) {
          throw new Error("Passwords do not match.");
        }
        await authApi.resetPassword(identifier, text("code"), password);
        sessionStorage.removeItem("soil_identifier");
        setNotice("Password updated. You can now sign in.");
        router.push("/login");
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not complete that request.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (!identifier || seconds > 0) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const otpPurpose = mode === "reset" ? "password_reset" : purpose;
      await authApi.sendOtp(identifier, otpPurpose);
      sessionStorage.setItem("soil_resend_at", String(Date.now() + 60_000));
      setSeconds(60);
      setNotice("A fresh verification code has been requested.");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to request another code.",
      );
    } finally {
      setBusy(false);
    }
  }

  const googleLoginHref = (() => {
    const params = new URLSearchParams();
    if (rememberMe) params.set("remember_me", "true");
    const nextParam = search.get("next");
    if (nextParam) params.set("next", nextParam);
    const qs = params.toString();
    return `/api/auth/google/login${qs ? `?${qs}` : ""}`;
  })();

  function handleGoogleUnavailableClick() {
    setError("");
    setNotice(
      tx("Google sign-in needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET configured in .env."),
    );
  }

  const inputClass =
    "mt-1.5 h-12 w-full rounded-xl border border-[#29372D] bg-[#0D1410] px-4 text-sm font-medium text-[#E8EEE8] outline-none transition placeholder:text-[#7D8C82] focus:border-[#25A56A] focus:bg-[#111B15] focus:ring-2 focus:ring-[#25A56A]/20";
  const labelClass = "text-xs font-semibold text-[#C7D4C9]";

  return (
    <AuthShell>
      <div className="ss-fade-up ss-card rounded-2xl p-6 sm:p-8 border-[#29372D]">
        <div className="mb-6">
          <h2 className="text-2xl font-semibold tracking-tight text-[#E8EEE8]">
            {tx(titles[mode].title)}
          </h2>
          <p className="mt-1.5 text-sm text-[#9BA99F]">
            {tx(titles[mode].subtitle)}
          </p>
          {(mode === "verify" || mode === "reset") && identifier && (
            <p className="mt-2.5 break-all text-xs font-semibold text-[#C5A66A]">
              {identifier}
            </p>
          )}
        </div>

        {(mode === "login" || mode === "register") && (
          <div className="mb-5 space-y-4">
            {googleState !== "disabled" ? (
              <a
                href={googleLoginHref}
                className="ss-btn-tactile flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-[#29372D] bg-[#17241C] hover:bg-[#1E2E24] hover:border-[#3B5242] px-4 text-sm font-semibold text-[#E8EEE8] transition"
              >
                <svg className="h-4.5 w-4.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.24 1.25-.96 2.31-2.04 3.02l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.48 0-.72-.06-1.41-.19-2.08H12z"
                  />
                  <path
                    fill="#4285F4"
                    d="M12 22c2.7 0 4.97-.9 6.62-2.42l-3.3-2.56c-.9.6-2.05.96-3.32.96-2.56 0-4.72-1.73-5.49-4.05H3.1v2.64A10 10 0 0 0 12 22z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M6.51 13.93A5.98 5.98 0 0 1 6.2 12c0-.67.12-1.32.31-1.93V7.43H3.1A10 10 0 0 0 2 12c0 1.61.39 3.14 1.1 4.57l3.41-2.64z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 6.02c1.47 0 2.79.5 3.83 1.5l2.87-2.87C16.96 3.03 14.7 2 12 2a10 10 0 0 0-8.9 5.43l3.41 2.64C7.28 7.75 9.44 6.02 12 6.02z"
                  />
                </svg>
                <span>{tx("Continue with Google")}</span>
              </a>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleUnavailableClick}
                className="ss-btn-tactile flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-[#29372D] bg-[#17241C] hover:bg-[#1E2E24] hover:border-[#3B5242] px-4 text-sm font-semibold text-[#E8EEE8] transition disabled:opacity-60"
              >
                <svg className="h-4.5 w-4.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.24 1.25-.96 2.31-2.04 3.02l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.48 0-.72-.06-1.41-.19-2.08H12z"
                  />
                  <path
                    fill="#4285F4"
                    d="M12 22c2.7 0 4.97-.9 6.62-2.42l-3.3-2.56c-.9.6-2.05.96-3.32.96-2.56 0-4.72-1.73-5.49-4.05H3.1v2.64A10 10 0 0 0 12 22z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M6.51 13.93A5.98 5.98 0 0 1 6.2 12c0-.67.12-1.32.31-1.93V7.43H3.1A10 10 0 0 0 2 12c0 1.61.39 3.14 1.1 4.57l3.41-2.64z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 6.02c1.47 0 2.79.5 3.83 1.5l2.87-2.87C16.96 3.03 14.7 2 12 2a10 10 0 0 0-8.9 5.43l3.41 2.64C7.28 7.75 9.44 6.02 12 6.02z"
                  />
                </svg>
                <span>{tx("Continue with Google")}</span>
              </button>
            )}

            <div className="relative flex items-center justify-center">
              <span className="h-px w-full bg-[#29372D]" />
              <span className="shrink-0 bg-[#111B15] px-3 text-[11px] font-medium uppercase tracking-wider text-[#7D8C82]">
                {tx("or continue with email")}
              </span>
              <span className="h-px w-full bg-[#29372D]" />
            </div>
          </div>
        )}

        <form className="space-y-4" onSubmit={submit}>
          {mode === "register" && (
            <div>
              <label className={labelClass} htmlFor="full_name">
                {tx("Full name")}
              </label>
              <input
                className={inputClass}
                id="full_name"
                name="full_name"
                autoComplete="name"
                required
                minLength={2}
                maxLength={160}
                placeholder="Your name"
              />
            </div>
          )}

          {(mode === "login" ||
            mode === "register" ||
            mode === "forgot" ||
            ((mode === "verify" || mode === "reset") && !hasStoredIdentifier)) && (
            <div>
              <label className={labelClass} htmlFor="identifier">
                {tx("Email address")}
              </label>
              <input
                className={inputClass}
                id="identifier"
                name="identifier"
                type="email"
                autoComplete="email"
                value={mode === "verify" || mode === "reset" ? identifier : undefined}
                onChange={
                  mode === "verify" || mode === "reset"
                    ? (e) => setIdentifier(e.target.value)
                    : undefined
                }
                required
                minLength={3}
                placeholder="you@example.com"
              />
            </div>
          )}

          {(mode === "login" || mode === "register" || mode === "reset") && (
            <div>
              <label className={labelClass} htmlFor="password">
                {mode === "reset" ? tx("New password") : tx("Password")}
              </label>
              <div className="relative">
                <input
                  className={`${inputClass} pr-12`}
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  required
                  minLength={mode === "login" ? 1 : 5}
                  maxLength={128}
                  placeholder={mode === "login" ? "Enter your password" : "At least 5 characters"}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-[#7D8C82] hover:text-[#E8EEE8]"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
          )}

          {mode === "register" && (
            <div>
              <label className={labelClass} htmlFor="confirm_password">
                {tx("Confirm password")}
              </label>
              <input
                className={inputClass}
                id="confirm_password"
                name="confirm_password"
                type="password"
                autoComplete="new-password"
                required
                minLength={5}
                maxLength={128}
              />
            </div>
          )}

          {(mode === "verify" || mode === "reset") && (
            <div>
              <label className={labelClass} htmlFor="code">
                {tx("6-digit verification code")}
              </label>
              <input
                className={`${inputClass} text-center font-mono text-lg tracking-[0.4em] tabular-nums`}
                id="code"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                placeholder="••••••"
              />
            </div>
          )}

          {mode === "reset" && (
            <div>
              <label className={labelClass} htmlFor="confirm_password">
                {tx("Confirm new password")}
              </label>
              <input
                className={inputClass}
                id="confirm_password"
                name="confirm_password"
                type="password"
                autoComplete="new-password"
                required
                minLength={5}
                maxLength={128}
              />
            </div>
          )}

          {mode === "register" && (
            <label className="flex items-start gap-2.5 pt-1 text-xs leading-5 text-[#9BA99F]">
              <input className="mt-1 accent-[#25A56A]" type="checkbox" name="terms" required />
              <span>{tx("I accept the terms of use and privacy policy.")}</span>
            </label>
          )}

          {mode === "login" && (
            <div className="flex items-center justify-between gap-2 pt-0.5 text-xs">
              <label className="flex items-center gap-2 text-[#9BA99F]">
                <input
                  type="checkbox"
                  name="remember_me"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="accent-[#25A56A]"
                />
                <span>{tx("Remember me")}</span>
              </label>
              <Link
                className="font-semibold text-[#C5A66A] hover:underline"
                href="/forgot-password"
              >
                {tx("Forgot password?")}
              </Link>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-[#5B272A] bg-[#2D1416] px-3.5 py-2.5 text-xs leading-5 text-[#F5D0D0]"
            >
              <p>{error}</p>
              {mode === "register" && error.toLowerCase().includes("already exists") && (
                <p className="mt-1.5 flex items-center gap-3 font-semibold text-[#C5A66A]">
                  <Link className="underline hover:text-[#E8EEE8]" href="/login">
                    {tx("Sign in")}
                  </Link>
                  <Link className="underline hover:text-[#E8EEE8]" href="/forgot-password">
                    {tx("Forgot password?")}
                  </Link>
                </p>
              )}
            </div>
          )}

          {notice && (
            <p
              role="status"
              className="rounded-xl border border-[#25A56A]/35 bg-[#123325] px-3.5 py-2.5 text-xs leading-5 text-[#E8EEE8]"
            >
              {notice}
            </p>
          )}

          <button
            disabled={busy}
            type="submit"
            className="ss-btn-tactile inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#174B35] hover:bg-[#1E6044] border border-[#25A56A]/40 px-4 text-sm font-semibold text-[#E8EEE8] shadow-md transition disabled:opacity-60"
          >
            {busy && <LoaderCircle size={17} className="animate-spin" />}
            <span>
              {mode === "login"
                ? tx("Sign in")
                : mode === "register"
                ? tx("Create account")
                : mode === "verify"
                ? tx("Verify & Continue")
                : mode === "forgot"
                ? tx("Send Reset Code")
                : tx("Update Password")}
            </span>
            {!busy && <ArrowRight size={16} className="text-[#C5A66A]" />}
          </button>
        </form>

        {(mode === "verify" || mode === "reset") && (
          <div className="mt-5 flex items-center justify-between text-xs">
            <span className="text-[#9BA99F]">{tx("Didn't receive a code?")}</span>
            <button
              type="button"
              disabled={busy || seconds > 0}
              onClick={() => void resend()}
              className="font-semibold text-[#C5A66A] disabled:text-[#7D8C82]"
            >
              {seconds > 0 ? txf("Resend in {seconds}s", { seconds }) : tx("Resend code")}
            </button>
          </div>
        )}

        <div className="mt-6 border-t border-[#29372D] pt-5 text-center text-sm text-[#9BA99F]">
          {mode === "login" && (
            <>
              {tx("New to SoilSense AI?")}{" "}
              <Link className="font-semibold text-[#25A56A] hover:underline" href="/register">
                {tx("Create account")}
              </Link>
            </>
          )}
          {mode === "register" && (
            <>
              {tx("Already have an account?")}{" "}
              <Link className="font-semibold text-[#25A56A] hover:underline" href="/login">
                {tx("Sign in")}
              </Link>
            </>
          )}
          {mode === "verify" && (
            <Link
              className="inline-flex items-center gap-1 font-semibold text-[#E8EEE8] hover:text-[#C5A66A]"
              href={purpose === "register" ? "/register" : "/login"}
            >
              <ArrowLeft size={14} /> {tx("Back")}
            </Link>
          )}
          {(mode === "forgot" || mode === "reset") && (
            <Link
              className="inline-flex items-center gap-1 font-semibold text-[#E8EEE8] hover:text-[#C5A66A]"
              href="/login"
            >
              <ArrowLeft size={14} /> {tx("Back to sign in")}
            </Link>
          )}
        </div>
      </div>
    </AuthShell>
  );
}
