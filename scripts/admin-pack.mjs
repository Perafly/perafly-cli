#!/usr/bin/env node
/**
 * Yönetim paketini (`packages/admin`, `@perafly/admin`) kurulabilir bir `.tgz` olarak paketler ve, istenirse, bir sitenin
 * `vendor/` klasörüne koyar.
 *
 *   node scripts/admin-pack.mjs                 (npm run admin:pack)            → packages/admin/perafly-admin-<sürüm>.tgz
 *   node scripts/admin-pack.mjs --to <site>     (npm run admin:pack -- --to …)  → <site>/vendor/perafly-admin-<sürüm>.tgz
 *                                                                                 ve <site>/vendor/perafly-site-<sürüm>.tgz
 *   node scripts/admin-pack.mjs --to <site> --install                           … ve sitede kurar
 *
 * `--to` ile site SDK'sı (`packages/site`, `@perafly/site`) da derlenip paketlenir ve yanına konur: yönetim paketinin eş
 * bağımlılığıdır; yönetim paketinin yeni sürümü çoğu zaman SDK'nın yayımlanmamış sürümünü ister.
 *
 * Neden: yayımlanmamış bir sürümü bir sitede denemek (npm'de yayın ürün sahibinin onayını bekler). Site onu `file:`
 * bağımlılığıyla bu dosyadan kurar; barındırıcıdaki derleme de aynı dosyadan kurar, çünkü dosya sitenin içindedir
 * (`perafly publish` klasörü yükler). Deneme bitince site npm sürümüne döner: yalnız bağımlılık satırı değişir.
 *
 * Paketlemeden önce paketin testleri koşar; düşerse paket çıkmaz. `--install` verilmezse komut sitenin `package.json`'ına
 * dokunmaz: eklenecek satırı yazar.
 *
 * `--install` sitede `npm install <iki dosya>` çalıştırır: bağımlılık satırlarını, `node_modules`'u ve kilit dosyasındaki
 * özeti (integrity) yeniler. Sürüm aynı kalıp dosya değiştiğinde bu şarttır: düz `npm install` kilitteki eski özeti
 * görür ve hiçbir şey yapmaz; barındırıcıdaki kurulum ise özet tutmadığı için düşer.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pkgDir = join(root, "packages/admin");
const npm = process.platform === "win32" ? "npm.cmd" : "npm";

const args = process.argv.slice(2);
const toIndex = args.indexOf("--to");
const site = toIndex === -1 ? null : args[toIndex + 1];
const install = args.includes("--install");
if (toIndex !== -1 && (!site || site.startsWith("--"))) {
    process.stderr.write("admin-pack: --to needs a site folder.\n");
    process.exit(2);
}
if (install && !site) {
    process.stderr.write("admin-pack: --install needs --to <site>.\n");
    process.exit(2);
}
if (site && !existsSync(join(site, "package.json"))) {
    process.stderr.write(`admin-pack: no package.json in ${site}.\n`);
    process.exit(1);
}

execFileSync(npm, ["test"], { cwd: pkgDir, stdio: "inherit" });

// `npm pack --json` paketlenen dosyanın adını ve içindekileri verir
const [packed] = JSON.parse(execFileSync(npm, ["pack", "--json"], { cwd: pkgDir, encoding: "utf8" }));
const tarball = join(pkgDir, packed.filename);
const sha256 = createHash("sha256").update(readFileSync(tarball)).digest("hex");
process.stdout.write(`admin-pack: ${packed.name}@${packed.version} → ${tarball}\n  ${packed.entryCount} files, ${packed.size} bytes, sha256 ${sha256}\n`);

if (site) {
    const vendor = join(site, "vendor");
    mkdirSync(vendor, { recursive: true });
    copyFileSync(tarball, join(vendor, packed.filename));
    process.stdout.write(`  copied to ${join(vendor, packed.filename)}\n  dependency: "${packed.name}": "file:vendor/${packed.filename}"\n`);

    // Site SDK'yı da (`@perafly/site`, paketin eş bağımlılığı) aynı yoldan kurar: o da henüz npm'de değil. Derlenip
    // paketlenir ve yanına konur
    const sdkDir = join(root, "packages/site");
    execFileSync(npm, ["run", "build"], { cwd: sdkDir, stdio: ["ignore", "ignore", "inherit"] });
    const [sdk] = JSON.parse(execFileSync(npm, ["pack", "--json"], { cwd: sdkDir, encoding: "utf8" }));
    copyFileSync(join(sdkDir, sdk.filename), join(vendor, sdk.filename));
    const sdkSha = createHash("sha256").update(readFileSync(join(sdkDir, sdk.filename))).digest("hex");
    process.stdout.write(`admin-pack: ${sdk.name}@${sdk.version} → ${join(vendor, sdk.filename)}\n  ${sdk.entryCount} files, ${sdk.size} bytes, sha256 ${sdkSha}\n  dependency: "${sdk.name}": "file:vendor/${sdk.filename}"\n`);

    if (install) {
        // Dosyalar adlarıyla verilir: npm onları yeniden çözer, kilit dosyasındaki özeti ve node_modules'u yeniler
        execFileSync(npm, ["install", "--no-audit", "--no-fund", `./vendor/${packed.filename}`, `./vendor/${sdk.filename}`], { cwd: site, stdio: "inherit" });
        // Panel daha önce kurulmuş mu: rotaları varsa yükseltmedir, yoksa ilk kurulum
        const installed = ["app/admin", "src/app/admin"].some((dir) => existsSync(join(site, dir)));
        const next = installed ? "npx @perafly/admin routes --prune && npx @perafly/admin doctor" : "npx @perafly/admin init";
        process.stdout.write(`admin-pack: installed in ${site}. Next: ${next}\n`);
    } else {
        process.stdout.write(`  to install: (in the site) npm install ./vendor/${packed.filename} ./vendor/${sdk.filename}\n`);
    }
}
