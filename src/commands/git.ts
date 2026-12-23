/**
 * Git ve CI (backend docs/API.md §21). Proje `--project` ya da bağlı klasörden; yalnız takım projesinde.
 *
 *   perafly git [status]                      GitHub bağlantısı, üretim dalı, otomatik yayın, itme adresi, son 5 derleme
 *   perafly git remote [--name perafly]       bu depoya itme adresini uzak olarak ekler, kimlik yardımcısını yalnız o adres
 *                                             için kurar; `origin`'e dokunmaz; anahtar adrese ve git yapılandırmasına yazılmaz
 *   perafly git credential <get|store|erase>  Git'in kimlik yardımcısı (src/git/credential.ts; Git çalıştırır)
 *   perafly git set [--production-branch] [--auto-production on|off] [--auto-previews on|off] [--repository sahip/ad
 *                   [--installation <kimlik>]] [--sync on|off] [--sync-previews on|off] [--preview-branch <dal>]
 *   perafly git create [--name <depo>] [--public] [--installation <kimlik>] [--no-sync]
 *                                             takımın GitHub kurulumunun hesabında boş depo açar, bağlar, yazmayı açar (§21.8)
 *   perafly git sync [--wait]                 canlı sürümü şimdi üretim dalına yazar; `--wait` sonucu bekler (ajan kipi
 *                                             beklemeyi kendiliğinden açmaz)
 *   perafly git disconnect                    GitHub bağlantısını keser (onay ister)
 *   perafly git builds [--status]             son 50 derleme
 *   perafly git approve <gbd_…>               çataldan gelen çekme isteğinin derlemesini onaylar: çatalın kodu projenin
 *                                             ortam değişkenleriyle çalışır. Her kipte onay ister; ajan kipinde yalnız açık
 *                                             `--yes` (PERAFLY_YES sayılmaz)
 *   perafly branches                          dal adresleri ve sundukları sürüm
 *
 * Depoyu bağlamak (GitHub Uygulaması kurulumu panelden) ve çatal derlemesini onaylamak kişinin işidir: yerel MCP'de
 * araç değildir (src/mcp/tools.ts).
 */
import { CliError } from "../errors.js";
import type { Context } from "../context.js";
import type { ApiClient } from "../api/client.js";
import { DEFAULT_API_URL } from "../config/index.js";
import { requireConfirmation, table } from "../output/index.js";
import { isValidBranch } from "../git/rules.js";
import { isPeraflyTarget } from "../git/credential.js";
import { configureRemote, gitRoot, helperCommand, urlOrigin } from "../git/repo.js";
import { enc, safeText, teamProject, when } from "./shared.js";

const WHAT = "Git settings";
const BUILD_STATUSES = ["queued", "running", "succeeded", "failed", "superseded", "awaiting_approval", "canceled"] as const;
const REPO_RE = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
const REMOTE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

const base = (ref: string) => `/v1/projects/${enc(ref)}`;

/* ─── Metin ─── */

const STATUS: Record<string, string> = {
    queued: "queued", running: "running", succeeded: "succeeded", failed: "failed", superseded: "superseded", awaiting_approval: "needs approval", canceled: "canceled"
};

const shortSha = (sha: unknown) => (typeof sha === "string" && sha ? sha.slice(0, 7) : "—");
const versionLabel = (v: any) => (v?.number ? `v${v.number}` : v?.id ?? "—");

const buildsTable = (rows: any[]) =>
    table(
        rows.map((b) => [
            safeText(b.id, 40), STATUS[b.status] ?? safeText(b.status, 20), safeText(b.branch, 40), shortSha(b.commit?.sha), safeText(b.commit?.message, 40),
            versionLabel(b.version), b.branchUrl ? safeText(b.branchUrl, 120) : "—"
        ]),
        ["BUILD", "STATUS", "BRANCH", "COMMIT", "MESSAGE", "VERSION", "BRANCH URL"]
    );

