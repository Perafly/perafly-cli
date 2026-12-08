#!/usr/bin/env node
/**
 * Örnek sitenin `@perafly/site` kopyasını yeniler: paketi derler, çıktıyı `examples/content-site/vendor/perafly-site/`
 * altına düz kopyalar ve kaynağın özetini `SOURCE.json`'a yazar.
 *
 *   node scripts/sync-example-sdk.mjs          (npm run example:sync)
 *
 * Neden kopya: paket henüz npm'de değil. Örnek `file:` bağımlılığıyla repodaki pakete bağlansaydı yalnız bu repoda
 * çalışırdı: `perafly publish` örnek klasörünü yükler, derleme barındırıcıda yapılır ve klasörün dışı orada yoktur.
 * Kopya `dist` adını taşımaz (repo `.gitignore`'u `dist/` klasörlerini atar). Paket yayınlanınca kopya silinir ve örnek
 * `npm install @perafly/site` ile kurar.
 */
import { execFileSync } from "node:child_process";
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ENTRIES, SDK_DIR, SOURCE_FILE, VENDOR_DIR, sdkSourceHash } from "./lib/example-sdk.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sdk = join(root, SDK_DIR);
const dist = join(sdk, "dist");
const vendor = join(root, VENDOR_DIR);

execFileSync(process.platform === "win32" ? "npm.cmd" : "npm", ["run", "build"], { cwd: sdk, stdio: "inherit" });

const files = (await readdir(dist, { withFileTypes: true })).filter((entry) => entry.isFile()).map((entry) => entry.name).sort();
for (const entry of ENTRIES) {
    for (const name of [`${entry}.js`, `${entry}.d.ts`]) {
        if (!files.includes(name)) {
            process.stderr.write(`sync-example-sdk: ${SDK_DIR}/dist/${name} is missing after the build.\n`);
            process.exit(1);
        }
    }
}

await rm(vendor, { recursive: true, force: true });
await mkdir(vendor, { recursive: true });
for (const name of files) await cp(join(dist, name), join(vendor, name));

const { name, version } = JSON.parse(await readFile(join(sdk, "package.json"), "utf8"));
const source = { package: name, version, source: `${SDK_DIR}/src`, sha256: await sdkSourceHash(root), files };
await writeFile(join(vendor, SOURCE_FILE), `${JSON.stringify(source, null, 2)}\n`);

process.stdout.write(`sync-example-sdk: ${files.length} files → ${VENDOR_DIR} (${name}@${version})\n`);
