import type { Metadata, Viewport } from "next";
import "./globals.css";
import { LanguageProvider } from "./lib/i18n";
import PwaRegister from "./components/PwaRegister";

export const metadata: Metadata = {
  title: "SoilSense AI",
  description:
    "AI-Powered Soil Analytics System for Nutrient Assessment & Intelligent Crop Advisory",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "SoilSense AI",
  },
};

export const viewport: Viewport = {
  themeColor: "#174b35",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
      data-scroll-behavior="smooth"
    >
      <body className="min-h-full flex flex-col">
        <LanguageProvider>
          <PwaRegister />
          {children}
        </LanguageProvider>
      </body>
    </html>
  );
}
