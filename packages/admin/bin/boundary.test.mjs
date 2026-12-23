/*
 * Sunucu ile istemcinin sınırı, dosyaların kendisinden denetlenir.
 *
 * "use client" bir modülün bileşeni sunucuda çizilebilir, düz işlevi çağrılamaz: React "Attempted to call x() from the
 * server" hatasını ancak sayfa açılınca verir ve sayfa 500 döner. tsc bunu görmez (tür olarak sıradan bir işlevdir),
 * birim testleri de görmez (modülü doğrudan yükler). Bu yüzden kural burada: sunucuda çalışan hiçbir modül, istemci
 * modülünden içe aktardığı küçük harfli bir adı (işlev ya da sabit) çağırmaz.
 *
 * Sunucu modülleri: `next/` (sayfalar, yerleşimler) ve `actions/` altındakiler ile bunların, bir "use client" modülüne
 * varana dek içe aktardıkları. Yalnız istemci modüllerinin içe aktardığı yönergesiz dosya istemcide çalışır, sayılmaz.
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ENTRIES = ["next", "actions"];
const SKIP = new Set(["node_modules", ".test-build", "docs"]);
const EXT = [".ts", ".tsx"];

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? SKIP.has(entry.name)
        ? []
        : walk(join(dir, entry.name))
      : /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) && !entry.name.endsWith(".d.ts")
        ? [join(dir, entry.name)]
        : []
  );

const modules = new Map();
/** Dosyanın yönergesi ve değer içe aktarmaları (`import type` ve `{ type X }` sayılmaz) */
const read = (file) => {
  if (modules.has(file)) return modules.get(file);
  const text = readFileSync(file, "utf8");
  const head = text.replace(/^(\s|\/\*[\s\S]*?\*\/|\/\/[^\n]*\n)*/, "");
  const imports = [];
  for (const match of text.matchAll(/import\s+(type\s+)?([^;'"]*?)\s+from\s+["']([^"']+)["']/g)) {
    if (match[1]) continue;
    const names = [];
    const clause = match[2].trim();
    const byDefault = /^([A-Za-z_$][\w$]*)\s*(,|$)/.exec(clause);
    if (byDefault) names.push(byDefault[1]);
    const namespace = /\*\s+as\s+([\w$]+)/.exec(clause);
    if (namespace) names.push(namespace[1]);
    for (const part of (/\{([\s\S]*?)\}/.exec(clause)?.[1] ?? "").split(",")) {
      const name = part.trim();
      if (name && !name.startsWith("type ")) names.push(name.split(/\s+as\s+/).pop().trim());
    }
    imports.push({ from: match[3], names });
  }
  const info = { text, client: /^["']use client["']/.test(head), imports };
  modules.set(file, info);
  return info;
};

const target = (from, spec) => {
  if (!spec.startsWith(".")) return null;
  const base = resolve(dirname(from), spec);
  return [base, ...EXT.map((ext) => base + ext), ...EXT.map((ext) => join(base, `index${ext}`))].find((path) => existsSync(path) && statSync(path).isFile()) ?? null;
};

/** Girişlerden başlayıp "use client" modülünde duran grafik: sunucuda çalışan modüller */
const serverModules = () => {
  const seen = new Set();
  const queue = ENTRIES.flatMap((entry) => walk(join(ROOT, entry)));
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    const info = read(file);
    if (info.client) continue;
    seen.add(file);
    for (const { from } of info.imports) {
      const next = target(file, from);
      if (next) queue.push(next);
    }
  }
  return seen;
};

/** `file`'ın istemci modüllerinden alıp kendisi çağırdığı küçük harfli adlar */
const callsAcross = (file) => {
  const info = read(file);
  const body = info.text.replace(/import[\s\S]*?from\s+["'][^"']+["'];?/g, "");
  return info.imports.flatMap(({ from, names }) => {
    const source = target(file, from);
    if (!source || !read(source).client) return [];
    return names
      .filter((name) => /^[a-z_$]/.test(name) && new RegExp(`(^|[^.\\w$])${name.replace(/\$/g, "\\$")}\\s*\\(`).test(body))
      .map((name) => `${relative(ROOT, file).split("\\").join("/")}: ${name}() ← ${relative(ROOT, source).split("\\").join("/")}`);
  });
};

test("sunucu modülü, istemci modülünün işlevini çağırmaz", () => {
  const server = serverModules();
  assert.ok(server.size > 100, `sunucu modülleri bulunamadı: ${server.size}`);
  assert.ok([...modules.values()].some((info) => info.client), "istemci modülü bulunamadı");
  assert.deepEqual([...server].flatMap(callsAcross).sort(), []);
});

test("kural, sınırı aşan çağrıyı yakalar", () => {
  // Kuralın kendisinin denetimi: bilinen bir istemci modülünün `cx` işlevini çağıran uydurma bir sunucu modülü
  const fake = join(ROOT, "panel", "components", "__boundary_probe__.tsx");
  modules.set(fake, {
    text: 'import { LinkButton, cx } from "../../editor/shell/ui";\nexport const A = () => <LinkButton href="/" className={cx("a")} />;\n',
    client: false,
    imports: [{ from: "../../editor/shell/ui", names: ["LinkButton", "cx"] }],
  });
  try {
    assert.deepEqual(callsAcross(fake), ["panel/components/__boundary_probe__.tsx: cx() ← editor/shell/ui.tsx"]);
  } finally {
    modules.delete(fake);
  }
});
