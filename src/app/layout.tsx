import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { AppShell } from "@/components/app-shell";
import { LanguageRuntime } from "@/components/language";
import { AuthProvider } from "@/components/auth-provider";
import { PwaRuntime } from "@/components/pwa";
import { ToastProvider } from "@/components/ui";
import { APP_DESCRIPTION, APP_NAME } from "@/lib/config";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: `${APP_NAME} — Pilotage voyages`,
    template: `%s · ${APP_NAME}`,
  },
  description: APP_DESCRIPTION,
  applicationName: APP_NAME,
  manifest: "/manifest.webmanifest",
  formatDetection: { telephone: false },
  appleWebApp: {
    capable: true,
    title: APP_NAME,
    statusBarStyle: "default",
  },
  openGraph: {
    title: `${APP_NAME} — Pilotage voyages`,
    description: APP_DESCRIPTION,
    type: "website",
    locale: "fr_FR",
    siteName: APP_NAME,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#0a6659",
  viewportFit: "cover",
};

/**
 * Captures `beforeinstallprompt` before React hydrates, so the native install
 * dialog stays available even when the user presses "Installer" on a page that
 * mounts much later (or after a client-side navigation).
 */
const INSTALL_CAPTURE_SCRIPT = `
(function () {
  window.__voyaproInstallPrompt = window.__voyaproInstallPrompt || null;
  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    window.__voyaproInstallPrompt = event;
  });
  window.addEventListener("appinstalled", function () {
    window.__voyaproInstallPrompt = null;
  });
})();
`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      className={`${geistSans.variable} ${geistMono.variable} h-full`}
    >
      <body className="min-h-full">
        <Script id="voyapro-install-capture" strategy="beforeInteractive">
          {INSTALL_CAPTURE_SCRIPT}
        </Script>
        <ToastProvider>
          <LanguageRuntime />
          <AuthProvider>
            <PwaRuntime />
            <AppShell>{children}</AppShell>
          </AuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
