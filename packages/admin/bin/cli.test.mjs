/*
 * Kurulum komutunun testleri: geçici klasörlerde küçük Next.js projeleri kurulur ve `main` doğrudan çağrılır.
 *
 *   node --test bin/
 */
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { main } from "./cli.mjs";

const PACKAGE_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(readFileSync(join(PACKAGE_DIR, "routes.json"), "utf8"));
const BUILDER = manifest.routes.filter((route) => route.feature === "builder").length;
/** Sayfa düzenleyicisine bağlı rota dosyaları: kendi grupları ve panelin içindeki iki ekranı (önizleme, SEO) */
const BUILDER_FILES = new Set(manifest.routes.filter((route) => route.feature === "builder").map((route) => `app/${route.file}`));
/** Başlangıç bağdaştırıcıları: sekiz modül ve sözleşme denetimi (starter/) */
const STARTER = ["config.ts", "data.ts", "server.ts", "client.tsx", "chrome.tsx", "text.ts", "blocks.ts", "templates.ts", "contract.ts"];
const starterText = (file) => readFileSync(join(PACKAGE_DIR, "starter", file), "utf8");

const roots = [];
after(() => roots.forEach((root) => rmSync(root, { recursive: true, force: true })));

const put = (root, file, content) => {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), content);
};

/** Küçük bir Next.js projesi; `files` üzerine yazılacak ya da eklenecek dosyalardır (`null`: dosya hiç yazılmaz) */
const project = (files = {}) => {
  const root = mkdtempSync(join(tmpdir(), "perafly-admin-"));
  roots.push(root);
  const all = {
    "package.json": JSON.stringify({ name: "site", dependencies: { next: "16.3.1", react: "19.2.8" } }),
    "tsconfig.json": JSON.stringify({ compilerOptions: { strict: true, paths: { "@/*": ["./*"] } } }, null, 2),
    "app/layout.tsx": "export default function Layout({ children }) { return children; }\n",
    ...files,
  };
  for (const [file, content] of Object.entries(all)) if (content !== null) put(root, file, content);
  return root;
};

const read = (root, file) => readFileSync(join(root, file), "utf8");

test("init --no-starter: rota dosyalarını yazar, tsconfig yolunu ekler, kalan adımları söyler; ikinci çalıştırma bir şey yazmaz", () => {
  const root = project();
  const first = main(["init", "--no-starter"], root);
  assert.equal(first.code, 0);
  assert.match(first.output, new RegExp(`Wrote ${manifest.routes.length} route file\\(s\\) under app/`));
  assert.equal(read(root, "app/admin/(panel)/page.tsx"), 'export { default, metadata } from "@perafly/admin/next/panel/home";\n');
  assert.equal(read(root, "app/admin/(panel)/error.tsx"), '"use client";\n\nexport { default } from "@perafly/admin/next/panel/error";\n');
  assert.deepEqual(JSON.parse(read(root, "tsconfig.json")).compilerOptions.paths, { "@/*": ["./*"], "@site/*": ["./site/*"] });
  assert.match(first.output, /Remaining steps:/);
  assert.match(first.output, /No next\.config file/);
  assert.match(first.output, /Adapter module\(s\) missing in site\/: config, data, server, client, chrome, text, blocks, templates/);
  assert.match(first.output, /npm install @perafly\/site/);
  assert.match(first.output, /PERAFLY_PROJECT_ID/);
  assert.equal(existsSync(join(root, "site")), false);
  const second = main(["init", "--no-starter"], root);
  assert.equal(second.code, 0);
  assert.match(second.output, /Route files are up to date/);
});

