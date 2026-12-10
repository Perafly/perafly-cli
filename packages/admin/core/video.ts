/*
 * Video adresi: YouTube ya da Vimeo bağlantısı, ya da doğrudan bir `.mp4` / `.webm` dosyası.
 *
 * Adres sıkı okunur: yalnız bilinen adreslerin bilinen biçimleri ve geçerli kimlikleri kabul edilir; çerçeveye giden
 * adres burada kurulur (kişinin yazdığı adres sayfaya olduğu gibi girmez). YouTube çerezsiz alan adından
 * (`youtube-nocookie.com`), Vimeo izlemesiz (`dnt=1`) açılır.
 */

/** Çizilecek kaynak: gömülen oynatıcı ya da sayfadaki `<video>` */
export type VideoSource = { kind: "frame"; src: string } | { kind: "file"; src: string; type: "video/mp4" | "video/webm" };

const YOUTUBE_ID = /^[\w-]{11}$/;
const VIMEO_ID = /^\d{6,12}$/;
const VIMEO_HASH = /^[\da-f]{6,20}$/i;
const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"]);
const VIMEO_HOSTS = new Set(["vimeo.com", "www.vimeo.com", "player.vimeo.com"]);
/** Göreli adresi çözmek için yer tutucu kök: `.invalid` hiçbir zaman gerçek bir alan adı olmaz */
const BASE = "https://pf.invalid";

/** YouTube'un başlangıç zamanı: `90`, `90s` ya da `1m30s` → saniye */
const seconds = (value: string | null): number => {
  const match = value ? /^(?:(\d{1,2})h)?(?:(\d{1,4})m)?(?:(\d{1,6})s?)?$/.exec(value) : null;
  if (!match) return 0;
  return Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0);
};

const youtube = (url: URL): string | null => {
  const parts = url.pathname.split("/").filter(Boolean);
  let id: string | undefined;
  if (url.hostname === "youtu.be") id = parts.length === 1 ? parts[0] : undefined;
  else if (YOUTUBE_HOSTS.has(url.hostname)) {
    if (parts.length === 1 && parts[0] === "watch") id = url.searchParams.get("v") ?? undefined;
    else if (parts.length === 2 && ["embed", "shorts", "live"].includes(parts[0])) id = parts[1];
  }
  if (!id || !YOUTUBE_ID.test(id)) return null;
  const start = seconds(url.searchParams.get("t") ?? url.searchParams.get("start"));
  return `https://www.youtube-nocookie.com/embed/${id}?rel=0${start ? `&start=${start}` : ""}`;
};

const vimeo = (url: URL): string | null => {
  if (!VIMEO_HOSTS.has(url.hostname)) return null;
  const parts = url.pathname.split("/").filter(Boolean);
  let id: string | undefined;
  let hash: string | null = null;
  if (url.hostname === "player.vimeo.com") {
    if (parts.length === 2 && parts[0] === "video") id = parts[1];
    hash = url.searchParams.get("h");
  } else if (parts.length === 1 || parts.length === 2) {
    // vimeo.com/123456789 ya da liste dışı video: vimeo.com/123456789/abcdef1234
    id = parts[0];
    hash = parts[1] ?? null;
  } else if (parts.length === 3 && parts[0] === "channels") id = parts[2];
  if (!id || !VIMEO_ID.test(id) || (hash !== null && !VIMEO_HASH.test(hash))) return null;
  return `https://player.vimeo.com/video/${id}?dnt=1${hash ? `&h=${hash}` : ""}`;
};

/** Doğrudan dosya: sitede bir yol ya da `https://` adresi, uzantısı `.mp4` ya da `.webm` */
const file = (raw: string, url: URL): VideoSource | null => {
  const local = url.origin === BASE && raw.startsWith("/") && !raw.startsWith("//");
  if (!local && url.protocol !== "https:") return null;
  const extension = /\.(mp4|webm)$/i.exec(url.pathname)?.[1]?.toLowerCase();
  if (!extension) return null;
  return { kind: "file", src: local ? `${url.pathname}${url.search}` : url.href, type: extension === "mp4" ? "video/mp4" : "video/webm" };
};

/** Adresin gösterdiği video; tanınmayan adreste `null` */
export const videoSource = (value: string): VideoSource | null => {
  const raw = value.trim();
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw, BASE);
  } catch {
    return null;
  }
  if (url.protocol === "https:" || url.protocol === "http:") {
    const frame = youtube(url) ?? vimeo(url);
    if (frame) return { kind: "frame", src: frame };
  }
  return file(raw, url);
};
