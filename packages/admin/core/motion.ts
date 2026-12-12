/*
 * Bloğun animasyonları: bir tetikleyici (görününce, üzerine gelince, basınca, sürekli, kaydırırken, imleci izlerken)
 * ve o tetikleyicide bloğun aldığı hâl.
 *
 * Hâl, bloğun tasarımdaki yerine göredir (`MotionState`): "görününce" ve "kaydırırken" bloğun başladığı hâli,
 * ötekiler ulaştığı hâli söyler. Blok her zaman tasarımdaki hâlinde durur; animasyon oradan çıkar ya da oraya varır.
 *
 * Burası veridir: doğrulama, hazır ayarlar, yay eğrisi. Sayfada oynatan ../react/Motion.tsx'tir.
 */
import type { UiLang } from "./lang";
import { normalizeTransform, tuned, type Transform } from "./look";

/**
 * İki dildeki ad ya da açıklama. Dışa açılan listeler (`MOTION_ON`, `EASES`, `MOTION_PRESETS`) Türkçe adlarıyla bugünkü
 * biçimindedir; düzenleyici aynı listeleri arayüzün dilinde alır: `motionKinds(UI_LANG)`, `eases(UI_LANG)`,
 * `motionPresets(UI_LANG)`.
 */
type Label = Readonly<Record<UiLang, string>>;

const ON_LIST = [
  { on: "appear", label: { tr: "Görününce", en: "On appear" }, hint: { tr: "Blok ekrana girdiğinde bir kez", en: "Once, when the block comes into view" } },
  { on: "hover", label: { tr: "Üzerine gelince", en: "On hover" }, hint: { tr: "İmleç bloğun üzerindeyken", en: "While the pointer is over the block" } },
  { on: "press", label: { tr: "Basınca", en: "On press" }, hint: { tr: "Bloğa basılı tutulurken", en: "While the block is held down" } },
  { on: "loop", label: { tr: "Sürekli", en: "Loop" }, hint: { tr: "Durmadan, ileri geri", en: "Back and forth, without stopping" } },
  { on: "scroll", label: { tr: "Kaydırırken", en: "On scroll" }, hint: { tr: "Sayfa kaydıkça ilerler", en: "Moves as the page scrolls" } },
  { on: "follow", label: { tr: "İmleci izle", en: "Follow pointer" }, hint: { tr: "İmlecin yönüne doğru", en: "Toward the pointer" } },
] as const satisfies readonly { on: string; label: Label; hint: Label }[];

/** Tetikleyici türleri `lang` dilinde */
export const motionKinds = (lang: UiLang) => ON_LIST.map(({ on, label, hint }) => ({ on, label: label[lang], hint: hint[lang] }));

export const MOTION_ON = motionKinds("tr");
export type MotionOn = (typeof MOTION_ON)[number]["on"];

const EASE_LIST = [
  { ease: "spring", label: { tr: "Yay", en: "Spring" } },
  { ease: "ease-out", label: { tr: "Yavaşlayarak", en: "Slow down" } },
  { ease: "ease-in-out", label: { tr: "Yumuşak", en: "Smooth" } },
  { ease: "ease-in", label: { tr: "Hızlanarak", en: "Speed up" } },
  { ease: "linear", label: { tr: "Sabit hız", en: "Constant speed" } },
] as const satisfies readonly { ease: string; label: Label }[];

/** Hız eğrileri `lang` dilinde */
export const eases = (lang: UiLang) => EASE_LIST.map(({ ease, label }) => ({ ease, label: label[lang] }));

export const EASES = eases("tr");
export type Ease = (typeof EASES)[number]["ease"];

/** Bloğun bir tetikleyicideki hâli: tasarımdaki hâline göre */
export interface MotionState extends Transform {
  /** Yüzde, 0 … 100; 100 tasarımdaki saydamlığı */
  opacity?: number;
}

export interface MotionTrigger {
  on: MotionOn;
  /** Seçilen hazır ayarın adı (`MOTION_PRESETS`); yalnız panelde seçili göstermek içindir, elle değişince düşer */
  preset?: string;
  state: MotionState;
  ease: Ease;
  /** Yayın esnekliği, 0 … 1 (yalnız `spring`) */
  bounce: number;
  /** Saniye, 0.1 … 20 */
  duration: number;
  /** Saniye, 0 … 10 */
  delay: number;
}

/** Bir blokta en çok tetikleyici: her türden bir tane */
export const MOTION_LIMIT = MOTION_ON.length;

export const MOTION_DEFAULTS = { ease: "spring", bounce: 0.1, duration: 0.8, delay: 0 } as const satisfies Pick<MotionTrigger, "ease" | "bounce" | "duration" | "delay">;

export interface MotionPreset {
  on: MotionOn;
  name: string;
  label: string;
  state: MotionState;
  ease?: Ease;
  bounce?: number;
  duration?: number;
}

