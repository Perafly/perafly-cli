#!/usr/bin/env node
/*
 * `perafly-admin`: yönetim paketini bir Next.js sitesine kurar ve kurulumu denetler.
 *
 *   npx @perafly/admin init      rota dosyalarını yazar, bağdaştırıcısı olmayan siteye başlangıç bağdaştırıcılarını
 *                                koyar, tsconfig'e `@site/*` yolunu ekler, kalan adımları söyler
 *   npx @perafly/admin routes    paket yükseltildikten sonra eksik rota dosyalarını ekler
 *   npx @perafly/admin doctor    kurulumu denetler, eksikleri söyler (eksik varsa çıkış kodu 1)
 *
 * Rota dosyaları tek satırdır: paketteki gövdeyi yeniden dışa aktarırlar (routes.json). Komut var olan bir dosyanın
 * üzerine yazmaz: içeriği farklıysa bildirir, `--force` ile yazar. Paketin artık taşımadığı rota dosyalarını (yeni
 * sürümde başka bir klasöre taşınan rota: eskisi kalırsa aynı adres iki kez tanımlanır ve derleme düşer) bildirir,
 * `--prune` ile siler; yalnız kendi yazdığı biçimdeki dosyayı siler. Sitenin kodunu yeniden yazmaz: next.config'e
 * eklenecek satırı söyler, eklemez; `tsconfig.json`'a yalnız yorum taşımıyorsa dokunur. `.env` dosyalarını okumaz.
 *
 * Başlangıç bağdaştırıcıları (starter/): bağdaştırıcı klasöründe sekiz modülden hiçbiri yoksa `init` paketin
 * `starter/` dosyalarını oraya yazar: yalnız panel olan bir site (`BUILDER = false`), adı sitenin package.json'ından.
 * Modüllerden bazıları varsa hiçbirini yazmaz, eksikleri söyler; `--no-starter` bu adımı atlar. `routes` ve `doctor`
 * bağdaştırıcı yazmaz.
 *
 * Sayfa düzenleyicisi isteğe bağlıdır. `--no-builder` ile kurulan sitede düzenleyicinin rotaları yoktur; sonraki
 * komutlar bunu dosyalardan tanır (panelin rotaları var, düzenleyicininkiler yok) ve seçimi korur: `routes` onları
 * eklemez, `doctor` eksik saymaz. `--builder` düzenleyiciyi sonradan ekler. Başlangıç bağdaştırıcılarının yazıldığı ve
 * ikisinden hiçbirinin verilmediği ilk kurulum yalnız paneldir; `--builder` ile yazılan `config.ts` düzenleyiciyi
 * kapatmaz (`BUILDER = true`).
 *
 * Bağımlılığı yoktur (yalnız Node.js). Çıktı İngilizcedir (Perafly CLI'ıyla aynı kural); `--json` makine içindir.
 */
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PACKAGE = "@perafly/admin";
const PACKAGE_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Sitenin pakete verdiği sekiz modül (contract.ts) */
const ADAPTERS = ["config", "data", "server", "client", "chrome", "text", "blocks", "templates"];
const NEXT_CONFIGS = ["next.config.ts", "next.config.mts", "next.config.mjs", "next.config.js", "next.config.cjs"];

/** `init`'in boş bağdaştırıcı klasörüne yazdığı başlangıç dosyaları (starter/): sekiz modül ve sözleşme denetimi */
const STARTER_FILES = ["config.ts", "data.ts", "server.ts", "client.tsx", "chrome.tsx", "text.ts", "blocks.ts", "templates.ts", "contract.ts"];
/** starter/config.ts'te sitenin adının yeri, tırnaklarıyla: package.json'daki adla değişir */
const STARTER_NAME = '"__PERAFLY_SITE_NAME__"';
/** starter/config.ts'te düzenleyiciyi kapatan satır: düzenleyicinin rotaları da kuruluyorsa `true` yazılır */
const STARTER_BUILDER = "export const BUILDER = false;";