const approveHint = (rows: any[]) => {
    const waiting = rows.find((b) => b.status === "awaiting_approval");
    return waiting ? `\n\nA pull request from a fork is waiting. Read it first, then: perafly git approve ${waiting.id}` : "";
};

/* ─── Depoya yazma (backend docs/API.md §21.8) ─── */

const DIVERGED: Record<string, string> = {
    unknown_commits: "it has commits Perafly did not build",
    protected_branch: "it is protected on GitHub",
    content_mismatch: "it holds source files, not the published output"
};
const SYNC_NOTES: Record<string, string> = {
    no_changes: "no changes", no_files: "no files", sync_disabled: "writing was turned off", repository_changed: "the repository changed", version_deleted: "the version was deleted"
};
const SYNC_TERMINAL = new Set(["succeeded", "skipped", "failed"]);

/** Yazımın deposu: `commit.url` ya da `compareUrl` GitHub adresiyse ondan (ek istek yok); yoksa null */
const syncRepository = (s: any): string | null => {
    for (const raw of [s?.commit?.url, s?.compareUrl]) {
        const m = typeof raw === "string" ? /^https:\/\/github\.com\/([A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100})\//.exec(raw) : null;
        if (m) return m[1]!;
    }
    return null;
};

/**
 * Bir yazımın tek satırlık özeti (sürümün `sync`'i ya da `git.sync.last`): `acme/site → main @ 9f2c1a2  <adres>`; yan
 * dala yazıldıysa dal, neden ve karşılaştırma adresi; düştüyse ileti.
 */
export const syncSummary = (s: any, repository?: string | null): string => {
    if (!s) return "—";
    const repo = repository ?? syncRepository(s);
    const target = safeText(s.targetBranch || s.branch || "?", 80);
    const head = `${repo ? `${safeText(repo, 100)} → ` : ""}${target}`;
    switch (s.status) {
        case "queued":
        case "running":
            return `${head} (${s.status}${s.error?.message ? `; retrying after: ${safeText(s.error.message, 120)}` : ""})`;
        case "skipped":
            return `${head} (skipped: ${SYNC_NOTES[s.note] ?? safeText(s.note ?? "nothing to write", 40)})`;
        case "failed":
            return `${head} (failed${s.error?.message ? `: ${safeText(s.error.message, 160)}` : s.error?.code ? `: ${safeText(s.error.code, 60)}` : ""})`;
        case "succeeded": {
            const commit = s.commit?.sha ? ` @ ${shortSha(s.commit.sha)}${s.commit.url ? `  ${safeText(s.commit.url, 200)}` : ""}` : "";
            if (s.diverged || (s.branch && s.targetBranch && s.branch !== s.targetBranch)) {
                const why = DIVERGED[s.diverged] ?? safeText(s.diverged ?? "the branch moved", 60);
                return `${head}: written to side branch ${safeText(s.branch, 80)} instead (${target}: ${why})${commit}${s.compareUrl ? `; merge it yourself: ${safeText(s.compareUrl, 200)}` : ""}`;
            }
            return `${head}${commit}`;
        }
        default:
            return `${head} (${safeText(s.status ?? "?", 20)})`;
    }
};

export const PERMISSIONS_HINT = "The Perafly GitHub App cannot write to this repository yet. Approve the app's updated permissions on GitHub (account settings → Applications → Installed GitHub Apps → Perafly), then: perafly git set --sync on";

const syncRows = (g: any): string[][] => {
    const s = g?.sync;
    if (!s || typeof s !== "object") return [];
    const prod = safeText(g?.productionBranch ?? "main", 80);
    const connected = !!g?.github?.repository?.fullName;
    const state = s.enabled
        ? `on: live → ${prod}; ${s.previews === false ? "previews off" : `previews → ${safeText(s.previewBranch || "preview", 80)}`}`
        : connected ? "off (turn on: perafly git set --sync on)" : "off (create a repository: perafly git create)";
    const rows: string[][] = [["Write to GitHub", state]];
    if (s.last) rows.push(["Last write", `${s.last.version?.number ? `v${s.last.version.number} ` : ""}${s.last.reason ? `(${safeText(s.last.reason, 20)}) ` : ""}${syncSummary(s.last, g?.github?.repository?.fullName ?? null)}`]);
    if (s.setupError) rows.push(["Setup error", `${safeText(s.setupError.message || s.setupError.code, 200)}${s.setupError.at ? ` (${when(s.setupError.at)})` : ""}`]);
    return rows;
};