const PRESET_LIST: readonly (Omit<MotionPreset, "label"> & { label: Label })[] = [
  { on: "appear", name: "pop", label: { tr: "Belir", en: "Pop" }, state: { opacity: 0, scaleX: 80, scaleY: 80 }, bounce: 0.3, duration: 0.6 },
  { on: "appear", name: "slide", label: { tr: "Kay", en: "Slide" }, state: { opacity: 0, offsetX: -60 } },
  { on: "appear", name: "drop", label: { tr: "Düş", en: "Drop" }, state: { opacity: 0, offsetY: -60 }, bounce: 0.35 },
  { on: "appear", name: "reveal", label: { tr: "Yüksel", en: "Rise" }, state: { opacity: 0, offsetY: 40 }, ease: "ease-out" },
  { on: "appear", name: "stamp", label: { tr: "Damga", en: "Stamp" }, state: { opacity: 0, scaleX: 140, scaleY: 140, rotate: -6 }, bounce: 0.25, duration: 0.6 },
  { on: "appear", name: "zoom", label: { tr: "Yakınlaş", en: "Zoom" }, state: { opacity: 0, scaleX: 50, scaleY: 50 }, ease: "ease-out" },
  { on: "hover", name: "grow", label: { tr: "Büyü", en: "Grow" }, state: { scaleX: 106, scaleY: 106 }, duration: 0.4 },
  { on: "hover", name: "lift", label: { tr: "Kalk", en: "Lift" }, state: { offsetY: -8 }, duration: 0.4 },
  { on: "hover", name: "look", label: { tr: "Eğil", en: "Tilt" }, state: { rotate: 3 }, duration: 0.4 },
  { on: "hover", name: "jump", label: { tr: "Zıpla", en: "Jump" }, state: { offsetY: -14 }, bounce: 0.6, duration: 0.5 },
  { on: "hover", name: "squish", label: { tr: "Ez", en: "Squish" }, state: { scaleX: 106, scaleY: 94 }, bounce: 0.5, duration: 0.5 },
  { on: "hover", name: "jitter", label: { tr: "Titre", en: "Jitter" }, state: { rotate: -2, offsetX: 3 }, bounce: 0.8, duration: 0.4 },
  { on: "press", name: "push", label: { tr: "Bas", en: "Push" }, state: { scaleX: 95, scaleY: 95 }, duration: 0.25 },
  { on: "press", name: "sink", label: { tr: "Çök", en: "Sink" }, state: { offsetY: 4, opacity: 85 }, duration: 0.2 },
  { on: "press", name: "tilt", label: { tr: "Yat", en: "Lean" }, state: { rotate: -3, scaleX: 97, scaleY: 97 }, duration: 0.25 },
  { on: "loop", name: "float", label: { tr: "Süzül", en: "Float" }, state: { offsetY: -12 }, ease: "ease-in-out", duration: 3 },
  { on: "loop", name: "pulse", label: { tr: "Nabız", en: "Pulse" }, state: { scaleX: 105, scaleY: 105 }, ease: "ease-in-out", duration: 1.6 },
  { on: "loop", name: "sway", label: { tr: "Salın", en: "Sway" }, state: { rotate: 4 }, ease: "ease-in-out", duration: 2.4 },
  { on: "loop", name: "spin", label: { tr: "Dön", en: "Spin" }, state: { rotate: 360 }, ease: "linear", duration: 8 },
  { on: "scroll", name: "fade", label: { tr: "Solarak gel", en: "Fade in" }, state: { opacity: 0 }, ease: "linear" },
  { on: "scroll", name: "rise", label: { tr: "Yüksel", en: "Rise" }, state: { opacity: 0, offsetY: 80 }, ease: "linear" },
  { on: "scroll", name: "parallax", label: { tr: "Paralaks", en: "Parallax" }, state: { offsetY: 120 }, ease: "linear" },
  { on: "scroll", name: "scale", label: { tr: "Büyüyerek gel", en: "Grow in" }, state: { scaleX: 80, scaleY: 80 }, ease: "linear" },
  { on: "follow", name: "drift", label: { tr: "Sürüklen", en: "Drift" }, state: { offsetX: 16, offsetY: 16 }, duration: 0.6 },
  { on: "follow", name: "lean", label: { tr: "Yönel", en: "Turn" }, state: { rotate: 6 }, duration: 0.6 },
];

/** Hazır ayarlar `lang` dilindeki adlarıyla */
export const motionPresets = (lang: UiLang): readonly MotionPreset[] => PRESET_LIST.map((preset) => ({ ...preset, label: preset.label[lang] }));

export const MOTION_PRESETS: readonly MotionPreset[] = motionPresets("tr");