const HELP = `Usage: perafly-admin <command> [options]

Commands:
  init      Set up the admin in this Next.js site: route files, starter adapters (when the site has none),
            the @site/* tsconfig path, remaining steps
  routes    Add route files that are missing (run after upgrading ${PACKAGE})
  doctor    Check the installation and list what is missing (exit code 1 when something is)

Options:
  --app-dir <dir>    App Router folder (default: "app", or "src/app" when only that exists)
  --site-dir <dir>   Folder of the site's @site/* modules (default: the tsconfig path, otherwise "site")
  --no-builder       Leave out the page editor's routes (panel only); keep the editor off with BUILDER = false
                     in the adapter folder's config.ts (the starter writes it) or SITE_BUILDER=off
  --builder          Add the page editor's routes (to a panel-only installation, or together with the starter)
  --no-starter       init: do not write the starter adapters into an adapter folder that has none
  --force            Overwrite route files whose content differs
  --prune            Delete route files the package no longer has (routes command)
  --dry-run          Show what would change, write nothing
  --json             Print the result as JSON
  -h, --help         Show this help
`;

class Failure extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const parseArgs = (argv) => {
  // `builder`: null ise sitenin kurulu hâlinden anlaşılır (aşağıda `inspect`)
  const options = { command: null, appDir: null, siteDir: null, builder: null, starter: true, force: false, prune: false, dryRun: false, json: false, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const value = () => {
      const next = argv[index + 1];
      if (next === undefined || next.startsWith("-")) throw new Failure("usage", `${arg} needs a value.`);
      index += 1;
      return next;
    };
    if (arg === "--app-dir") options.appDir = value();
    else if (arg === "--site-dir") options.siteDir = value();
    else if (arg === "--no-builder") options.builder = false;
    else if (arg === "--builder") options.builder = true;
    else if (arg === "--no-starter") options.starter = false;
    else if (arg === "--force") options.force = true;
    else if (arg === "--prune") options.prune = true;
    else if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--json") options.json = true;
    else if (arg === "-h" || arg === "--help") options.help = true;
    else if (arg.startsWith("-")) throw new Failure("usage", `Unknown option: ${arg}`);
    else if (options.command === null) options.command = arg;
    else throw new Failure("usage", `Unexpected argument: ${arg}`);
  }
  return options;
};

/** Proje içinde kalan göreli klasör adı: mutlak yol, `..` ve boş parça kabul edilmez */
const safeDir = (value, name) => {
  const parts = value.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "").split("/");
  if (!parts.length || parts.some((part) => part === "" || part === "." || part === "..") || /^[A-Za-z]:/.test(value) || value.startsWith("/")) {
    throw new Failure("usage", `${name} must be a folder inside the project: ${value}`);
  }
  return parts.join("/");
};

/**
 * Yorumlu JSON (tsconfig.json). Yorumlar ve sondaki virgüller atılıp ayrıştırılır; `comments` dosyada yorum ya da
 * sondaki virgül olup olmadığını söyler: varsa dosya yeniden yazılmaz (yorumlar kaybolurdu).
 */
const readJsonc = (text) => {
  let out = "";
  let comments = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"') {
      const start = index;
      index += 1;
      while (index < text.length && text[index] !== '"') index += text[index] === "\\" ? 2 : 1;
      out += text.slice(start, index + 1);
    } else if (char === "/" && text[index + 1] === "/") {
      comments = true;
      while (index < text.length && text[index] !== "\n") index += 1;
      out += "\n";
    } else if (char === "/" && text[index + 1] === "*") {
      comments = true;
      const end = text.indexOf("*/", index + 2);
      index = end === -1 ? text.length : end + 1;
    } else out += char;
  }
  const trimmed = out.replace(/,(\s*[}\]])/g, (_, close) => {
    comments = true;
    return close;
  });
  return { value: JSON.parse(trimmed), comments };
};

const readText = (path) => (existsSync(path) ? readFileSync(path, "utf8") : null);

const loadManifest = () => {
  const manifest = JSON.parse(readFileSync(join(PACKAGE_DIR, "routes.json"), "utf8"));
  if (manifest.version !== 1 || !Array.isArray(manifest.routes)) throw new Failure("package", "routes.json has an unknown format.");
  return manifest;
};

/** Rota dosyasının içeriği: paketteki gövdenin yeniden dışa aktarımı */
const routeSource = (route) => `${route.client ? '"use client";\n\n' : ""}export { ${route.exports.join(", ")} } from "${PACKAGE}/${route.from}";\n`;

const findAppDir = (root, override) => {
  if (override) return safeDir(override, "--app-dir");
  if (existsSync(join(root, "app"))) return "app";
  if (existsSync(join(root, "src", "app"))) return "src/app";
  return null;
};

