/**
 * Örnek sitenin (`examples/content-site`) taşıdığı `@perafly/site` kopyası: yollar ve kaynak özeti.
 *
 * Paket npm'de olana dek örnek site derlenmiş kopyayı kendi klasöründe taşır (`vendor/perafly-site/`); böylece örnek
 * tek başına yayınlanabilir (`perafly publish` yalnız o klasörü yükler). Kopyanın hangi kaynaktan derlendiği
 * `SOURCE.json`'daki özettir: kaynak değişip kopya yenilenmediyse `test/example.test.ts` düşer.
 *
 *   sdkSourceHash(root)  → `packages/site/src/**` ve derleme ayarının SHA-256 özeti (yol sırasıyla, satır sonu bağımsız)
 */
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";

export const SDK_DIR = "packages/site";
export const VENDOR_DIR = "examples/content-site/vendor/perafly-site";
export const SOURCE_FILE = "SOURCE.json";
/** Girişler: örnek sitenin `tsconfig.json`'ı bu üç dosyayı `@perafly/site`, `/next` ve `/react` adlarına bağlar */
export const ENTRIES = ["index", "next", "react"];

const walk = async (dir) => {
    const out = [];
    for (const entry of await readdir(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) out.push(...(await walk(path)));
        else if (entry.isFile()) out.push(path);
    }
    return out;
};

export const sdkSourceHash = async (root) => {
    const base = join(root, SDK_DIR);
    const files = [...(await walk(join(base, "src"))), join(base, "tsup.config.ts")].sort();
    const hash = createHash("sha256");
    for (const file of files) {
        // Satır sonu depo ayarına göre değişebilir: özet içerikten gelsin, işletim sisteminden değil
        const text = (await readFile(file, "utf8")).replace(/\r\n/g, "\n");
        hash.update(`${relative(base, file).split(sep).join("/")}\u0000${text}\u0000`);
    }
    return hash.digest("hex");
};
