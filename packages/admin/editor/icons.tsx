/*
 * Düzenleyici kabuğunun simgeleri: 24'lük ızgara, 1.8 kalınlığında çizgi, yuvarlak uçlar, `currentColor`. Hepsi süstür;
 * anlamı yanlarındaki metin ya da düğmenin `aria-label`'ı taşır. Çizimlerin kendisi ./iconPaths.ts'tedir.
 */
import { PATHS, type IconName } from "./iconPaths";

export { ICON_NAMES, type IconName } from "./iconPaths";

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg className="pfe-ico" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}

/*
 * Blok türlerinin küçük çizimleri: Ekle panelinde ve katman listesinde türü bir bakışta ayırt ettirir. Çizimi olmayan
 * tür, grubunun çizimini alır.
 */
const GLYPHS: Record<string, string> = {
  // Gruplar
  "group:section": "M3 5h18v14H3zM3 10h18",
  "group:layout": "M3 4h18v16H3zM12 4v16",
  "group:element": "M5 5h14v14H5z",
  "group:data": "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
  // Düzen
  section: "M3 5h18v14H3zM7 10h10M7 14h6",
  columns: "M3 5h8v14H3zM13 5h8v14h-8z",
  grid: "M3 4h7v7H3zM14 4h7v7h-7zM3 13h7v7H3zM14 13h7v7h-7z",
  card: "M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM7 10h7M7 14h10",
  stack: "M4 5h16v5H4zM4 14h16v5H4z",
  // Ögeler
  heading: "M6 5v14M18 5v14M6 12h12",
  text: "M4 6h16M4 10h16M4 14h16M4 18h9",
  button: "M4 8h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2zM8 12h8",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.5 9h.01",
  list: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  chips: "M3 8h8a2 2 0 0 1 0 4H3a2 2 0 0 1 0-4zM13 12h8a2 2 0 0 1 0 4h-8a2 2 0 0 1 0-4z",
  feature: "M4 5h16v14H4zM8 9.5a1.5 1.5 0 1 0 0 .01M8 14h8M8 17h5",
  stat: "M5 19V11M10 19V5M15 19v-6M20 19V8",
  accordion: "M3 5h18v5H3zM3 14h18v5H3zM15 7.5l1.5 1.5L18 7.5",
  divider: "M3 12h18M7 7h10M7 17h10",
  spacer: "M4 4h16M4 20h16M12 8v8M9 10l3-3 3 3M9 14l3 3 3-3",
  // Sonradan eklenen ögeler ve serbest bölüm: simge tablosundaki çizimlerle aynı
  video: PATHS.video,
  form: PATHS.form,
  shape: PATHS.shape,
  marquee: PATHS.marquee,
  quote: PATHS.quote,
  free: "M3 5h18v14H3zM9 5v14M15 5v14M3 12h18",
};

export function Glyph({ type, group, size = 18 }: { type: string; group: string; size?: number }) {
  return (
    <svg className="pfe-glyph" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={GLYPHS[type] ?? GLYPHS[`group:${group}`] ?? GLYPHS["group:element"]} />
    </svg>
  );
}
