/*
 * Rota listesinin (../routes.json) kaynağa uyduğu: her rotanın modülü vardır ve listede adı geçen her şeyi dışa verir.
 * Rota dosyaları sitede tek satırlık yeniden dışa aktarmalardır (cli.mjs); eksik bir modül ya da ad sitenin derlemesini
 * bozar, ama paketin kendi denetimlerinde görünmezdi. Aynı dosya iki kez yazılmaz; liste dosya adına göre sıralıdır
 * (scripts/admin-routes.mjs'in ürettiği sıra).
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(readFileSync(join(ROOT, "routes.json"), "utf8"));

const moduleOf = (from) => [".tsx", ".ts"].map((ext) => join(ROOT, `${from}${ext}`)).find((path) => existsSync(path));

const exportsName = (text, name) =>
  name === "default"
    ? /^export default\b/m.test(text)
    : new RegExp(`^export (?:async )?(?:function|const|let) ${name}\\b`, "m").test(text) || new RegExp(`^export \\{[^}]*\\b${name}\\b[^}]*\\}`, "m").test(text);

test("her rotanın modülü var ve adları dışa veriyor", () => {
  const problems = [];
  for (const route of manifest.routes) {
    const path = moduleOf(route.from);
    if (!path) {
      problems.push(`${route.file}: ${route.from} yok`);
      continue;
    }
    const text = readFileSync(path, "utf8");
    for (const name of route.exports) if (!exportsName(text, name)) problems.push(`${route.file}: ${route.from} "${name}" dışa vermiyor`);
    // İstemci rotası ("use client") yalnız `client: true` ile yazılır
    if (/^["']use client["']/.test(text) !== Boolean(route.client)) problems.push(`${route.file}: "use client" ile client bayrağı uyuşmuyor`);
  }
  assert.deepEqual(problems, []);
});

test("rota dosyaları tekrar etmez ve sıralıdır", () => {
  const files = manifest.routes.map((route) => route.file);
  assert.equal(new Set(files).size, files.length);
  assert.deepEqual(files, [...files].sort());
});
