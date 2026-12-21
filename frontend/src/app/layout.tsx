import type { Metadata, Viewport } from "next";
import "./globals.css";
import { LanguageProvider } from "./lib/i18n";
import { ThemeProvider } from "./lib/theme";
import PwaRegister from "./components/PwaRegister";

export const metadata: Metadata = {
  title: "SoilSense AI",
  description:
    "AI-Powered Soil Analytics System for Nutrient Assessment & Intelligent Crop Advisory",
  applicationName: "SoilSense AI",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "SoilSense AI",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F4F7F4" },
    { media: "(prefers-color-scheme: dark)", color: "#090E0B" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("soil_theme");if(t==="light"||t==="dark"){var r=document.documentElement;r.dataset.theme=t;r.classList.remove("dark","light");r.classList.add(t);r.style.colorScheme=t;}}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className="h-full antialiased dark"
      data-theme="dark"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-[#090E0B] text-[#E8EEE8] transition-colors duration-200">
        <ThemeProvider>
          <LanguageProvider>
            <PwaRegister />
            {children}
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