const settingsText = (g: any) => {
    const gh = g?.github;
    const repo = gh?.repository?.fullName
        ? `${safeText(gh.repository.fullName, 100)}${gh.installation?.account ? ` (installation ${safeText(gh.installation.account, 60)})` : ""}${gh.repository.url ? `  ${safeText(gh.repository.url, 120)}` : ""}`
        : "Not connected. Install the Perafly GitHub app from the panel, then: perafly git set --repository owner/name (or create one: perafly git create)";
    const prod = g?.productionBranch ?? "main";
    const text = table([
        ["GitHub", repo],
        ["Production", `${safeText(prod, 80)} → ${g?.autoDeployProduction === false ? "preview (automatic live deploys off)" : "live"}`],
        ["Other branches", g?.autoDeployPreviews === false ? "not built (automatic previews off)" : "branch previews (<name>--br-<branch>)"],
        ["Push URL", g?.push?.url ? `${safeText(g.push.url, 200)}  (set up: perafly git remote)` : "—"],
        ...syncRows(g)
    ]);
    return g?.sync?.available === false && gh?.repository ? `${text}\n\n${PERMISSIONS_HINT}` : text;
};

/**
 * Depo açma ve yazma hatalarına yol gösteren ileti (backend docs/API.md §21.7); kod, durum ve ayrıntılar korunur.
 * Bilinmeyen hata olduğu gibi döner.
 */
const gitHint = (error: unknown, ref: string): unknown => {
    if (!(error instanceof CliError)) return error;
    const hint = (message: string, recovery: string | null) =>
        new CliError(error.code, message, { status: error.status, type: error.type, title: error.title, requestId: error.requestId, details: error.details, retryable: error.retryable, exitCode: error.exitCode, recovery });
    switch (error.code) {
        case "git_already_connected":
            return hint("This project already has a GitHub repository. Turn writing on for it instead: perafly git set --sync on", `perafly git set --sync on --project ${ref}`);
        case "git_repository_exists":
            return hint("A repository with this name already exists in that GitHub account. Pick another --name, or connect the existing one: perafly git set --repository owner/name", null);
        case "github_permission_missing":
            return error.details.permission === "contents"
                ? hint("The Perafly GitHub App may not write to this repository: it needs \"Contents: Read and write\". Approve the app's updated permissions on GitHub (account settings → Applications → Installed GitHub Apps → Perafly), then try again.", null)
                : hint("The Perafly GitHub App may not create repositories in this account: it needs the \"Repository creation\" permission. Approve the app's updated permissions on GitHub (account settings → Applications → Installed GitHub Apps → Perafly), or create the repository on GitHub and connect it: perafly git set --repository owner/name", null);
        case "git_not_connected":
            return hint("No GitHub repository is connected to this project. Create one (perafly git create) or connect one (perafly git set --repository owner/name).", `perafly git create --project ${ref}`);
        case "git_sync_disabled":
            return hint("Writing to GitHub is off for this project. Turn it on: perafly git set --sync on", `perafly git set --sync on --project ${ref}`);
        case "git_nothing_to_sync":
            return hint("Nothing is live yet, so there is nothing to write. Publish first: perafly publish", "perafly publish");
        default:
            return error;
    }
};

/* ─── Komutlar ─── */