test("init, boş sitede: başlangıç bağdaştırıcılarını yazar ve yalnız paneli kurar; ikinci çalıştırma bir şey yazmaz", () => {
  const root = project();
  const first = main(["init"], root);
  assert.equal(first.code, 0);
  assert.match(first.output, new RegExp(`Wrote ${manifest.routes.length - BUILDER} route file\\(s\\) under app/`));
  assert.match(first.output, /Wrote 9 starter file\(s\) under site\/, the @site\/\* adapters \(panel only\):\n  site\/config\.ts\n/);
  assert.doesNotMatch(first.output, /Adapter module\(s\) missing/);
  assert.match(first.output, /Notes:\n  - The page editor's routes are not installed \(panel only\)\. Keep the editor off with BUILDER = false in site\/config\.ts \(the starter writes it\) or SITE_BUILDER=off/);
  assert.equal(existsSync(join(root, "app/admin/(builder)")), false);
  assert.equal(existsSync(join(root, "app/admin/(canvas)")), false);
  // Dosyalar paketteki gibidir; yalnız config.ts'te ad yerine konur, düzenleyici kapalı kalır
  for (const file of STARTER.filter((name) => name !== "config.ts")) assert.equal(read(root, `site/${file}`), starterText(file), file);
  const config = read(root, "site/config.ts");
  assert.match(config, /\n    name: "site",\n/);
  assert.match(config, /\nexport const BUILDER = false;\n/);
  assert.doesNotMatch(config, /__PERAFLY_SITE_NAME__/);
  assert.equal(config, starterText("config.ts").replace('"__PERAFLY_SITE_NAME__"', '"site"'));

  // İkinci çalıştırma: bağdaştırıcılar var, hiçbir şey yazılmaz (değiştirilmiş dosyanın da üzerine yazılmaz); seçim korunur
  put(root, "site/config.ts", "// sitenin kendi yapılandırması\n");
  const second = JSON.parse(main(["init", "--json"], root).output);
  assert.deepEqual([second.written, second.starter, second.builder], [[], [], false]);
  assert.equal(read(root, "site/config.ts"), "// sitenin kendi yapılandırması\n");
  const checked = JSON.parse(main(["doctor", "--json"], root).output);
  assert.equal(checked.builder, false);
  assert.ok(Object.values(checked.adapters).every(Boolean));
  assert.deepEqual(checked.starter, []);
});

test("init --json: başlangıç dosyalarını listeler; --no-starter yazmaz, kurulum o zaman düzenleyiciyle tamdır", () => {
  const root = project();
  const result = JSON.parse(main(["init", "--json"], root).output);
  assert.deepEqual(result.starter, STARTER.map((file) => `site/${file}`));
  assert.equal(result.builder, false);
  assert.equal(result.written.length, manifest.routes.length - BUILDER);
  assert.deepEqual(result.adapters, { config: true, data: true, server: true, client: true, chrome: true, text: true, blocks: true, templates: true });
  assert.doesNotMatch(result.remaining.join("\n"), /Adapter module/);

  const bare = project();
  const skipped = JSON.parse(main(["init", "--no-starter", "--json"], bare).output);
  assert.deepEqual(skipped.starter, []);
  assert.equal(skipped.builder, true);
  assert.equal(skipped.written.length, manifest.routes.length);
  assert.equal(existsSync(join(bare, "site")), false);
  assert.match(skipped.remaining.join("\n"), /Adapter module\(s\) missing in site\/: config, data, server, client, chrome, text, blocks, templates\..*node_modules\/@perafly\/admin\/starter\//);
});

test("init --builder: başlangıç bağdaştırıcılarıyla düzenleyicinin rotaları da yazılır, config.ts düzenleyiciyi kapatmaz", () => {
  const root = project();
  const result = JSON.parse(main(["init", "--builder", "--json"], root).output);
  assert.equal(result.builder, true);
  assert.equal(result.written.length, manifest.routes.length);
  assert.equal(result.starter.length, STARTER.length);
  const config = read(root, "site/config.ts");
  assert.match(config, /\nexport const BUILDER = true;\n/);
  assert.doesNotMatch(config, /BUILDER = false/);
  assert.match(result.notes.join("\n"), /block catalog is empty \(site\/blocks\.ts\)/);
  // Sonraki komutlar kurulumu tam sayar
  const checked = JSON.parse(main(["doctor", "--json"], root).output);
  assert.equal(checked.builder, true);
  assert.deepEqual(checked.routes.missing, []);
  const again = main(["init", "--builder"], root).output;
  assert.match(again, /Route files are up to date/);
  assert.doesNotMatch(again, /starter file/);
});

test("init --no-builder: başlangıç bağdaştırıcıları yalnız panelle yazılır", () => {
  const root = project();
  const result = JSON.parse(main(["init", "--no-builder", "--json"], root).output);
  assert.equal(result.builder, false);
  assert.equal(result.starter.length, STARTER.length);
  assert.match(read(root, "site/config.ts"), /\nexport const BUILDER = false;\n/);
});

test("bağdaştırıcılardan bazıları varsa başlangıç dosyası yazılmaz, eksikler söylenir", () => {
  const mine = "export const ADMIN = { name: \"Benim\", url: \"\" };\n";
  const root = project({ "site/config.ts": mine, "site/blocks/index.ts": "export {};\n" });
  const result = JSON.parse(main(["init", "--json"], root).output);
  assert.deepEqual(result.starter, []);
  assert.equal(read(root, "site/config.ts"), mine);
  assert.deepEqual(["data.ts", "server.ts", "client.tsx", "chrome.tsx", "text.ts", "templates.ts", "contract.ts", "blocks.ts"].filter((file) => existsSync(join(root, "site", file))), []);
  assert.match(result.remaining.join("\n"), /Adapter module\(s\) missing in site\/: data, server, client, chrome, text, templates\./);
  // Başlangıç dosyası yazılmayan ilk kurulum eskisi gibi düzenleyiciyle tamdır
  assert.equal(result.builder, true);
});

test("init --dry-run: başlangıç dosyalarını ve yalnız paneli söyler, hiçbir şey yazmaz", () => {
  const root = project();
  const before = read(root, "tsconfig.json");
  const result = JSON.parse(main(["init", "--dry-run", "--json"], root).output);
  assert.equal(result.dryRun, true);
  assert.equal(result.builder, false);
  assert.deepEqual(result.starter, STARTER.map((file) => `site/${file}`));
  assert.equal(result.written.length, manifest.routes.length - BUILDER);
  assert.equal(existsSync(join(root, "site")), false);
  assert.equal(existsSync(join(root, "app/admin")), false);
  assert.equal(read(root, "tsconfig.json"), before);
  assert.match(main(["init", "--dry-run"], root).output, /Would write 9 starter file\(s\) under site\//);
  assert.equal(existsSync(join(root, "site")), false);
});

test("başlangıç config.ts'inin adı package.json'dan gelir: kapsamlı ad olduğu gibi, ad yoksa klasörün adı", () => {
  const scoped = project({ "package.json": JSON.stringify({ name: "@acme/web-site", dependencies: { next: "16.3.1" } }) });
  assert.equal(main(["init"], scoped).code, 0);
  assert.match(read(scoped, "site/config.ts"), /\n    name: "@acme\/web-site",\n/);

  const unnamed = project({ "package.json": JSON.stringify({ dependencies: { next: "16.3.1" } }) });
  assert.equal(main(["init"], unnamed).code, 0);
  assert.match(read(unnamed, "site/config.ts"), new RegExp(`\\n    name: ${JSON.stringify(basename(unnamed))},\\n`));

  // Paketteki dosyada her yer tutucu bir kez geçer; klasörde başka dosya yoktur
  assert.equal(starterText("config.ts").split('"__PERAFLY_SITE_NAME__"').length, 2);
  assert.equal(starterText("config.ts").split("export const BUILDER = false;").length, 2);
  assert.deepEqual(readdirSync(join(PACKAGE_DIR, "starter")).sort(), [...STARTER].sort());
});

test("başlangıç dosyaları bağdaştırıcı klasörüne yazılır: --site-dir, tsconfig'teki yol; proje dışını gösteren yola yazılmaz", () => {
  const root = project();
  const result = JSON.parse(main(["init", "--site-dir", "builder", "--json"], root).output);
  assert.deepEqual(result.starter, STARTER.map((file) => `builder/${file}`));
  assert.deepEqual(JSON.parse(read(root, "tsconfig.json")).compilerOptions.paths["@site/*"], ["./builder/*"]);
  assert.match(main(["init"], root).output, /Route files are up to date/);

  const placed = project({ "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "@site/*": ["./src/site/*"] } } }) });
  assert.equal(JSON.parse(main(["init", "--json"], placed).output).starter[0], "src/site/config.ts");

  const outside = project({ "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "@site/*": ["../elsewhere/*"] } } }) });
  const refused = JSON.parse(main(["init", "--json"], outside).output);
  assert.deepEqual(refused.starter, []);
  assert.equal(existsSync(join(outside, "..", "elsewhere")), false);
  assert.match(refused.remaining.join("\n"), /Adapter module\(s\) missing/);
});

test("routes ve doctor bağdaştırıcı yazmaz; var olan sözleşme dosyasının üzerine yazılmaz", () => {
  const root = project();
  assert.deepEqual(JSON.parse(main(["routes", "--json"], root).output).starter, []);
  assert.equal(main(["doctor"], root).code, 1);
  assert.equal(existsSync(join(root, "site")), false);

  const own = "// sitenin kendi sözleşme denetimi\n";
  const kept = project({ "site/contract.ts": own });
  const result = JSON.parse(main(["init", "--json"], kept).output);
  assert.deepEqual(result.starter, STARTER.filter((file) => file !== "contract.ts").map((file) => `site/${file}`));
  assert.equal(read(kept, "site/contract.ts"), own);
});

test("init --no-builder: düzenleyicinin rotaları yazılmaz", () => {
  const root = project();
  const result = JSON.parse(main(["init", "--no-builder", "--json"], root).output);
  assert.equal(result.written.length, manifest.routes.length - BUILDER);
  assert.ok(BUILDER > 0);
  assert.equal(existsSync(join(root, "app/admin/(builder)")), false);
  assert.equal(existsSync(join(root, "app/admin/(panel)/layout.tsx")), true);
});

test("yalnız panel kurulumu dosyalardan tanınır: routes düzenleyiciyi eklemez, doctor eksik saymaz; --builder ekler", () => {
  const root = project();
  const first = JSON.parse(main(["init", "--no-builder", "--json"], root).output);
  assert.equal(first.builder, false);
  assert.match(first.notes.join("\n"), /SITE_BUILDER=off/);
  // Seçenek verilmeden: seçim korunur
  const checked = JSON.parse(main(["doctor", "--json"], root).output);
  assert.equal(checked.builder, false);
  assert.deepEqual(checked.routes.missing, []);
  assert.equal(checked.routes.total, manifest.routes.length - BUILDER);
  assert.match(checked.notes.join("\n"), /routes --builder/);
  assert.deepEqual(JSON.parse(main(["routes", "--json"], root).output).written, []);
  assert.deepEqual(JSON.parse(main(["init", "--json"], root).output).written, []);
  assert.equal(existsSync(join(root, "app/admin/(builder)")), false);
  assert.match(main(["doctor"], root).output, /Notes:\n  - The page editor's routes are not installed/);
  // Düzenleyici sonradan eklenir; ondan sonra kurulum tamdır ve not yoktur
  const added = JSON.parse(main(["routes", "--builder", "--json"], root).output);
  assert.equal(added.written.length, BUILDER);
  assert.ok(added.written.every((file) => BUILDER_FILES.has(file)));
  // Rotalar kurulu ama başlangıç yapılandırması düzenleyiciyi hâlâ kapatıyor: kurulum "düzenleyicili" sayılır, çelişki
  // not olarak söylenir; satır kalkınca not da kalkar
  assert.match(added.notes.join("\n"), /site\/config\.ts turns the editor off \(BUILDER = false\)/);
  const held = JSON.parse(main(["doctor", "--json"], root).output);
  assert.equal(held.builder, true);
  assert.deepEqual(held.routes.stale, []);
  assert.match(held.notes.join("\n"), /turns the editor off/);
  put(root, "site/config.ts", read(root, "site/config.ts").replace("export const BUILDER = false;", ""));
  const full = JSON.parse(main(["doctor", "--json"], root).output);
  assert.equal(full.builder, true);
  assert.equal(full.routes.total, manifest.routes.length);
  assert.deepEqual(full.notes, []);
});

test("kendi bağdaştırıcılarını yazmış site düzenleyiciyi config.ts'te kapatıyorsa ilk kurulum yalnız paneldir", () => {
  const adapters = Object.fromEntries(["data.ts", "server.ts", "client.tsx", "chrome.tsx", "text.ts", "blocks.ts", "templates.ts"].map((file) => [`site/${file}`, "export {};\n"]));
  const root = project({ ...adapters, "site/config.ts": 'export const ADMIN = { name: "Site", url: "" };\nexport const BUILDER = false;\n' });
  const first = JSON.parse(main(["init", "--json"], root).output);
  assert.equal(first.builder, false);
  assert.deepEqual(first.starter, []);
  assert.equal(first.written.length, manifest.routes.length - BUILDER);
  assert.equal(existsSync(join(root, "app/admin/(builder)")), false);
  assert.match(first.notes.join("\n"), /panel only/);
  // Bayrak yorum satırındaysa ya da `true` ise beyan sayılmaz
  for (const config of ['// export const BUILDER = false;\nexport const ADMIN = { name: "Site", url: "" };\n', 'export const ADMIN = { name: "Site", url: "" };\nexport const BUILDER = true;\n']) {
    const other = project({ ...adapters, "site/config.ts": config });
    assert.equal(JSON.parse(main(["init", "--json"], other).output).builder, true);
  }
});

test("içeriği farklı rota dosyasının üzerine yazılmaz; --force yazar", () => {
  const mine = "export default function Mine() { return null; }\n";
  const root = project({ "app/admin/(panel)/page.tsx": mine });
  const result = JSON.parse(main(["init", "--json"], root).output);
  assert.equal(read(root, "app/admin/(panel)/page.tsx"), mine);
  assert.deepEqual(result.routes.differing, ["app/admin/(panel)/page.tsx"]);
  assert.equal(result.written.includes("app/admin/(panel)/page.tsx"), false);
  assert.match(result.remaining.join("\n"), /1 route file\(s\) differ/);
  const forced = JSON.parse(main(["routes", "--force", "--json"], root).output);
  assert.deepEqual(forced.written, ["app/admin/(panel)/page.tsx"]);
  assert.match(read(root, "app/admin/(panel)/page.tsx"), /@perafly\/admin\/next\/panel\/home/);
});

test("--dry-run hiçbir şey yazmaz; src/app kendiliğinden bulunur", () => {
  const root = project({ "app/layout.tsx": null, "src/app/layout.tsx": "export default function Layout({ children }) { return children; }\n" });
  const before = read(root, "tsconfig.json");
  const result = JSON.parse(main(["init", "--no-starter", "--dry-run", "--json"], root).output);
  assert.equal(result.appDir, "src/app");
  assert.equal(result.dryRun, true);
  assert.equal(result.written.length, manifest.routes.length);
  assert.equal(result.tsconfig, "added");
  assert.equal(existsSync(join(root, "src/app/admin")), false);
  assert.equal(read(root, "tsconfig.json"), before);
});

test("yorumlu tsconfig'e dokunulmaz; var olan @site yolu bağdaştırıcı klasörünü söyler", () => {
  const commented = '{\n  // derleyici\n  "compilerOptions": { "baseUrl": "https://example.test//x", "paths": { "@/*": ["./*"], } }\n}\n';
  const root = project({ "tsconfig.json": commented });
  const result = JSON.parse(main(["init", "--site-dir", "builder", "--json"], root).output);
  assert.equal(result.tsconfig, "manual");
  assert.equal(read(root, "tsconfig.json"), commented);
  assert.match(result.remaining.join("\n"), /"@site\/\*": \["\.\/builder\/\*"\]/);

  const placed = project({ "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "@site/*": ["./builder/*"] } } }) });
  const next = JSON.parse(main(["init", "--json"], placed).output);
  assert.equal(next.siteDir, "builder");
  assert.equal(next.tsconfig, "none");
});

test("doctor: eksik varken 1, her şey yerindeyken 0", () => {
  const root = project();
  const sick = main(["doctor"], root);
  assert.equal(sick.code, 1);
  assert.match(sick.output, /Problems:/);
  assert.match(sick.output, new RegExp(`${manifest.routes.length} route file\\(s\\) are missing`));
  assert.equal(existsSync(join(root, "app/admin")), false);

  const adapters = Object.fromEntries(["config.ts", "data.ts", "server.ts", "client.tsx", "chrome.tsx", "text.ts", "blocks/index.ts", "templates/index.ts"].map((file) => [`site/${file}`, "export {};\n"]));
  const healthy = project({
    ...adapters,
    "package.json": JSON.stringify({ name: "site", dependencies: { next: "16.3.1", "@perafly/site": "0.1.0", "@perafly/admin": "0.1.0" } }),
    "next.config.ts": 'import { withPeraflyAdmin } from "@perafly/admin/plugin.js";\nexport default withPeraflyAdmin({});\n',
  });
  assert.equal(main(["init"], healthy).code, 0);
  const well = main(["doctor"], healthy);
  assert.equal(well.code, 0);
  assert.match(well.output, /Everything is in place/);
});

test("hatalar: proje değil, Next.js değil, bilinmeyen seçenek, proje dışına çıkan klasör, sembolik bağ", () => {
  const empty = mkdtempSync(join(tmpdir(), "perafly-admin-"));
  roots.push(empty);
  assert.deepEqual([main(["init"], empty).code, /not_a_project/.test(main(["init"], empty).output)], [1, true]);
  const plain = project({ "package.json": JSON.stringify({ name: "x", dependencies: { express: "5" } }) });
  assert.match(main(["init"], plain).output, /not_next/);
  const root = project();
  assert.equal(main(["init", "--nope"], root).code, 2);
  assert.equal(main(["init", "--app-dir", "../elsewhere"], root).code, 2);
  assert.equal(main(["init", "--site-dir"], root).code, 2);
  assert.equal(main(["frobnicate"], root).code, 2);
  assert.equal(main([], root).code, 1);
  assert.equal(main(["--help"], root).code, 0);
  assert.equal(existsSync(join(root, "app/admin")), false);

  // Hedefi sembolik bağ olan dosyaya yazılmaz
  const linked = project({ "outside.tsx": "// dışarıda\n" });
  mkdirSync(join(linked, "app/admin/(panel)"), { recursive: true });
  symlinkSync(join(linked, "outside.tsx"), join(linked, "app/admin/(panel)/page.tsx"));
  const refused = main(["init", "--force"], linked);
  assert.equal(refused.code, 1);
  assert.match(refused.output, /symlink/);
  assert.equal(read(linked, "outside.tsx"), "// dışarıda\n");

  // Gösterdiği yer henüz olmayan sembolik bağ da: dosya dışarıda oluşmaz
  const dangling = project();
  mkdirSync(join(dangling, "app/admin/(panel)"), { recursive: true });
  symlinkSync(join(dangling, "nowhere.tsx"), join(dangling, "app/admin/(panel)/page.tsx"));
  const blocked = main(["init"], dangling);
  assert.equal(blocked.code, 1);
  assert.match(blocked.output, /symlink/);
  assert.equal(existsSync(join(dangling, "nowhere.tsx")), false);
});

test("paketin artık taşımadığı rota dosyası bildirilir; routes --prune yalnız kendi biçimindeki dosyayı siler", () => {
  const root = project();
  assert.equal(main(["init"], root).code, 0);
  const old = "app/admin/(panel)/gone/page.tsx";
  const mine = "app/admin/(panel)/custom/page.tsx";
  put(root, old, 'export { default } from "@perafly/admin/next/panel/gone";\n');
  put(root, mine, "export default function Custom() { return null; }\n");
  const sick = JSON.parse(main(["doctor", "--json"], root).output);
  assert.deepEqual(sick.routes.stale, [old]);
  assert.match(sick.remaining.join("\n"), /no longer part of the package/);
  // Budamadan `routes` bir şey silmez
  assert.deepEqual(JSON.parse(main(["routes", "--json"], root).output).removed, []);
  assert.equal(existsSync(join(root, old)), true);
  const dry = JSON.parse(main(["routes", "--prune", "--dry-run", "--json"], root).output);
  assert.deepEqual(dry.removed, [old]);
  assert.equal(existsSync(join(root, old)), true);
  const pruned = JSON.parse(main(["routes", "--prune", "--json"], root).output);
  assert.deepEqual(pruned.removed, [old]);
  assert.equal(existsSync(join(root, old)), false);
  assert.equal(existsSync(join(root, mine)), true);
  assert.deepEqual(pruned.routes.stale, []);
});

test("--no-builder ile kurulan sitede düzenleyicinin rotaları eskimiş sayılır", () => {
  const root = project();
  assert.equal(main(["init", "--no-starter"], root).code, 0);
  const result = JSON.parse(main(["doctor", "--no-builder", "--json"], root).output);
  assert.equal(result.routes.stale.length, BUILDER);
  assert.ok(result.routes.stale.every((file) => BUILDER_FILES.has(file)));
});