/** Hazır ayardan tetikleyici */
export const fromPreset = (preset: MotionPreset): MotionTrigger => ({
  on: preset.on,
  preset: preset.name,
  state: { ...preset.state },
  ease: preset.ease ?? MOTION_DEFAULTS.ease,
  bounce: preset.bounce ?? MOTION_DEFAULTS.bounce,
  duration: preset.duration ?? MOTION_DEFAULTS.duration,
  delay: MOTION_DEFAULTS.delay,
});

/** Boş tetikleyici: "sıfırdan başla" */
export const blankTrigger = (on: MotionOn): MotionTrigger => ({ on, state: {}, ...MOTION_DEFAULTS });

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const stateValue = (raw: unknown): MotionState => {
  if (!isObject(raw)) return {};
  const state: MotionState = normalizeTransform(raw);
  const opacity = tuned(raw.opacity, 0, 100, 100);
  if (opacity !== undefined) state.opacity = opacity;
  return state;
};

const ranged = (value: unknown, min: number, max: number, fallback: number): number => {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Number(Math.min(max, Math.max(min, value)).toFixed(2));
};

/**
 * Güvenilmeyen girdiden tetikleyiciler: her türden en çok bir tane (ilk gelen kalır), alanları sınırlarında. Hiç
 * geçerli tetikleyici yoksa `undefined`.
 */
export const normalizeMotion = (raw: unknown): MotionTrigger[] | undefined => {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: MotionTrigger[] = [];
  for (const entry of raw) {
    if (!isObject(entry)) continue;
    const kind = MOTION_ON.find((item) => item.on === entry.on);
    if (!kind || seen.has(kind.on)) continue;
    seen.add(kind.on);
    const preset = typeof entry.preset === "string" && MOTION_PRESETS.some((item) => item.on === kind.on && item.name === entry.preset) ? entry.preset : undefined;
    out.push({
      on: kind.on,
      ...(preset ? { preset } : {}),
      state: stateValue(entry.state),
      ease: EASES.find((item) => item.ease === entry.ease)?.ease ?? MOTION_DEFAULTS.ease,
      bounce: ranged(entry.bounce, 0, 1, MOTION_DEFAULTS.bounce),
      duration: ranged(entry.duration, 0.1, 20, MOTION_DEFAULTS.duration),
      delay: ranged(entry.delay, 0, 10, MOTION_DEFAULTS.delay),
    });
  }
  return out.length ? out : undefined;
};

/** Sayfadaki ögeye yazılan hâli (`data-pfm`): yalnız oynatmak için gerekenler */
export const motionAttr = (motion: readonly MotionTrigger[]): string => JSON.stringify(motion.map(({ on, state, ease, bounce, duration, delay }) => ({ on, state, ease, bounce, duration, delay })));

/** `data-pfm`'den tetikleyiciler; bozuk değer boş listedir */
export const parseMotion = (value: string | null | undefined): MotionTrigger[] => {
  if (!value) return [];
  try {
    return normalizeMotion(JSON.parse(value)) ?? [];
  } catch {
    return [];
  }
};

/** Yay eğrisinin örnek sayısı */
const SAMPLES = 32;

/**
 * Yay hareketinin konumu, 0'dan 1'e, `t` 0 … 1 iken. `bounce` 0: hedefe aşmadan yerleşir; 1'e yaklaştıkça hedefi aşıp
 * geri gelir. Sönümlü bir yayın denklemidir; süre sonunda hareket bitmiş sayılacak kadar sönmüştür.
 */
export const springAt = (t: number, bounce: number): number => {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const zeta = Math.max(0.12, 1 - Math.max(0, Math.min(1, bounce)));
  if (zeta >= 1) {
    const omega = 9.2;
    return 1 - Math.exp(-omega * t) * (1 + omega * t);
  }
  // Zarf süre sonunda binde bire iner
  const omega = 6.9 / zeta;
  const damped = omega * Math.sqrt(1 - zeta * zeta);
  return 1 - Math.exp(-zeta * omega * t) * (Math.cos(damped * t) + ((zeta * omega) / damped) * Math.sin(damped * t));
};

/** Tetikleyicinin CSS'teki hız eğrisi. Yay, `linear()` ile örneklenir */
export const easingCss = (ease: Ease, bounce: number): string => {
  if (ease !== "spring") return ease;
  const points: string[] = [];
  for (let index = 0; index <= SAMPLES; index++) points.push(String(Number(springAt(index / SAMPLES, bounce).toFixed(4))));
  return `linear(${points.join(", ")})`;
};

/** Tetikleyicinin katman listesindeki ve paneldeki kısa adı: "Görününce" (`en`: "On appear") */
export const motionLabel = (on: MotionOn, lang: UiLang = "tr"): string => ON_LIST.find((item) => item.on === on)?.label[lang] ?? on;
