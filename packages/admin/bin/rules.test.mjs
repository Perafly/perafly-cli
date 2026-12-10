/*
 * Paketin kaynak kuralları, dosyaların kendisinden denetlenir:
 *
 *   - paket sitenin kendi dosyalarını içe aktarmaz (`@/…`): siteyi yalnız `@site/*` modüllerinden tanır (contract.ts);
 *   - bağlantı yalnız paketin sarmalayıcısından gelir (editor/shell/Link.tsx: ön yükleme kapalı). `next/link`'i doğrudan
 *     kullanan tek bir bağlantı bile üretimde her görünüşünde sunucuya oturumu ve sayfanın verisini yeniden okutur;
 *   - arayüzün her kökü (`pfs` sınıfıyla açılan öge) dilini taşır (editor/lang.ts): sitenin dili başka olsa da büyük
 *     harfe çevirme Türkçe kurallarla yapılır.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SKIP = new Set(["node_modules", ".test-build", "docs"]);

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? (SKIP.has(entry.name) ? [] : walk(join(dir, entry.name))) : /\.(ts|tsx)$/.test(entry.name) ? [join(dir, entry.name)] : []
  );

const sources = walk(ROOT).map((path) => ({ file: relative(ROOT, path).split("\\").join("/"), text: readFileSync(path, "utf8") }));
const matching = (pattern) => sources.filter(({ text }) => pattern.test(text)).map(({ file }) => file);

test("paket sitenin kendi dosyalarını içe aktarmaz", () => {
  assert.ok(sources.length > 100, "kaynak dosyalar bulunamadı");
  assert.deepEqual(matching(/(?:from|import)\s+"@\//), []);
});

test("bağlantı yalnız paketin sarmalayıcısından gelir; ön yükleme hiçbir yerde açılmaz", () => {
  assert.deepEqual(matching(/from\s+"next\/link"/), ["editor/shell/Link.tsx"]);
  assert.deepEqual(matching(/\.prefetch\(/), []);
  assert.deepEqual(
    matching(/\bprefetch=\{?(?!\{?prefetch\})/).filter((file) => file !== "editor/shell/Link.tsx"),
    []
  );
});

test("arayüzün her kökü dilini taşır", () => {
  const roots = sources.flatMap(({ file, text }) =>
    text
      .split("\n")
      .map((line, index) => ({ file, line: index + 1, text: line }))
      .filter(({ text: line }) => /className=(?:\{cx\("pfs |"pfs )/.test(line))
  );
  assert.ok(roots.length >= 10, `beklenenden az kök bulundu: ${roots.length}`);
  assert.deepEqual(
    roots.filter(({ text: line }) => !line.includes("lang={UI_LANG}")).map(({ file, line }) => `${file}:${line}`),
    []
  );
});