export const status = async (ctx: Context) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    const [g, b] = await Promise.all([
        client.get<any>(`${base(ref)}/git`, { operationId: "getProjectGit" }),
        client.get<any>(`${base(ref)}/git/builds`, { operationId: "listGitBuilds" })
    ]);
    const builds: any[] = (b.data?.data ?? []).slice(0, 5);
    ctx.output.success({ git: g.data, builds }, () =>
        `${settingsText(g.data)}\n\n${builds.length ? `Recent builds\n${buildsTable(builds)}${approveHint(builds)}` : "No builds yet. Push a branch: perafly git remote, then git push perafly HEAD:" + (g.data?.productionBranch ?? "main")}`);
};

const onOff = (v: string | undefined, flag: string): boolean | undefined => {
    if (v === undefined) return undefined;
    if (v === "on") return true;
    if (v === "off") return false;
    throw new CliError("validation_error", `${flag} is on or off.`, { exitCode: 2 });
};

export const set = async (ctx: Context, opts: { productionBranch?: string; autoProduction?: string; autoPreviews?: string; repository?: string; installation?: string; sync?: string; syncPreviews?: string; previewBranch?: string }) => {
    const body: Record<string, unknown> = {};
    if (opts.productionBranch !== undefined) {
        if (!isValidBranch(opts.productionBranch)) throw new CliError("validation_error", `"${opts.productionBranch}" is not a valid Git branch name.`, { exitCode: 2 });
        body.productionBranch = opts.productionBranch;
    }
    const autoProduction = onOff(opts.autoProduction, "--auto-production");
    if (autoProduction !== undefined) body.autoDeployProduction = autoProduction;
    const autoPreviews = onOff(opts.autoPreviews, "--auto-previews");
    if (autoPreviews !== undefined) body.autoDeployPreviews = autoPreviews;
    if (opts.repository !== undefined) {
        if (!REPO_RE.test(opts.repository)) throw new CliError("validation_error", "--repository is owner/name, e.g. acme/site.", { exitCode: 2 });
        body.repository = opts.repository;
    }
    if (opts.installation !== undefined) {
        // GitHub kurulum kimliği pozitif tamsayıdır; depo birden çok kurulumda görünüyorsa hangisinin kullanılacağını seçer
        if (!/^[1-9][0-9]{0,15}$/.test(opts.installation) || !Number.isSafeInteger(Number(opts.installation))) {
            throw new CliError("validation_error", "--installation is a GitHub installation id (a positive whole number).", { exitCode: 2 });
        }
        if (opts.repository === undefined) throw new CliError("validation_error", "--installation only applies with --repository.", { exitCode: 2 });
        body.installation = Number(opts.installation);
    }
    // Depoya yazma (backend docs/API.md §21.8): yalnız verilen alanlar gider
    const sync: Record<string, unknown> = {};
    const syncOn = onOff(opts.sync, "--sync");
    if (syncOn !== undefined) sync.enabled = syncOn;
    const syncPreviews = onOff(opts.syncPreviews, "--sync-previews");
    if (syncPreviews !== undefined) sync.previews = syncPreviews;
    if (opts.previewBranch !== undefined) {
        if (!isValidBranch(opts.previewBranch)) throw new CliError("validation_error", `"${opts.previewBranch}" is not a valid Git branch name.`, { exitCode: 2 });
        sync.previewBranch = opts.previewBranch;
    }
    if (Object.keys(sync).length) body.sync = sync;
    if (!Object.keys(body).length) throw new CliError("validation_error", "Pass at least one of --production-branch, --auto-production, --auto-previews, --repository, --sync, --sync-previews or --preview-branch.", { exitCode: 2 });
    const { ref, client } = await teamProject(ctx, WHAT);
    let g: any;
    try {
        g = (await client.put<any>(`${base(ref)}/git`, { operationId: "setProjectGit", body })).data;
    } catch (error) {
        throw gitHint(error, ref);
    }
    ctx.output.success(g, () => `Saved Git settings.\n\n${settingsText(g)}`);
};

const INSTALLATION_RE = /^[1-9][0-9]{0,15}$/;
const REPO_NAME_RE = /^[A-Za-z0-9_.-]{1,100}$/;

