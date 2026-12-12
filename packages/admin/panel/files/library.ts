/*
 * Dosyalar ekranının (../../next/panel/files.tsx) saf kuralları: adresteki klasörün okunması, klasör ağacı, boyut
 * yazımı. Sunucu sayfası da istemci bileşenleri de buradan okur; React ve Next.js yoktur.
 *
 * Klasörler adreste `public/`'e göre yazılır (`?folder=uploads/2026`). API klasörleri `public/uploads/2026/` biçiminde
 * ve her listede yalnız bir düzey verir; önek `/` ile bitmezse reddeder. Ekran yalnız sitenin herkese açık dosyalarını
 * gösterir: kök `public/`'tir, `private/` hiç açılmaz.
 */
import { UI_LOCALE, formatNumber, texts } from "../../i18n";
import { MAX_UPLOAD_BYTES } from "../lib/upload";

const T = texts({
    tr: {
        accepts: (limit: number) => `JPEG, PNG, WebP, AVIF ya da GIF; en çok ${limit} MB.`,
        root: "Tüm dosyalar",
        file: "Dosya",
    },
    en: {
        accepts: (limit: number) => `JPEG, PNG, WebP, AVIF or GIF; up to ${limit} MB.`,
        root: "All files",
        file: "File",
    },
});

export const FILES = "/admin/files";

/** Yüklenebilen dosyalar, kişiye söylendiği biçimiyle */
export const ACCEPTS = T.accepts(MAX_UPLOAD_BYTES / (1024 * 1024));

/**
 * Adresteki klasör ya da kök (`""`). Baştaki `/`, `..`, ters bölü, denetim karakteri, boş parça taşıyan değer
 * kabul edilmez: ekran kökü açar. Sondaki `/` yok sayılır.
 */
export const folderParam = (raw: string | string[] | undefined): string => {
    if (typeof raw !== "string") return "";
    const value = raw.replace(/\/+$/, "");
    if (value === "" || value.length > 300 || value.startsWith("/") || value.includes("..") || value.includes("\\")) return "";
    if ([...value].some((letter) => letter.charCodeAt(0) < 32 || letter.charCodeAt(0) === 127)) return "";
    return value.split("/").some((part) => part === "" || part === ".") ? "" : value;
};

/** Sonraki sayfanın imi; API'nin verdiği biçimde değilse yok sayılır */
export const cursorParam = (raw: string | string[] | undefined): string | undefined =>
    typeof raw === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(raw) ? raw : undefined;

/** Klasörün API'deki öneki: `""` → `public/`, `uploads` → `public/uploads/` */
export const prefixOf = (folder: string): string => (folder ? `public/${folder}/` : "public/");

/** API'nin klasör yolu (`public/uploads/2026/`) → adresteki hâli (`uploads/2026`) */
export const folderOf = (prefix: string): string => prefix.replace(/^public\//, "").replace(/\/$/, "");

/** Klasörün adı: son parçası; kök "Tüm dosyalar"dır */
export const folderName = (folder: string): string => (folder ? folder.slice(folder.lastIndexOf("/") + 1) : T.root);

/** Ekranın adresi; parçalar ayrı ayrı kodlanır, bölü işaretleri okunur kalır */
export const filesHref = (folder: string, cursor?: string): string => {
    const params = [folder ? `folder=${folder.split("/").map(encodeURIComponent).join("/")}` : "", cursor ? `cursor=${encodeURIComponent(cursor)}` : ""].filter(Boolean);
    return params.length ? `${FILES}?${params.join("&")}` : FILES;
};

/** Kökten klasöre giden yol: `uploads/2026` → `["", "uploads", "uploads/2026"]` */
export const chainOf = (folder: string): string[] => {
    const parts = folder ? folder.split("/") : [];
    return ["", ...parts.map((_, index) => parts.slice(0, index + 1).join("/"))];
};

export interface TreeRow {
    folder: string;
    name: string;
    depth: number;
}

/**
 * Sol sütunun klasör listesi: kök, açık klasörün üst düzeylerindeki klasörler ve açık klasörün alt klasörleri; yolun
 * üstündekiler içeride açılır. `levels[i]`, `chain[i]`'nin alt klasörleridir. Adreste yazan ama listede olmayan
 * (henüz dosyası olmayan) bir klasör de yerini gösterir.
 */
export const treeOf = (chain: readonly string[], levels: readonly (readonly string[])[]): TreeRow[] => {
    const rows: TreeRow[] = [{ folder: "", name: folderName(""), depth: 0 }];
    const walk = (level: number): void => {
        const next = chain[level + 1];
        const names = [...(levels[level] ?? [])].sort((left, right) => left.localeCompare(right, UI_LOCALE));
        if (next !== undefined && !names.includes(next)) names.push(next);
        for (const folder of names) {
            rows.push({ folder, name: folderName(folder), depth: level + 1 });
            if (folder === next) walk(level + 1);
        }
    };
    walk(0);
    return rows;
};

/** Yüklenen görselin sitedeki adresi (`/_files/uploads/2026/a.png`) → klasörü (`uploads/2026`) */
export const folderOfAddress = (address: string): string | null => {
    if (!address.startsWith("/_files/")) return null;
    const parts = address.slice("/_files/".length).split("/");
    parts.pop();
    try {
        return parts.map(decodeURIComponent).join("/");
    } catch {
        return null;
    }
};

const UNITS = ["B", "KB", "MB", "GB", "TB"];

/** `27038` → `26,4 KB`; birimler 1024'lük */
export const formatBytes = (bytes: number): string => {
    let value = Math.max(0, bytes);
    let unit = 0;
    while (value >= 1024 && unit < UNITS.length - 1) {
        value /= 1024;
        unit += 1;
    }
    return `${formatNumber(value, { maximumFractionDigits: unit === 0 ? 0 : 1 })} ${UNITS[unit]}`;
};

/** Tarayıcının küçük resim olarak çizebildiği türler; ötekiler tür kutusuyla görünür */
const DRAWABLE = new Set(["image/jpeg", "image/png", "image/gif", "image/webp", "image/avif", "image/svg+xml", "image/x-icon", "image/bmp"]);

export const drawable = (contentType: string): boolean => DRAWABLE.has(contentType.split(";")[0].trim().toLowerCase());

/** Tür kutusundaki kısa ad: dosya uzantısı (`PDF`), yoksa "Dosya" */
export const extensionOf = (name: string): string => {
    const dot = name.lastIndexOf(".");
    return dot > 0 && dot < name.length - 1 ? name.slice(dot + 1, dot + 6).toUpperCase() : T.file;
};
