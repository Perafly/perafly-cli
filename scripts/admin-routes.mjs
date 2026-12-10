#!/usr/bin/env node
/*
 * Paketin rota haritasını (routes.json) başvuru sitenin `app/admin` ağacından üretir.
 *
 *   node scripts/admin-routes.mjs <sitenin app klasörü> [yazılacak routes.json]     (npm run admin:routes -- <app>)
 *
 * İkinci argüman verilmezse `packages/admin/routes.json` yazılır. Harita paketin açık yüzüdür: `perafly-admin init`
 * rota dosyalarını ondan üretir (packages/admin/bin/cli.mjs). Başvuru site, paketin bütün rotalarını taşıyan sitedir.
 *
 * Ağaçtaki her dosya tek satırlık bir yeniden dışa aktarım olmalıdır: `export { a, b } from "@perafly/admin/<gövde>";`
 * (isteğe bağlı `"use client";` ile). Başka içerik taşıyan dosya hatadır: rota gövdesi pakette durur, sitede değil.
 * Sayfa düzenleyicisinin rotaları (`(builder)`, `(canvas)` grupları) `feature: "builder"` ile işaretlenir: yalnız panel
 * kurulumunda yazılmazlar. Düzenleyiciye bağlı olup panelin içinde duran iki ekran (sitenin önizlemesi, SEO raporu)
 * işaretlenmez: düzenleyici kapalıyken panelin "bulunamadı" sayfasını verirler. Böylece "düzenleyici kurulu mu" sorusunun
 * yanıtı yalnız düzenleyicinin kendi dosyalarına bakar.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const [appDir, outFile = join(root, "packages/admin/routes.json")] = process.argv.slice(2);
if (!appDir) {
  process.stderr.write("usage: admin-routes.mjs <app dir> [routes.json]\n");
  process.exit(2);
}

const walk = (dir) => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? walk(join(dir, name)) : [join(dir, name)]));

const LINE = /^(?:"use client";\n\n)?export \{ ([A-Za-z0-9_, ]+) \} from "@perafly\/admin\/([A-Za-z0-9_\-/[\]().]+)";\n$/;

const routes = [];
const problems = [];
for (const path of walk(join(appDir, "admin")).sort()) {
  const file = relative(appDir, path).split("\\").join("/");
  const text = readFileSync(path, "utf8");
  const match = text.match(LINE);
  if (!match) {
    problems.push(file);
    continue;
  }
  const route = { file, from: match[2], exports: match[1].split(",").map((name) => name.trim()) };
  if (text.startsWith('"use client";')) route.client = true;
  if (/^admin\/\((builder|canvas)\)\//.test(file)) route.feature = "builder";
  routes.push(route);
}
if (problems.length) {
  process.stderr.write(`admin-routes: not a one-line re-export:\n${problems.map((file) => `  ${file}`).join("\n")}\n`);
  process.exit(1);
}
writeFileSync(outFile, `${JSON.stringify({ version: 1, routes }, null, 2)}\n`);
process.stdout.write(`admin-routes: ${routes.length} routes → ${outFile}\n`);