const readProject = (root) => {
  const text = readText(join(root, "package.json"));
  if (text === null) throw new Failure("not_a_project", "No package.json here. Run the command in the site's folder.");
  const manifest = JSON.parse(text);
  const deps = { ...manifest.dependencies, ...manifest.devDependencies };
  if (!deps.next) throw new Failure("not_next", "This project does not depend on next. The admin needs a Next.js (App Router) site.");
  // Panelde görünen ad (başlangıç bağdaştırıcısının `ADMIN.name`'i): package.json'daki ad, yoksa klasörün adı
  const name = typeof manifest.name === "string" && manifest.name.trim() ? manifest.name.trim() : basename(resolve(root));
  return { deps, name };
};

const readTsconfig = (root) => {
  const path = join(root, "tsconfig.json");
  const text = readText(path);
  if (text === null) return { path, exists: false, value: null, comments: false, siteDir: null };
  const { value, comments } = readJsonc(text);
  const target = value?.compilerOptions?.paths?.["@site/*"]?.[0];
  const siteDir = typeof target === "string" ? target.replace(/^\.\//, "").replace(/\/\*$/, "") : null;
  return { path, exists: true, value, comments, siteDir };
};

/**
 * Site sayfa düzenleyicisini kendi yapılandırmasında kapatmış mı: bağdaştırıcı klasöründeki `config.ts`'te
 * `export const BUILDER = false` (başlangıç bağdaştırıcısı böyle yazar). Dosya çalıştırılmaz, yalnız bu satır aranır.
 */
const declaresNoBuilder = (root, siteDir) =>
  ["config.ts", "config.tsx"].some((file) => /^export const BUILDER(?:\s*:\s*boolean)?\s*=\s*false\b/m.test(readText(join(root, siteDir, file)) ?? ""));

/** Rota dosyalarının durumu: `missing` yok, `same` aynı, `differs` var ama içeriği başka */
const planRoutes = (root, appDir, manifest, builder) =>
  manifest.routes
    .filter((route) => builder || route.feature !== "builder")
    .map((route) => {
      const file = `${appDir}/${route.file}`;
      const source = routeSource(route);
      const current = readText(join(root, file));
      return { file, source, state: current === null ? "missing" : current === source ? "same" : "differs" };
    });

/** Bu komutun yazdığı biçimde bir rota dosyası: paketteki bir gövdenin tek satırlık yeniden dışa aktarımı */
const GENERATED = /^(?:"use client";\n\n)?export \{ [A-Za-z0-9_, ]+ \} from "@perafly\/admin\/[^"\n]+";\n$/;

const walk = (dir) =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(join(dir, entry.name)) : entry.isFile() ? [join(dir, entry.name)] : []))
    : [];

/**
 * Paketin artık taşımadığı rota dosyaları: `<app>/admin` altında, bu komutun yazdığı biçimde olup haritada (seçili
 * özelliklerle) yeri olmayanlar. Sitenin kendi yazdığı dosyalar (başka içerik) buraya girmez.
 */
const staleRoutes = (root, appDir, planned) => {
  const known = new Set(planned.map((route) => route.file));
  const base = join(root, appDir);
  return walk(join(base, "admin"))
    .map((path) => `${appDir}/${path.slice(base.length + 1).split("\\").join("/")}`)
    .filter((file) => !known.has(file) && GENERATED.test(readFileSync(join(root, file), "utf8")))
    .sort();
};

/** Yolda bir şey var mı, kendisi: gösterdiği yer olmayan sembolik bağ da sayılır (`existsSync` onu yok sayar) */
const entryAt = (path) => {
  try {
    return lstatSync(path);
  } catch {
    return null;
  }
};

const writeFile = (root, file, content) => {
  const path = join(root, file);
  // Sembolik bağın gösterdiği yere yazılmaz: dosya projenin dışında olabilir (gösterdiği yer henüz yoksa da)
  if (entryAt(path)?.isSymbolicLink()) throw new Failure("symlink", `Refusing to write through a symbolic link: ${file}`);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
};

const hasModule = (root, siteDir, name) => ["ts", "tsx"].some((ext) => existsSync(join(root, siteDir, `${name}.${ext}`)) || existsSync(join(root, siteDir, name, `index.${ext}`)));

const inspectNextConfig = (root) => {
  const file = NEXT_CONFIGS.find((name) => existsSync(join(root, name))) ?? null;
  return { file, plugin: file !== null && /\bwithPeraflyAdmin\b/.test(readFileSync(join(root, file), "utf8")) };
};

