import type { Metadata, Viewport } from "next";
import { Poppins } from "next/font/google";

import { PREFS_BOOT_SCRIPT } from "@/lib/prefs-boot";

import "./globals.css";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["200", "300", "400", "500", "600"],
  variable: "--font-poppins",
  display: "swap",
});

export const metadata: Metadata = {
  title: "YouDownloader",
  description: "Téléchargez en local vos vidéos (YouTube, TikTok, Facebook, Instagram, X) et les images de n'importe quelle page.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#09090a" },
    { media: "(prefers-color-scheme: light)", color: "#e9e9e6" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={poppins.variable} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: PREFS_BOOT_SCRIPT }} />
        <a className="skip-link" href="#contenu">
          Aller au contenu
        </a>
        <div className="orbs" aria-hidden="true">
          <div className="orb a" />
          <div className="orb b" />
          <div className="orb c" />
        </div>
        <div className="grain" aria-hidden="true" />
        {children}
      </body>
    </html>
  );
}
