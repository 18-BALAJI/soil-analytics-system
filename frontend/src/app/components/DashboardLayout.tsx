"use client";

import React from "react";
import ApplicationShell, { ScreenBackdrop } from "./ApplicationShell";

export type { ScreenBackdrop };

export default function DashboardLayout({
  children,
  title,
  headerActions,
  backdrop = "default",
}: {
  children: React.ReactNode;
  title?: string;
  headerActions?: React.ReactNode;
  backdrop?: ScreenBackdrop;
}) {
  return (
    <ApplicationShell title={title} headerActions={headerActions} backdrop={backdrop}>
      {children}
    </ApplicationShell>
  );
}
