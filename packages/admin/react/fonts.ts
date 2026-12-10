/*
 * Site Stilleri'nde seçilebilen yazı tipleri (../core/theme.ts `FONTS`).
 *
 * Dosyaları Next.js derlemede indirir ve siteden sunar (next/font): ziyaretçinin tarayıcısı başka bir sunucuya
 * gitmez. `preload: false`: sayfaya yalnız `@font-face` tanımı girer; dosyanın kendisi, o yazı tipi sayfada gerçekten
 * kullanıldığında iner. Varsayılan temada (Sora ve Manrope) hiçbiri inmez.
 *
 * Sitenin kendi iki yazı tipi kök düzende yüklenir (app/layout.tsx) ve değişkenleriyle anılır.
 */
import { DM_Sans, Inter, Lora, Montserrat, Oswald, Playfair_Display, Poppins, Roboto_Slab, Space_Grotesk } from "next/font/google";
import type { FontKey } from "../core/theme";

// next/font çağrılarının değerleri derlemede okunur: değişken değil, yerinde yazılmış sabit olmalıdır
const inter = Inter({ subsets: ["latin", "latin-ext"], display: "swap", preload: false });
// Poppins değişken yazı tipi değildir: kalınlıkları tek tek istenir
const poppins = Poppins({ subsets: ["latin", "latin-ext"], display: "swap", preload: false, weight: ["400", "500", "600", "700", "800"] });
const montserrat = Montserrat({ subsets: ["latin", "latin-ext"], display: "swap", preload: false });
const dmSans = DM_Sans({ subsets: ["latin", "latin-ext"], display: "swap", preload: false });
const spaceGrotesk = Space_Grotesk({ subsets: ["latin", "latin-ext"], display: "swap", preload: false });
const oswald = Oswald({ subsets: ["latin", "latin-ext"], display: "swap", preload: false });
const playfair = Playfair_Display({ subsets: ["latin", "latin-ext"], display: "swap", preload: false });
const lora = Lora({ subsets: ["latin", "latin-ext"], display: "swap", preload: false });
const robotoSlab = Roboto_Slab({ subsets: ["latin", "latin-ext"], display: "swap", preload: false });

const SANS = "ui-sans-serif, system-ui, sans-serif";
const SERIF = "ui-serif, Georgia, serif";

/** Yazı tipi → `font-family` değeri. `themeCss`'e verilir (../core/theme.ts) */
export const FONT_STACKS: Readonly<Record<FontKey, string>> = {
  sora: `var(--font-sora), "Sora", ${SANS}`,
  manrope: `var(--font-manrope), "Manrope", ${SANS}`,
  inter: `${inter.style.fontFamily}, ${SANS}`,
  poppins: `${poppins.style.fontFamily}, ${SANS}`,
  montserrat: `${montserrat.style.fontFamily}, ${SANS}`,
  "dm-sans": `${dmSans.style.fontFamily}, ${SANS}`,
  "space-grotesk": `${spaceGrotesk.style.fontFamily}, ${SANS}`,
  oswald: `${oswald.style.fontFamily}, ${SANS}`,
  playfair: `${playfair.style.fontFamily}, ${SERIF}`,
  lora: `${lora.style.fontFamily}, ${SERIF}`,
  "roboto-slab": `${robotoSlab.style.fontFamily}, ${SERIF}`,
};