const PLUGIN_STEP = `Wrap the Next.js config with the plugin:
      import { withPeraflyAdmin } from "${PACKAGE}/plugin.js";
      export default withPeraflyAdmin(nextConfig);`;

/** Klasör projenin içinde mi (tsconfig'teki yol dışarıyı da gösterebilir): başlangıç dosyaları yalnız içeriye yazılır */
const insideProject = (dir) => {
  try {
    safeDir(dir, "folder");
    return true;
  } catch {
    return false;
  }
};

/** Kurulumun bütün denetimleri; `init` ve `doctor` aynı listeyi kullanır */
const inspect = (root, options) => {
  const { deps, name } = readProject(root);
  const manifest = loadManifest();
  const appDir = findAppDir(root, options.appDir);
  if (appDir === null) throw new Failure("no_app_dir", 'No "app" or "src/app" folder. The admin needs the App Router; pass --app-dir if it lives elsewhere.');
  const tsconfig = readTsconfig(root);
  const siteDir = options.siteDir ? safeDir(options.siteDir, "--site-dir") : (tsconfig.siteDir ?? "site");
  const adapters = ADAPTERS.map((adapter) => ({ name: adapter, present: hasModule(root, siteDir, adapter) }));
  // `init` sekiz modülden hiçbiri yokken başlangıç bağdaştırıcılarını yazar; biri bile varsa site kendininkini yazıyordur
  const starter = options.command === "init" && options.starter && insideProject(siteDir) && adapters.every((adapter) => !adapter.present);
  // Seçenek verilmediyse sitenin seçimi korunur: panelin rotaları kurulu, düzenleyicininkilerden hiçbiri yoksa site
  // "yalnız panel" kurulmuştur. Hiçbir şey kurulu değilse (ilk kurulum) düzenleyici de kurulur; yalnız başlangıç
  // bağdaştırıcıları yazılıyorsa kurulmaz: onların bloğu yoktur ve `config.ts`'leri düzenleyiciyi kapatır
  const installed = (feature) => manifest.routes.some((route) => (route.feature === "builder") === feature && existsSync(join(root, appDir, route.file)));
  // Site düzenleyiciyi kendi yapılandırmasında kapatmışsa (`BUILDER = false`) ilk kurulumda rotaları da kurulmaz.
  // Kurulu rotalar bu beyandan önce gelir: düzenleyicinin dosyaları varsa kurulum "düzenleyicili"dir ve çelişki
  // not olarak söylenir (aşağıda), dosyalar eskimiş sayılıp budanmaz
  const declaredOff = insideProject(siteDir) && declaresNoBuilder(root, siteDir);
  const builder = options.builder ?? (installed(true) || (!installed(false) && !starter && !declaredOff));
  const routes = planRoutes(root, appDir, manifest, builder);
  return {
    name,
    appDir,
    siteDir,
    tsconfig,
    builder,
    declaredOff,
    starter,
    routes,
    stale: staleRoutes(root, appDir, routes),
    nextConfig: inspectNextConfig(root),
    adapters,
    sdk: Boolean(deps["@perafly/site"]),
  };
};

/**
 * Başlangıç bağdaştırıcılarından yazılacak olanlar ve içerikleri. Yalnız `config.ts` değişir: sitenin adı ve, düzenleyici
 * de kuruluyorsa, onu kapatan satır. Var olan dosya listeye girmez (üzerine yazılmaz). Hepsi yazmadan önce hazırlanır:
 * paketteki bir dosya beklenen biçimde değilse hiçbiri yazılmaz.
 */
const planStarter = (root, state) =>
  STARTER_FILES.filter((file) => entryAt(join(root, state.siteDir, file)) === null).map((file) => {
    const text = readFileSync(join(PACKAGE_DIR, "starter", file), "utf8");
    if (file !== "config.ts") return { file: `${state.siteDir}/${file}`, source: text };
    if (text.split(STARTER_NAME).length !== 2 || text.split(STARTER_BUILDER).length !== 2) throw new Failure("package", "starter/config.ts has an unknown format.");
    const source = text.replace(STARTER_NAME, () => JSON.stringify(state.name)).replace(STARTER_BUILDER, () => (state.builder ? "export const BUILDER = true;" : STARTER_BUILDER));
    return { file: `${state.siteDir}/${file}`, source };
  });

