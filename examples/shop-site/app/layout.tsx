import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Instrument_Serif } from "next/font/google";
import type { ReactNode } from "react";
import { siteLocale } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = { title: "Shop" };

export const viewport: Viewport = { themeColor: "#f7f5f0", colorScheme: "light" };

/*
 * The theme's two type families. next/font downloads them when the site is built and serves them from the site
 * itself, so visitors never ask another server for anything. Each one becomes a CSS variable that app/globals.css
 * uses. "latin-ext" is loaded ahead of time because the shop is written in Turkish (ç, ğ, ı, ş…).
 */
const sans = Instrument_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-instrument-sans", display: "swap" });
const serif = Instrument_Serif({ weight: "400", style: ["normal", "italic"], subsets: ["latin", "latin-ext"], variable: "--font-instrument-serif", display: "swap" });

/* The root layout holds only the document. The shop brings its own chrome (app/(site)/layout.tsx), and so does the
 * admin panel under app/admin, which comes from @perafly/admin. */
export default function RootLayout({ children }: { children: ReactNode }) {
    return (
        <html lang={siteLocale()} className={`${sans.variable} ${serif.variable}`}>
            <body>{children}</body>
        </html>
    );
}
