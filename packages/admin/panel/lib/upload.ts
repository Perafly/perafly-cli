/*
 * Panelden yüklenen görsellerin kuralları. Tarayıcı (components/admin/ImageInput.tsx) ve sunucu (app/admin/actions.ts
 * `uploadImage`) aynı sınırları buradan okur; bağlayıcı olan sunucudaki denetimdir.
 */

/**
 * Bir görselin en büyük boyutu. İstek Server Action'dan geçer: Next.js'in gövde sınırı next.config.ts'te 5 MB'tır,
 * barındırmanın işlev sınırı 4,5 MB'tır. Çok parçalı gövdenin payıyla birlikte 4 MB güvenli taraftır.
 */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

/** Kabul edilen türler → dosya uzantısı */
export const IMAGE_EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif", "image/gif": "gif" };

export const ACCEPTED_IMAGES = Object.keys(IMAGE_EXTENSIONS);

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0): boolean => signature.every((byte, index) => bytes[offset + index] === byte);

const ascii = (bytes: Uint8Array, start: number, end: number): string => String.fromCharCode(...bytes.subarray(start, end));

/**
 * Dosyanın türü, ilk baytlarından. Tarayıcının bildirdiği türe güvenilmez: adı `.png` olan bir HTML dosyası görsel
 * diye depolamaya girmesin. Tanınmayan içerik `null`'dır.
 */
export const sniffImage = (bytes: Uint8Array): string | null => {
    if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
    if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
    if (ascii(bytes, 0, 6) === "GIF87a" || ascii(bytes, 0, 6) === "GIF89a") return "image/gif";
    if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") return "image/webp";
    if (ascii(bytes, 4, 8) === "ftyp" && ["avif", "avis"].includes(ascii(bytes, 8, 12))) return "image/avif";
    return null;
};

const LETTERS: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", Ç: "c", Ğ: "g", İ: "i", Ö: "o", Ş: "s", Ü: "u" };

/** Dosya adından depolama yolunda kullanılacak parça: küçük harf, rakam ve tire; en çok 40 karakter */
export const fileStem = (name: string): string => {
    // Yalnız dosyanın adı (klasör parçası değil), uzantısı olmadan
    const base = name.split(/[\\/]/).pop() ?? "";
    const stem = base.replace(/\.[A-Za-z0-9]{1,5}$/, "").replace(/[çğıöşüÇĞİÖŞÜ]/g, (letter) => LETTERS[letter] ?? letter);
    return (
        stem
            .normalize("NFKD")
            .replace(/[^ -~]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 40)
            .replace(/-+$/, "") || "gorsel"
    );
};

/** Depolama yolu (`public/uploads/…`) → sitedeki adresi (`/_files/uploads/…`) */
export const sitePath = (storagePath: string): string => `/_files/${storagePath.replace(/^public\//, "").split("/").map(encodeURIComponent).join("/")}`;
