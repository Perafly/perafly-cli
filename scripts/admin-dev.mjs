#!/usr/bin/env node
/**
 * Yönetim paketini geliştirirken (`packages/admin`) değişiklikleri bir sitede canlı görmek için: paketin kaynağını
 * sitenin `node_modules/@perafly/admin` klasörüne kopyalar ve dosyalar değiştikçe eşitler.
 *
 *   node scripts/admin-dev.mjs --site <site>          (npm run admin:dev -- --site …)   kopyalar ve izler
 *   node scripts/admin-dev.mjs --site <site> --once   bir kez kopyalar, çıkar
 *
 * Neden: site paketi kurulu bir bağımlılık olarak kullanır (npm'den ya da `.tgz`'den); kaynağı bu repodadır. Sembolik
 * bağ ve sitenin dışını gösteren yol takma adı Next.js'in derleyicisinde proje kökünü genişletmeyi ister. Kopya ise
 * kurulu paketin tam yerinde durur: site hiçbir ayarını değiştirmez, `next dev` değişikliği kendiliğinden görür.
 *
 * Yalnız pakete giren dosyalar kopyalanır (testler ve derleme çıktıları değil). Kopya geçicidir: sitede `npm install`
 * kurulu sürümü geri getirir. Yayın için `npm run admin:pack` kullanılır.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, watch } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "packages/admin");

const args = process.argv.slice(2);
const siteIndex = args.indexOf("--site");
const site = siteIndex === -1 ? null : args[siteIndex + 1];
const once = args.includes("--once");
if (!site) {
    process.stderr.write("usage: admin-dev.mjs --site <site folder> [--once]\n");
    process.exit(2);
}
const target = join(resolve(site), "node_modules/@perafly/admin");
if (!existsSync(join(resolve(site), "node_modules"))) {
    process.stderr.write(`admin-dev: ${site} has no node_modules. Install the site's dependencies first.\n`);
    process.exit(1);
}

/** Pakete girmeyenler: testler, derleme çıktıları, paketlenmiş dosyalar, bağımlılık klasörü */
const skipped = (path) => {
    const parts = relative(source, path).split(sep);
    return parts.includes("node_modules") || parts.includes(".test-build") || /\.test\.(ts|tsx|mjs)$/.test(path) || path.endsWith(".tgz") || parts.at(-1) === "tsconfig.test.json";
};

const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (skipped(path)) return [];
    return entry.isDirectory() ? files(path) : entry.isFile() ? [path] : [];
});

const copyAll = () => {
    rmSync(target, { recursive: true, force: true });
    mkdirSync(target, { recursive: true });
    const all = files(source);
    for (const path of all) cpSync(path, join(target, relative(source, path)));
    return all.length;
};

process.stdout.write(`admin-dev: ${copyAll()} files → ${target}\n`);
if (once) process.exit(0);

// Kaydetme sırasında düzenleyiciler birkaç olay üretir: aynı dosya kısa sürede bir kez işlenir
const pending = new Map();
const sync = (name) => {
    const from = join(source, name);
    const to = join(target, name);
    if (skipped(from)) return;
    if (!existsSync(from)) rmSync(to, { recursive: true, force: true });
    else if (statSync(from).isFile()) {
        mkdirSync(dirname(to), { recursive: true });
        cpSync(from, to);
    }
    process.stdout.write(`admin-dev: ${existsSync(from) ? "→" : "×"} ${name}\n`);
};
watch(source, { recursive: true }, (_event, name) => {
    if (!name) return;
    clearTimeout(pending.get(name));
    pending.set(name, setTimeout(() => {
        pending.delete(name);
        sync(name);
    }, 60));
});
process.stdout.write("admin-dev: watching packages/admin (Ctrl+C to stop)\n");