/** Kalan işler, insan için: her biri ne eksik ve nasıl tamamlanır */
const remaining = (state) => {
  const steps = [];
  const missingRoutes = state.routes.filter((route) => route.state === "missing");
  const changedRoutes = state.routes.filter((route) => route.state === "differs");
  if (missingRoutes.length) steps.push(`${missingRoutes.length} route file(s) are missing. Run: npx ${PACKAGE} routes`);
  if (changedRoutes.length) steps.push(`${changedRoutes.length} route file(s) differ from the package's (${changedRoutes.map((route) => route.file).join(", ")}). Review them, or run: npx ${PACKAGE} routes --force`);
  if (state.stale.length) steps.push(`${state.stale.length} route file(s) are no longer part of the package and may clash with its routes (${state.stale.join(", ")}). Remove them: npx ${PACKAGE} routes --prune`);
  if (!state.tsconfig.exists) steps.push('No tsconfig.json. The admin is TypeScript: add one with "paths": { "@site/*": ["./' + state.siteDir + '/*"] }.');
  else if (state.tsconfig.siteDir === null) steps.push(`Add the adapter path to tsconfig.json: "paths": { "@site/*": ["./${state.siteDir}/*"] }`);
  if (state.nextConfig.file === null) steps.push(`No next.config file. Create next.config.ts and wrap it. ${PLUGIN_STEP}`);
  else if (!state.nextConfig.plugin) steps.push(`${state.nextConfig.file}: ${PLUGIN_STEP}`);
  const missingAdapters = state.adapters.filter((adapter) => !adapter.present).map((adapter) => adapter.name);
  if (missingAdapters.length) steps.push(`Adapter module(s) missing in ${state.siteDir}/: ${missingAdapters.join(", ")}. What each one exports: node_modules/${PACKAGE}/docs/adapters.md; starting points: node_modules/${PACKAGE}/starter/`);
  if (!state.sdk) steps.push("Install the Perafly SDK: npm install @perafly/site");
  return steps;
};

const ENV_NOTE = "Environment: PERAFLY_PROJECT_ID (required), PERAFLY_API_URL (optional), SITE_BUILDER=off turns the page editor off.";

/** Düzenleyicisiz kurulumun notu: rotaları yokken düzenleyici açık kalırsa panelin bağlantıları olmayan sayfalara gider */
const panelOnlyNote = (siteDir) =>
  `The page editor's routes are not installed (panel only). Keep the editor off with BUILDER = false in ${siteDir}/config.ts (the starter writes it) or SITE_BUILDER=off in the site's environment. To add the editor later: npx ${PACKAGE} routes --builder (node_modules/${PACKAGE}/docs/install.md, step 4)`;

/** Düzenleyicinin rotaları kuruluyken sitenin yapılandırması onu kapatıyorsa */
const BUILDER_OFF_NOTE = (siteDir) => `The page editor's routes are installed but ${siteDir}/config.ts turns the editor off (BUILDER = false). Remove that line to open the editor.`;

/** Düzenleyiciyle birlikte yazılan başlangıç bağdaştırıcılarının notu: düzenleyici açılır ama koyacak bloğu yoktur */
const starterBuilderNote = (siteDir) =>
  `The starter's block catalog is empty (${siteDir}/blocks.ts) and ${siteDir}/server.ts reads no pages or settings: the page editor opens but has nothing to place until the site has blocks. node_modules/${PACKAGE}/docs/blocks.md`;

