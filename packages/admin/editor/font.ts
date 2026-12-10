/*
 * Düzenleyicinin kendi arayüzünün yazı tipi (araç çubukları, paneller, tuvaldeki düğmeler). Sitenin yazı tiplerinden
 * ayrıdır: site stilleri değişse de düzenleyici aynı görünür.
 *
 * Kabuk ve tuval, belgelerinin köküne `UI_FONT_CSS`'i basar; arayüz stilleri `var(--pfs-font)` kullanır.
 */
import { Inter } from "next/font/google";

const inter = Inter({ subsets: ["latin", "latin-ext"], display: "swap" });

/** `<style>` içeriği: `--pfs-font` değişkenini belgenin köküne tanımlar */
export const UI_FONT_CSS = `:root{--pfs-font:${inter.style.fontFamily}, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif}`;
