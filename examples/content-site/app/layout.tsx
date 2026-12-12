import type { Metadata } from "next";
import { Libre_Caslon_Display, Libre_Caslon_Text } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = { title: "Content site" };

/*
 * The theme's two type families. next/font downloads them when the site is built and serves them from the site
 * itself, so visitors never ask Google for anything. Each one becomes a CSS variable that app/globals.css uses.
 *
 * `subsets` is the list a page loads before it needs them. Every other subset the family has is still served, when a
 * page uses one of its letters. Add "latin-ext" if the site is written in a language that needs it (Turkish, Polish,
 * Czech…), so those letters do not appear a moment late.
 */
const display = Libre_Caslon_Display({ weight: "400", subsets: ["latin"], variable: "--font-caslon-display" });
const text = Libre_Caslon_Text({ weight: ["400", "700"], style: ["normal", "italic"], subsets: ["latin"], variable: "--font-caslon-text" });

/* The root layout holds only the document. The public pages bring their own chrome (app/(site)/layout.tsx), and so
 * does the admin panel under app/admin, which comes from @perafly/admin. */
export default function RootLayout({ children }: { children: ReactNode }) {
    return (
        <html lang="en" className={`${display.variable} ${text.variable}`}>
            <body>{children}</body>
        </html>
    );
}