/** `createGitRepository` gövdesi (`git create`, `projects create --github`, `init --create --github`) */
export const repositoryBody = (opts: { name?: string; public?: boolean; installation?: string; sync?: boolean }) => {
    const body: Record<string, unknown> = {};
    if (opts.name !== undefined) {
        if (!REPO_NAME_RE.test(opts.name) || opts.name === "." || opts.name === "..") throw new CliError("validation_error", "--name is a GitHub repository name: letters, digits, '-', '_' and '.' (up to 100).", { exitCode: 2 });
        body.name = opts.name;
    }
    if (opts.public) body.private = false;
    if (opts.installation !== undefined) {
        if (!INSTALLATION_RE.test(opts.installation) || !Number.isSafeInteger(Number(opts.installation))) {
            throw new CliError("validation_error", "--installation is a GitHub installation id (a positive whole number).", { exitCode: 2 });
        }
        body.installation = Number(opts.installation);
    }
    if (opts.sync === false) body.sync = false;
    return body;
};

const createdText = (g: any, isPublic: boolean) => {
    const repo = g?.github?.repository;
    const s = g?.sync;
    const prod = safeText(g?.productionBranch ?? "main", 80);
    const lines = [
        `Created ${safeText(repo?.fullName ?? "the repository", 100)} (${isPublic ? "public" : "private"})${repo?.url ? `: ${safeText(repo.url, 200)}` : ""}`,
        "Connected it to the project.",
        s?.enabled ? `Writing to GitHub: on (live → ${prod}${s.previews === false ? "" : `, previews → ${safeText(s.previewBranch || "preview", 80)}`}).` : "Writing to GitHub: off (turn on: perafly git set --sync on)."
    ];
    if (s?.enabled) {
        lines.push(s.last && !SYNC_TERMINAL.has(s.last.status)
            ? `The live version${s.last.version?.number ? ` (v${s.last.version.number})` : ""} is being written as the first commit. Follow it: perafly git`
            : s.last ? `First write: ${syncSummary(s.last, repo?.fullName ?? null)}` : "Nothing is live yet: your next publish becomes the first commit.");
    }
    return lines.join("\n");
};

/** Projeyi açtıktan sonra depo (`projects create --github`, `init --create --github`): depo açılamazsa proje kalır */
export const createRepositoryFor = async (ctx: Context, client: ApiClient, project: { id: string; name?: string }, opts: { public?: boolean }) => {
    const ref = project.name ?? project.id;
    try {
        const g = (await client.post<any>(`${base(project.id)}/git/repository`, { operationId: "createGitRepository", body: repositoryBody({ public: opts.public }) })).data;
        return { git: g, gitError: null, text: createdText(g, !!opts.public) };
    } catch (error) {
        const e = gitHint(error, ref);
        if (!(e instanceof CliError)) throw e;
        const recovery = `perafly git create --project ${ref}${opts.public ? " --public" : ""}`;
        ctx.output.warn(`The project was created, but its GitHub repository was not: ${e.message} Try again: ${recovery}`);
        return { git: null, gitError: { code: e.code, message: e.message, recovery }, text: "" };
    }
};

export const create = async (ctx: Context, opts: { name?: string; public?: boolean; installation?: string; sync?: boolean }) => {
    const body = repositoryBody(opts);
    const { ref, client } = await teamProject(ctx, WHAT);
    let g: any;
    try {
        g = (await client.post<any>(`${base(ref)}/git/repository`, { operationId: "createGitRepository", body })).data;
    } catch (error) {
        throw gitHint(error, ref);
    }
    ctx.output.success(g, () => createdText(g, !!opts.public));
};

const SYNC_POLLS = 30;
const SYNC_POLL_MS = 2000;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** `git.sync.last` bu isteğin yazımı mı: kuyruğa alınma zamanı (yoksa sürüm ve neden) aynı */
const sameWrite = (last: any, queued: any) =>
    !!last && (queued?.createdAt ? last.createdAt === queued.createdAt : last.version?.id === queued?.version?.id && last.reason === (queued?.reason ?? "manual"));

