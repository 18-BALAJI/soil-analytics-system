"use client";

import Link from "next/link";
import { Leaf, ShieldCheck, Sprout } from "lucide-react";
import LanguagePicker from "./LanguagePicker";
import { useI18n } from "../lib/i18n";

export default function AuthShell({ children }: Readonly<{ children: React.ReactNode }>) {
  const { tx } = useI18n();
  return (
    <main className="min-h-screen bg-[#f5f7f3] text-[#18251d] lg:grid lg:grid-cols-[1.05fr_.95fr]">
      <aside className="relative hidden min-h-screen overflow-hidden bg-[#153c2c] px-12 py-10 text-white lg:flex lg:flex-col lg:justify-between xl:px-20">
        <div className="absolute -right-36 -top-28 h-[32rem] w-[32rem] rounded-full border border-white/10" />
        <div className="absolute -right-12 -top-4 h-[24rem] w-[24rem] rounded-full border border-white/10" />
        <div className="absolute -bottom-52 -left-40 h-[35rem] w-[35rem] rounded-full border border-emerald-200/10" />
        <Link href="/login" className="relative z-10 inline-flex items-center gap-3 text-white">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-emerald-400 text-[#153c2c]"><Leaf size={23} /></span>
          <span className="text-xl font-semibold tracking-tight">SoilSense <span className="text-emerald-300">AI</span></span>
        </Link>
        <div className="relative z-10 max-w-xl py-16">
          <span className="mb-6 inline-flex items-center gap-2 rounded-full border border-emerald-100/20 bg-white/5 px-3 py-1.5 text-xs font-medium text-emerald-100"><Sprout size={14} /> {tx("Soil Intelligence Platform")}</span>
          <h1 className="text-4xl font-semibold leading-[1.12] tracking-tight xl:text-5xl">{tx("Executive Soil Intelligence")}</h1>
          <p className="mt-6 max-w-lg text-base leading-7 text-emerald-50/75">{tx("Sign in to manage soil tests, images, and recommendations.")}</p>
          <div className="mt-10 flex items-center gap-3 text-sm text-emerald-50/80"><ShieldCheck size={18} className="text-emerald-300" /> {tx("Your credentials are protected")}</div>
        </div>
        <p className="relative z-10 text-xs text-emerald-50/50">© {new Date().getFullYear()} SoilSense AI · {tx("Soil Intelligence Platform")}</p>
      </aside>
      <section className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-[440px]">
          <div className="mb-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 lg:hidden">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#153c2c] text-white"><Leaf size={21} /></span>
              <span className="text-lg font-semibold">SoilSense <span className="text-emerald-700">AI</span></span>
            </div>
            <div className="ml-auto">
              <LanguagePicker />
            </div>
          </div>
          {children}
          <p className="mt-8 text-center text-xs text-slate-400">{tx("Secure access")} · {tx("Your credentials are protected")}</p>
        </div>
      </section>
    </main>
  );
}