const run = (argv, root, print) => {
  const options = parseArgs(argv);
  if (options.help || options.command === null) {
    print(HELP);
    return { code: options.help ? 0 : 1 };
  }
  if (!["init", "routes", "doctor"].includes(options.command)) throw new Failure("usage", `Unknown command: ${options.command}\n\n${HELP}`);

  const state = inspect(root, options);
  const written = [];
  const starter = [];
  const removed = [];
  let tsconfigChange = "none";

  if (options.command === "init" || options.command === "routes") {
    for (const route of state.routes) {
      if (route.state === "same" || (route.state === "differs" && !options.force)) continue;
      if (!options.dryRun) writeFile(root, route.file, route.source);
      written.push(route.file);
      route.state = "same";
    }
  }
  if (state.starter) {
    for (const { file, source } of planStarter(root, state)) {
      if (!options.dryRun) writeFile(root, file, source);
      starter.push(file);
    }
    for (const adapter of state.adapters) adapter.present = true;
  }
  if (options.command === "routes" && options.prune) {
    for (const file of state.stale) {
      if (!options.dryRun) rmSync(join(root, file));
      removed.push(file);
    }
    state.stale = [];
  }
  if (options.command === "init" && state.tsconfig.exists && state.tsconfig.siteDir === null) {
    if (state.tsconfig.comments) tsconfigChange = "manual";
    else {
      const next = structuredClone(state.tsconfig.value);
      next.compilerOptions = { ...next.compilerOptions, paths: { ...next.compilerOptions?.paths, "@site/*": [`./${state.siteDir}/*`] } };
      if (!options.dryRun) writeFile(root, "tsconfig.json", `${JSON.stringify(next, null, 2)}\n`);
      tsconfigChange = "added";
      state.tsconfig.siteDir = state.siteDir;
    }
  }

  const steps = remaining(state);
  const notes = state.builder ? (starter.length ? [starterBuilderNote(state.siteDir)] : []) : [panelOnlyNote(state.siteDir)];
  // Rotalar kurulu (ya da `--builder` ile kuruluyor) ama sitenin yapılandırması düzenleyiciyi kapatıyor: açılmaz
  if (state.builder && state.declaredOff) notes.push(BUILDER_OFF_NOTE(state.siteDir));
  const result = {
    ok: steps.length === 0,
    command: options.command,
    dryRun: options.dryRun,
    appDir: state.appDir,
    siteDir: state.siteDir,
    builder: state.builder,
    written,
    starter,
    removed,
    tsconfig: tsconfigChange,
    routes: {
      total: state.routes.length,
      missing: state.routes.filter((route) => route.state === "missing").map((route) => route.file),
      differing: state.routes.filter((route) => route.state === "differs").map((route) => route.file),
      stale: state.stale,
    },
    nextConfig: state.nextConfig,
    adapters: Object.fromEntries(state.adapters.map((adapter) => [adapter.name, adapter.present])),
    remaining: steps,
    notes,
  };

  if (options.json) print(`${JSON.stringify(result, null, 2)}\n`);
  else {
    const verb = options.dryRun ? "Would write" : "Wrote";
    if (written.length) print(`${verb} ${written.length} route file(s) under ${state.appDir}/:\n${written.map((file) => `  ${file}`).join("\n")}\n`);
    else if (options.command !== "doctor") print(`Route files are up to date (${state.routes.length}).\n`);
    if (starter.length) print(`${verb} ${starter.length} starter file(s) under ${state.siteDir}/, the @site/* adapters (${state.builder ? "page editor on" : "panel only"}):\n${starter.map((file) => `  ${file}`).join("\n")}\n`);
    if (removed.length) print(`${options.dryRun ? "Would remove" : "Removed"} ${removed.length} route file(s) the package no longer has:\n${removed.map((file) => `  ${file}`).join("\n")}\n`);
    if (tsconfigChange === "added") print(`${options.dryRun ? "Would add" : "Added"} the "@site/*" path to tsconfig.json (./${state.siteDir}/*).\n`);
    if (tsconfigChange === "manual") print("tsconfig.json has comments, so it was left untouched.\n");
    if (steps.length) print(`\n${options.command === "doctor" ? "Problems" : "Remaining steps"}:\n${steps.map((step, index) => `  ${index + 1}. ${step}`).join("\n")}\n`);
    else print(`\n${options.command === "doctor" ? "Everything is in place." : "The admin is set up."} Open /admin in the site.\n`);
    if (notes.length) print(`\nNotes:\n${notes.map((note) => `  - ${note}`).join("\n")}\n`);
    if (options.command === "init") print(`\n${ENV_NOTE}\n`);
  }
  return { code: options.command === "doctor" && steps.length ? 1 : 0 };
};

/** Sınamalar için: çıktıyı toplayıp döner, süreçten çıkmaz */
export const main = (argv, root = process.cwd()) => {
  let output = "";
  const print = (text) => {
    output += text;
  };
  try {
    const { code } = run(argv, root, print);
    return { code, output };
  } catch (error) {
    if (!(error instanceof Failure)) throw error;
    return { code: error.code === "usage" ? 2 : 1, output: `${output}error (${error.code}): ${error.message}\n` };
  }
};

// Doğrudan çalıştırıldıysa (npx bunu bir sembolik bağ üzerinden yapar: gerçek yol karşılaştırılır)
if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { code, output } = main(process.argv.slice(2));
  (code === 0 ? process.stdout : process.stderr).write(output);
  process.exitCode = code;
}
