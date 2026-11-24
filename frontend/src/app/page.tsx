"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Leaf, RefreshCw } from "lucide-react";
import Link from "next/link";

export default function Home() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/dashboard");
  }, [router]);

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <div className="text-center rounded-3xl border border-slate-200/80 bg-white p-8 max-w-sm w-full shadow-lg">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-md mx-auto mb-4">
          <Leaf size={28} />
        </div>
        <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
          SoilSense AI
        </h1>
        <p className="mt-1 text-xs text-slate-500">
          Entering Soil Intelligence Platform...
        </p>
        <div className="mt-6 flex justify-center">
          <RefreshCw size={22} className="text-emerald-600 animate-spin" />
        </div>
        <p className="mt-4 text-xs text-slate-400">
          If you are not redirected automatically,{" "}
          <Link
            href="/dashboard"
            className="font-bold text-emerald-700 hover:underline"
          >
            click here
          </Link>
          .
        </p>
      </div>
    </main>
  );
}
