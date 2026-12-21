"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthUser, authApi } from "../lib/api";
import MobileBottomNav from "./MobileBottomNav";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";

export type ScreenBackdrop =
  | "default"
  | "dashboard"
  | "analysis"
  | "results"
  | "gallery"
  | "records"
  | "profile";

export interface ApplicationShellProps {
  children: React.ReactNode;
  title?: string;
  headerActions?: React.ReactNode;
  backdrop?: ScreenBackdrop;
}

export default function ApplicationShell({
  children,
  title,
  headerActions,
  backdrop,
}: ApplicationShellProps) {
  void backdrop;
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    let active = true;
    authApi
      .me()
      .then((u) => {
        if (!active) return;
        setUser(u);
        setCheckingAuth(false);
      })
      .catch(() => {
        if (!active) return;
        setCheckingAuth(false);
        router.replace("/login");
      });
    return () => {
      active = false;
    };
  }, [router]);

  return (
    <div className="min-h-screen bg-[#090E0B] text-[#E8EEE8]">
      <Sidebar user={user} />
      <div className="flex-1 flex flex-col min-w-0 lg:pl-[264px]">
        <Topbar title={title} user={user} actions={headerActions} />
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 lg:pb-10">
          {checkingAuth ? (
            <div className="space-y-4 py-4" aria-busy="true">
              <div className="h-10 w-64 rounded-xl ss-skeleton" />
              <div className="h-44 w-full rounded-2xl ss-skeleton" />
            </div>
          ) : (
            children
          )}
        </main>
      </div>
      <MobileBottomNav />
    </div>
  );
}