export const sync = async (ctx: Context, opts: { wait?: boolean }) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    let s: any;
    try {
        s = (await client.post<any>(`${base(ref)}/git/sync`, { operationId: "syncProjectGit" })).data;
    } catch (error) {
        throw gitHint(error, ref);
    }
    const label = s?.version?.number ? `v${s.version.number}` : "The live version";
    if (!opts.wait) {
        ctx.output.success(s, () => `Queued: ${label} will be written to ${safeText(s?.targetBranch || s?.branch || "the production branch", 80)}.\nFollow it: perafly git (or perafly git sync --wait)`);
        return;
    }
    ctx.output.info(ctx.output.paint("dim", `Writing ${label} to GitHub…`));
    for (let i = 0; !SYNC_TERMINAL.has(s?.status); i++) {
        if (i >= SYNC_POLLS) throw new CliError("wait_timeout", "Still writing to GitHub. It continues on the server.", { exitCode: 50, recovery: `perafly git --project ${ref}`, details: { sync: s } });
        await (ctx.deps.sleep ?? pause)(SYNC_POLL_MS);
        const last = (await client.get<any>(`${base(ref)}/git`, { operationId: "getProjectGit" })).data?.sync?.last;
        if (sameWrite(last, s)) s = last;
    }
    if (s.status === "failed") {
        throw new CliError("git_sync_failed", `Writing to GitHub failed: ${safeText(s.error?.message || s.error?.code || "unknown error", 300)}`, { exitCode: 1, recovery: `perafly git sync --wait --project ${ref}`, details: { sync: s } });
    }
    ctx.output.success(s, () => `${s.status === "skipped" ? "Nothing written" : "Written"}: ${syncSummary(s)}`);
};

export const disconnect = async (ctx: Context, opts: { yes?: boolean }) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    await requireConfirmation(ctx.output, { yes: opts.yes, env: ctx.env }, `Disconnect the GitHub repository from ${ref}? New GitHub pushes stop building; versions and branch previews stay`, `perafly git disconnect --project ${ref} --yes`);
    await client.delete(`${base(ref)}/git`, { operationId: "disconnectProjectGit" });
    ctx.output.success({ project: ref, disconnected: true }, () => "Disconnected GitHub. Versions and branch previews stay; direct pushes (perafly git remote) still work.");
};

export const builds = async (ctx: Context, opts: { status?: string }) => {
    if (opts.status !== undefined && !(BUILD_STATUSES as readonly string[]).includes(opts.status)) {
        throw new CliError("validation_error", `--status is one of ${BUILD_STATUSES.join(", ")}.`, { exitCode: 2 });
    }
    const { ref, client } = await teamProject(ctx, WHAT);
    const rows: any[] = (await client.get<any>(`${base(ref)}/git/builds`, { operationId: "listGitBuilds", query: { status: opts.status } })).data?.data ?? [];
    ctx.output.success(rows, () => (rows.length ? `${buildsTable(rows)}${approveHint(rows)}` : "No builds."), { pagination: { nextCursor: null } });
};

export const approve = async (ctx: Context, build: string, opts: { yes?: boolean }) => {
    if (!/^gbd_[A-Za-z0-9]{1,64}$/.test(build)) throw new CliError("validation_error", "Pass a build id (gbd_…): perafly git builds --status awaiting_approval", { exitCode: 2 });
    const { ref, client } = await teamProject(ctx, WHAT);
    ctx.output.warn(`The build runs code from someone else's fork with ${ref}'s environment variables, including secret keys. Approve only after reading the pull request.`);
    // Ajan kipinde yalnız açık `--yes` (PERAFLY_YES sayılmaz): çatal kodunu sırlarla çalıştırmak kişinin kararıdır
    await requireConfirmation(ctx.output, { yes: opts.yes, env: ctx.output.agent ? {} : ctx.env }, `Approve ${build} and build it with the project's environment variables?`, `perafly git approve ${build} --project ${ref} --yes`);
    const b = (await client.post<any>(`${base(ref)}/git/builds/${enc(build)}/approve`, { operationId: "approveGitBuild" })).data;
    ctx.output.success(b, () => `Approved ${b?.id ?? build}: ${safeText(b?.branch, 80)} builds a preview now.\nFollow it: perafly git builds`);
};

export const branches = async (ctx: Context) => {
    const { ref, client } = await teamProject(ctx, "Branch previews");
    const rows: any[] = (await client.get<any>(`${base(ref)}/branches`, { operationId: "listProjectBranches" })).data?.data ?? [];
    ctx.output.success(rows, () => (rows.length
        ? table(rows.map((r) => [safeText(r.branch, 60), safeText(r.url, 120), versionLabel(r.version), r.pullRequest ? `#${r.pullRequest}` : "—", when(r.updatedAt)]), ["BRANCH", "URL", "VERSION", "PR", "UPDATED"])
        : "No branch previews yet. Push a branch other than the production branch: git push perafly HEAD:feature-x"), { pagination: { nextCursor: null } });
};

/** İtme adresi: https (yerelde http yalnız döngü adresi), kimlik ve sorgu taşımaz */
const checkPushUrl = (raw: unknown): string => {
    let u: URL;
    try {
        u = new URL(String(raw ?? ""));
    } catch {
        throw new CliError("invalid_response", "The API did not return a push URL.", { exitCode: 1 });
    }
    const loopback = u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "[::1]" || u.hostname.endsWith(".localhost");
    if (u.protocol !== "https:" && !(u.protocol === "http:" && loopback)) throw new CliError("invalid_response", "The API returned a push URL that is not https.", { exitCode: 1 });
    if (u.username || u.password || u.search || u.hash) throw new CliError("invalid_response", "The API returned a push URL with credentials or a query.", { exitCode: 1 });
    return u.href;
};

export const remote = async (ctx: Context, opts: { name?: string }) => {
    const name = opts.name ?? "perafly";
    if (name === "origin") throw new CliError("validation_error", "perafly git remote never changes origin. Use another --name (default: perafly).", { exitCode: 2 });
    if (!REMOTE_RE.test(name)) throw new CliError("validation_error", `"${name}" is not a valid remote name.`, { exitCode: 2 });
    // Depo denetimi ağdan önce
    await gitRoot(ctx.cwd);
    const { ref, client } = await teamProject(ctx, WHAT);
    const g = (await client.get<any>(`${base(ref)}/git`, { operationId: "getProjectGit" })).data;
    const url = checkPushUrl(g?.push?.url);
    // Yardımcı, uzak adresi kuranla aynı API'yi ve (açıkça seçildiyse) profili kullanır
    const explicitProfile = ctx.flags.profile || ctx.env.PERAFLY_PROFILE || null;
    const helper = helperCommand({ apiUrl: ctx.apiUrl === DEFAULT_API_URL ? null : ctx.apiUrl, profile: explicitProfile });
    const r = await configureRemote(ctx.cwd, name, url, helper);
    const pushHost = new URL(url);
    if (!isPeraflyTarget({ protocol: pushHost.protocol.replace(/:$/, ""), host: pushHost.host }, ctx.apiUrl)) {
        ctx.output.warn(`The push host ${pushHost.host} is not ${new URL(ctx.apiUrl).host} or its git. host, so perafly won't give Git a key for it. Use a Git credential you manage for that host.`);
    }
    const branch = typeof g?.productionBranch === "string" && g.productionBranch ? g.productionBranch : "main";
    ctx.output.success({ remote: r.remote, url: r.url }, () => [
        `${r.action === "added" ? "Added" : r.action === "updated" ? "Updated" : "Kept"} remote ${r.remote} → ${r.url}`,
        `Git asks perafly for your key when you push (credential helper for ${urlOrigin(url)} only). The key is not stored in the URL or in Git's config.`,
        "",
        `Publish:  git push ${r.remote} HEAD:${branch}`,
        `Preview:  git push ${r.remote} HEAD:<another-branch>`
    ].join("\n"));
};
