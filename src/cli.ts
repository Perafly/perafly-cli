/**
 * `perafly` (kısa adı `pf`) — giriş noktası. Bayrak ve komut sözleşmesi README §2–§4'tedir.
 * `run(argv, deps)` testten de çağrılır; çıkış kodunu döner (süreçten çıkmaz).
 */
import { realpathSync } from "node:fs";
import { Command, CommanderError, Option } from "commander";
import { assertNoSecretInArgv } from "./auth/token.js";
import { CliError } from "./errors.js";
import { Context, type ContextDeps, type GlobalFlags } from "./context.js";
import { Output } from "./output/index.js";
import { VERSION } from "./version.js";
import * as auth from "./commands/auth.js";
import * as project from "./commands/project.js";
import * as templatesCmd from "./templates/index.js";
import * as versions from "./commands/versions.js";
import { publish } from "./commands/publish.js";
import * as apiKeys from "./commands/apiKeys.js";
import * as mcpCommands from "./commands/mcp.js";
import * as usageCmd from "./commands/usage.js";
import * as agentCmd from "./commands/agent.js";
import * as observe from "./commands/observe.js";
import * as accessCmd from "./commands/access.js";
import * as dataCmd from "./commands/data.js";
import * as siteCmd from "./commands/site.js";
import * as storeCmd from "./commands/store.js";
import * as extensionsCmd from "./commands/extensions.js";
import * as envCmd from "./commands/env.js";
import * as storageCmd from "./commands/storage.js";
import * as sftpCmd from "./commands/sftp.js";
import * as gitCmd from "./commands/git.js";
import * as apiCmd from "./commands/api.js";
import * as inspectCmd from "./commands/inspect.js";
import * as docsCmd from "./commands/docs.js";
import * as doctorCmd from "./commands/doctor.js";
import * as gitCredential from "./git/credential.js";
import { redact } from "./auth/redact.js";
import { binaryEntryPath } from "./binary.js";

export const run = async (argv: readonly string[], deps: ContextDeps = {}): Promise<number> => {
    const env = deps.env ?? process.env;
    const jsonRequested = argv.includes("--json");
    let exitCode = 0;
    const fail = (error: unknown) => {
        exitCode = new Output({ json: jsonRequested, env, stdout: deps.stdout, stderr: deps.stderr, stdin: deps.stdin }).failure(error);
    };
    try {
        assertNoSecretInArgv(argv);
    } catch (error) {
        fail(error);
        return exitCode;
    }
    // Sürüm yalnız tek başına verildiğinde: alt komutların `--version <sürüm>` bayrağıyla (logs build, open) çakışmasın
    if (argv.length === 1 && (argv[0] === "--version" || argv[0] === "-v")) {
        (deps.stdout ?? process.stdout).write(`${VERSION}\n`);
        return 0;
    }

    const program = new Command("perafly");
    program
        .description("Publish a folder to a live URL with Perafly.")
        .addHelpText("after", "\nRun perafly --version for the version. Docs: https://perafly.com/docs/cli")
        .option("--json", "machine-readable output")
        .option("--project <project>", "project id, name or live URL (PERAFLY_PROJECT)")
        .option("--team <team>", "team name or id (PERAFLY_TEAM)")
        .option("--api-url <url>", "API address (PERAFLY_API_URL)")
        .option("--profile <name>", "named profile (PERAFLY_PROFILE)")
        .option("-y, --yes", "confirm destructive actions (PERAFLY_YES)")
        .option("--cwd <path>", "run as if started in this folder")
        .showHelpAfterError()
        .exitOverride()
        .configureOutput({
            writeOut: (s) => (deps.stdout ?? process.stdout).write(s),
            writeErr: (s) => (deps.stderr ?? process.stderr).write(s)
        });

    /** Komut gövdesi: bağlamı kurar, hatayı çıktıya çevirir */
    const action = <A extends unknown[]>(fn: (ctx: Context, ...args: A) => Promise<void>) =>
        async (...args: unknown[]) => {
            const cmd = args[args.length - 1] as Command;
            const flags = cmd.optsWithGlobals() as GlobalFlags & Record<string, unknown>;
            try {
                const ctx = await Context.create(flags, deps);
                await fn(ctx, ...(args.slice(0, -1) as A));
            } catch (error) {
                fail(error);
            }
        };

    program.command("login").description("Sign in with your browser (device code) or a key on stdin")
        .addOption(new Option("--access <profile>", "full, agent or read").choices(["full", "agent", "read"]))
        .option("--token-stdin", "read an API key (pfa_…) from stdin")
        .option("--no-browser", "don't open the browser")
        .option("--handoff", "read a handoff link (…#pfh_…) from stdin; gives this folder an agent key for one project")
        .action(action((ctx, opts: any) => auth.login(ctx, { access: opts.access, tokenStdin: opts.tokenStdin, browser: opts.browser, handoff: opts.handoff })));
    program.command("logout").description("Revoke the CLI key and remove it from this computer").action(action((ctx) => auth.logout(ctx)));
    program.command("whoami").description("Show who you are signed in as").action(action((ctx) => auth.whoami(ctx)));
    program.command("usage").description("This period's plan, usage, overage, spend limit and agent credits").action(action((ctx) => usageCmd.usage(ctx)));
    program.command("teams").description("Teams").command("ls").description("List teams you are signed in to").action(action((ctx) => auth.teamsLs(ctx)));
    program.command("profiles").description("List profiles").action(action((ctx) => auth.profilesLs(ctx)));
    program.command("switch [team]").description("Make the profile for this team the default").action(action((ctx, team?: string) => auth.switchTeam(ctx, team)));

    program.command("init").description("Write perafly.jsonc; with --template, start from a site template; with --create, create and link a project")
        .option("--template <name>", "copy a site template into this folder (or --cwd) first: shop or content (see perafly templates)")
        .option("--force", "with --template: overwrite files that already exist")
        .option("--create", "create a project and link this folder")
        .option("-n, --name <name>", "project name")
        .option("--github", "with --create: also create a private GitHub repository and write each publish to it")
        .option("--github-public", "like --github, with a public repository")
        .action(action((ctx, opts: any) => project.init(ctx, { create: opts.create, name: opts.name, github: opts.github, githubPublic: opts.githubPublic, template: opts.template, force: opts.force })));
    program.command("templates").description("List the site templates perafly init --template can start from")
        .action(action((ctx) => templatesCmd.templatesLs(ctx)));
    program.command("link [project]").description("Link this folder to a project").action(action((ctx, ref?: string) => project.link(ctx, ref)));
    program.command("unlink").description("Remove this folder's project link").action(action((ctx) => project.unlink(ctx, { yes: ctx.flags.yes })));
    program.command("status").description("Sign-in, linked project and live version").action(action((ctx) => project.status(ctx)));
    program.command("open").description("Open the live URL").option("--version <version>", "open a version URL instead")
        .action(action((ctx, opts: any) => project.open(ctx, { version: opts.version })));

    program.command("publish [dir]").description("Publish a folder, an HTML file or a .zip / .tar.gz archive")
        .option("-n, --name <name>", "name of a new project")
        .option("-m, --message <text>", "version note (default: last git commit message)")
        .addOption(new Option("--target <target>", "live or preview (default: live; with a branch, the project's branch rule decides)").choices(["live", "preview"]))
        .addOption(new Option("--publish-mode <mode>", "snapshot or additive").choices(["snapshot", "additive"]).default("snapshot"))
        .option("--branch <name>", "Git branch of this build (detected in GitHub Actions, GitLab CI, Bitbucket and CircleCI)")
        .option("--commit <sha>", "Git commit of this build (detected in CI)")
        .option("--prebuilt", "ready-made output; don't apply .gitignore rules")
        .addOption(new Option("--access <access>", "first access of a new project: private or public (only when publishing creates the project)").choices(["private", "public"]))
        .option("--dry-run", "show what would be published; upload nothing")
        .option("--no-wait", "return before the version is ready")
        .option("--wait-timeout <seconds>", "give up waiting after this long (exit 50)", "900")
        .action(action((ctx, dir: string | undefined, opts: any) => publish(ctx, dir, opts)));

    const v = program.command("versions").description("Versions of the project");
    v.command("ls").description("List versions").option("--state <state>").option("--limit <n>").option("--cursor <cursor>")
        .action(action((ctx, opts: any) => versions.versionsLs(ctx, opts)));
    v.command("get <version>").description("Show a version (vN or ver_…)").action(action((ctx, ver: string) => versions.versionsGet(ctx, ver)));
    v.command("rm <version>").description("Delete a version that is not live").action(action((ctx, ver: string) => versions.versionsRm(ctx, ver, { yes: ctx.flags.yes })));
    program.command("promote <version>").description("Make a ready version live (no rebuild); with an agent login it waits for approval")
        .option("--no-wait", "don't wait for approval (exit 2 with approval_required)").option("--wait-timeout <seconds>", "", "900")
        .action(action((ctx, ver: string, opts: any) => versions.promote(ctx, ver, { wait: opts.wait, waitTimeout: Number(opts.waitTimeout) })));
    program.command("rollback <version>").description("Move live back to an earlier version (asks for confirmation)")
        .option("--no-wait", "don't wait for approval").option("--wait-timeout <seconds>", "", "900")
        .action(action((ctx, ver: string, opts: any) => versions.promote(ctx, ver, { yes: ctx.flags.yes, rollback: true, wait: opts.wait, waitTimeout: Number(opts.waitTimeout) })));

    const ops = program.command("operations").description("Long-running operations");
    ops.command("get <id>").description("Show an operation").action(action((ctx, id: string) => versions.operationsGet(ctx, id, {})));
    ops.command("resume <id>").description("Result of an action a teammate approved (exe_…); waits for the decision")
        .option("--no-wait", "don't wait for the decision").option("--wait-timeout <seconds>", "", "900")
        .action(action((ctx, id: string, opts: any) => versions.operationsResume(ctx, id, { wait: opts.wait, timeout: Number(opts.waitTimeout) })));
    ops.command("wait <id>").description("Wait until an operation finishes").option("--wait-timeout <seconds>", "", "900")
        .action(action((ctx, id: string, opts: any) => versions.operationsGet(ctx, id, { wait: true, timeout: Number(opts.waitTimeout) })));

    const projects = program.command("projects").description("Projects");
    projects.command("ls").description("List projects").option("-q, --query <text>").option("--limit <n>").option("--cursor <cursor>")
        .action(action((ctx, opts: any) => project.projectsLs(ctx, { q: opts.query, limit: opts.limit, cursor: opts.cursor })));
    projects.command("get [project]").description("Show a project").action(action((ctx, ref?: string) => project.projectsGet(ctx, ref)));
    projects.command("create").description("Create an empty project").option("-n, --name <name>").option("--title <title>").option("--link", "link this folder")
        .option("--github", "also create a private GitHub repository and write each publish to it (a failure keeps the project)")
        .option("--github-public", "like --github, with a public repository")
        .action(action((ctx, opts: any) => project.projectsCreate(ctx, opts)));
    projects.command("update [project]").description("Rename, retitle or change the publish rule").option("-n, --name <name>").option("--title <title>").option("--publish-rule <rule>", "auto or manual")
        .action(action((ctx, ref: string | undefined, opts: any) => project.projectsUpdate(ctx, ref, opts)));
    projects.command("rm [project]").description("Delete a project and all its versions").action(action((ctx, ref: string | undefined) => project.projectsRm(ctx, ref, { yes: ctx.flags.yes })));
    projects.command("claim").description("Move the project published without an account into your team")
        .option("--keep-publishing", "give the publishing agent a key limited to this project")
        .action(action((ctx, opts: any) => project.projectsClaim(ctx, { keepPublishing: opts.keepPublishing })));

    const keys = program.command("api-keys").description("Team API keys (needs a full sign-in; agents can't create keys)");
    keys.command("ls").description("List API keys").action(action((ctx) => apiKeys.ls(ctx)));
    keys.command("create <name>").description("Create an API key; the secret is shown once")
        .option("--out <file>", "write the secret to this file (0600) instead of the screen")
        .action(action((ctx, name: string, opts: any) => apiKeys.create(ctx, name, { out: opts.out })));
    keys.command("revoke <key>").description("Revoke an API key (key_…)").action(action((ctx, id: string) => apiKeys.revoke(ctx, id, { yes: ctx.flags.yes })));

    const agent = program.command("agent").description("Perafly's built-in agent: describe a site, it builds and publishes a preview (full sign-in; spends agent credits)")
        .argument("[brief...]", "what to build, in quotes (- reads it from stdin); with --session, the message to send")
        .option("--project <project>", "work on an existing project (id or name)")
        .option("--budget <dollars>", "session budget in US dollars (default 5)")
        .option("--session <session>", "continue this session (ags_…): send the brief as a message and follow; without a brief, follow")
        .option("--new", "start a new session (the default)")
        .option("--detach", "send, print the session id and return without following (same as --no-wait)")
        .option("--no-wait", "start and return without following the agent")
        .option("--wait-timeout <seconds>", "stop following after this long (exit 50)", "3600")
        // `--project` genel bayrak olarak da tanımlı: Commander onu üst komuta verir, ikisine de bakılır
        .action(action((ctx, brief: string[] | undefined, opts: any) => agentCmd.agent(ctx, (brief ?? []).join(" "), {
            project: opts.project ?? ctx.flags.project, budget: opts.budget, session: opts.session, new: opts.new, detach: opts.detach, wait: opts.wait, waitTimeout: Number(opts.waitTimeout)
        })));
    agent.command("ls").description("List agent sessions").option("--project <project>", "only this project").action(action((ctx, opts: any) => agentCmd.ls(ctx, { project: opts.project ?? ctx.flags.project })));
    agent.command("attach <session>").description("Follow an agent session (ags_…)").option("--wait-timeout <seconds>", "", "3600")
        .action(action((ctx, id: string, opts: any) => agentCmd.attach(ctx, id, { waitTimeout: Number(opts.waitTimeout) })));
    agent.command("say <session> <message...>").description("Send a message to the agent and follow it").option("--no-wait", "return after sending").option("--wait-timeout <seconds>", "", "3600")
        .action(action((ctx, id: string, message: string[], opts: any) => agentCmd.say(ctx, id, message.join(" "), { wait: opts.wait, waitTimeout: Number(opts.waitTimeout) })));
    agent.command("stop <session>").description("Stop what the agent is doing").action(action((ctx, id: string) => agentCmd.stop(ctx, id)));
    agent.command("budget <session> <dollars>").description("Change the session budget; a paused session continues").action(action((ctx, id: string, dollars: string) => agentCmd.budget(ctx, id, dollars)));
    agent.command("allow <session> <event>").description("Allow a command the agent is waiting on").action(action((ctx, id: string, ev: string) => agentCmd.decide(ctx, id, ev, true, {})));
    agent.command("deny <session> <event>").description("Deny a command the agent is waiting on").option("--message <text>", "tell the agent why")
        .action(action((ctx, id: string, ev: string, opts: any) => agentCmd.decide(ctx, id, ev, false, { message: opts.message })));

    const collect = (v: string, prev: string[] = []) => [...prev, v];
    const setupOptions = (cmd: Command) =>
        cmd.option("--agent <id>", "claude-code, cursor, codex, auto or all (repeatable)", collect, [])
            .option("--local", "local server: perafly mcp (default)")
            .option("--remote", "hosted server through the bridge: perafly mcp proxy")
            .option("--oauth", "with --remote: connect the client to the hosted server with OAuth")
            .option("--scope <scope>", "user or project", "user")
            .option("--force", "replace an existing configuration or a changed skill")
            .option("--dry-run", "show what would be written");
    setupOptions(program.command("setup").description("Connect agent clients").command("agent").description("Find agent clients, write their MCP configuration and install the perafly skill"))
        .option("--skip-mcp", "only install the skill").option("--skip-skill", "only write the MCP configuration")
        .action(action((ctx, opts: any) => mcpCommands.setupAgent(ctx, opts, "setup")));
    const mcp = program.command("mcp").description("Local MCP server over stdio (stdout carries the protocol)")
        .option("--workspace-root <dir>", "folder the publish tool may read (PERAFLY_MCP_WORKSPACE_ROOT)")
        .action(action((ctx, opts: any) => mcpCommands.mcpServe(ctx, { workspaceRoot: opts.workspaceRoot })));
    mcp.command("proxy").description("Bridge stdio to the hosted MCP server with your CLI sign-in")
        .option("--endpoint <url>", "hosted MCP URL, https only (PERAFLY_MCP_URL)")
        .action(action((ctx, opts: any) => mcpCommands.mcpProxy(ctx, { endpoint: opts.endpoint })));
    setupOptions(mcp.command("install").description("Write only the MCP configuration for agent clients"))
        .action(action((ctx, opts: any) => mcpCommands.setupAgent(ctx, opts, "mcp-install")));

    const logsCmd = program.command("logs [kind]").description("Logs of the project, newest last: access (requests), runtime (your code) or build; all when omitted")
        .addOption(new Option("--level <level>", "this level and above").choices(["info", "warn", "error"]))
        .option("--since <time>", "15m, 2h, 3d or an ISO date")
        .option("--search <text>", "only lines containing this text")
        .option("--version <version>", "only this version (ver_… or v7)")
        .option("--limit <n>", "how many recent lines (max 500)", "100")
        .option("-f, --follow", "keep printing new lines (Ctrl-C to stop)")
        .option("--follow-timeout <seconds>", "stop following after this many seconds")
        .action(action((ctx, kind: string | undefined, opts: any) => observe.logs(ctx, kind, {
            level: opts.level, since: opts.since, search: opts.search, version: opts.version, limit: opts.limit, follow: opts.follow, followTimeout: opts.followTimeout
        })));
    // `--version` üst komutta da tanımlı: Commander onu üst komuta verebilir, ikisine de bakılır
    logsCmd.command("build").description("Build log of a version (from the hosting provider)").option("--version <version>")
        .action(action((ctx, opts: any) => versions.logsBuild(ctx, { version: opts.version ?? logsCmd.opts().version })));
    const share = program.command("share").description("Who can open the project: access, share link, password, people")
        .action(action((ctx) => accessCmd.shareStatus(ctx)));
    share.command("public").description("Make the project public (asks to confirm)").action(action((ctx) => accessCmd.shareMode(ctx, "public", { yes: ctx.flags.yes })));
    share.command("private").description("Make the project private: team, shared people, link or password").action(action((ctx) => accessCmd.shareMode(ctx, "private", {})));
    share.command("link").description("Create a share link (shown once; replaces the earlier link)").option("--revoke", "turn the share link off")
        .action(action((ctx, opts: any) => accessCmd.shareLink(ctx, { revoke: opts.revoke })));
    share.command("password").description("Set the visitor password from stdin").option("--clear", "remove the password")
        .action(action((ctx, opts: any) => accessCmd.sharePassword(ctx, { clear: opts.clear })));
    share.command("add <email>").description("Share with a person (they sign in to Perafly with that email)").action(action((ctx, email: string) => accessCmd.shareAdd(ctx, email)));
    share.command("rm <email>").description("Stop sharing with a person").action(action((ctx, who: string) => accessCmd.shareRemove(ctx, who)));
    const domains = program.command("domains").description("Custom domains");
    domains.command("ls").description("List custom domains and their DNS records").action(action((ctx) => accessCmd.domainsLs(ctx)));
    domains.command("add <domain>").description("Connect a custom domain and show the DNS record to set").action(action((ctx, name: string) => accessCmd.domainsAdd(ctx, name)));
    domains.command("check <domain>").description("Check verification and DNS now").action(action((ctx, name: string) => accessCmd.domainsCheck(ctx, name)));
    domains.command("rm <domain>").description("Disconnect a custom domain (asks to confirm)").action(action((ctx, name: string) => accessCmd.domainsRm(ctx, name, { yes: ctx.flags.yes })));
    program.command("metrics").description("Traffic and runtime metrics of a project: requests, visitors, errors, duration, CPU and memory")
        .addOption(new Option("--range <range>", "time range").choices(["1h", "24h", "7d", "30d"]).default("24h"))
        .action(action((ctx, opts: any) => observe.metrics(ctx, { range: opts.range })));
    program.command("top").description("The team's projects ranked by traffic, with errors, bandwidth and build time")
        .addOption(new Option("--range <range>", "time range").choices(["1h", "24h", "7d", "30d"]).default("1h"))
        .option("-w, --watch", "refresh until Ctrl-C")
        .option("--interval <seconds>", "refresh interval with --watch", "5")
        .option("--count <n>", "with --watch: stop after this many refreshes")
        .action(action((ctx, opts: any) => observe.top(ctx, { range: opts.range, watch: opts.watch, interval: opts.interval, count: opts.count })));

    // Faz 9: veri, ortam değişkenleri, depolama, SFTP (backend docs/API.md §20)
    const data = program.command("data").description("Headless data of the project: collections, records, keys and change hooks");
    const collections = data.command("collections").description("List collections (show, create, update, rm below)")
        .action(action((ctx) => dataCmd.collectionsLs(ctx)));
    collections.command("ls").description("List collections with field and record counts, rules and hook").action(action((ctx) => dataCmd.collectionsLs(ctx)));
    collections.command("show <name>").description("Show a collection's fields, rules and change hook").action(action((ctx, name: string) => dataCmd.collectionsShow(ctx, name)));
    collections.command("create <name>").description("Create a collection from a JSON schema { kind?, label?, drafts?, fields, rules?, hook? }")
        .requiredOption("--schema <file>", "schema file, or - for stdin")
        .action(action((ctx, name: string, opts: any) => dataCmd.collectionsCreate(ctx, name, { schema: opts.schema })));
    collections.command("update <name>").description("Change the label, drafts, fields (the full list), rules or the hook from a JSON schema")
        .requiredOption("--schema <file>", "schema file, or - for stdin")
        .action(action((ctx, name: string, opts: any) => dataCmd.collectionsUpdate(ctx, name, { schema: opts.schema })));
    collections.command("rm <name>").description("Delete a collection and all its records (asks to confirm)").action(action((ctx, name: string) => dataCmd.collectionsRm(ctx, name, { yes: ctx.flags.yes })));
    data.command("apply [file]").description("Create or update the collections in a content schema file { collections: [...] }; deletes nothing")
        .option("--dry-run", "show what would be created and updated; change nothing")
        .option("--no-hooks", "leave out the change hooks in the file; hooks that are already set stay (for a plan without change hooks)")
        .addHelpText("after", "\nThe file is JSON: { \"collections\": [{ \"name\": \"posts\", \"label\": \"Posts\", \"drafts\": true, \"fields\": [...] }, ...] } (or - for stdin).\nCollections that are in the project but not in the file stay as they are. A collection's kind (list or single) cannot be changed.\nChange hooks depend on the plan. Where the plan has none, --no-hooks applies everything else; run the command again without it after upgrading.\nExample:\n  perafly data apply content.schema.json --dry-run")
        .action(action((ctx, file: string | undefined, opts: any) => dataCmd.apply(ctx, file, { dryRun: opts.dryRun, hooks: opts.hooks })));
    data.command("ls <collection>").description("List records")
        .option("--filter <expr>", "field=value or field:op=value (op: eq, ne, gt, gte, lt, lte, in); repeatable", collect, [])
        .option("--sort <fields>", "e.g. -createdAt (at most two, comma-separated)")
        .option("--limit <n>", "records per page (1–100)")
        .option("--cursor <cursor>", "next page")
        .option("--draft", "the working copies instead of what is published (collections with drafts)")
        .action(action((ctx, collection: string, opts: any) => dataCmd.recordsLs(ctx, collection, { filter: opts.filter, sort: opts.sort, limit: opts.limit, cursor: opts.cursor, draft: opts.draft })));
    data.command("get <collection> <id>").description("Show a record (the id of a single collection's record is: single)")
        .option("--draft", "the working copy instead of what is published (collections with drafts)")
        .action(action((ctx, collection: string, id: string, opts: any) => dataCmd.recordsGet(ctx, collection, id, { draft: opts.draft })));
    data.command("add <collection>").description("Add a record from JSON (a file or stdin)").option("--file <file>", "record JSON file, or - for stdin (default: stdin)")
        .option("--publish", "publish it in the same request (collections with drafts)")
        .action(action((ctx, collection: string, opts: any) => dataCmd.recordsAdd(ctx, collection, { file: opts.file, publish: opts.publish })));
    data.command("update <collection> <id>").description("Change some fields of a record from JSON (null removes a field)").option("--file <file>", "JSON file, or - for stdin (default: stdin)")
        .option("--publish", "publish the result in the same request (collections with drafts)")
        .action(action((ctx, collection: string, id: string, opts: any) => dataCmd.recordsUpdate(ctx, collection, id, { file: opts.file, publish: opts.publish })));
    data.command("publish <collection> <id>").description("Publish a record's working copy: the site starts serving it").action(action((ctx, collection: string, id: string) => dataCmd.recordsPublish(ctx, collection, id)));
    data.command("unpublish <collection> <id>").description("Take a record off the site; the working copy stays (asks to confirm)")
        .action(action((ctx, collection: string, id: string) => dataCmd.recordsUnpublish(ctx, collection, id, { yes: ctx.flags.yes })));
    const revisions = data.command("revisions").description("What a record looked like each time it was published (the last 20)");
    revisions.command("ls <collection> <id>").description("List a record's published revisions").action(action((ctx, collection: string, id: string) => dataCmd.revisionsLs(ctx, collection, id)));
    revisions.command("get <collection> <id> <revision>").description("Show a revision's fields (rev_…)")
        .action(action((ctx, collection: string, id: string, revision: string) => dataCmd.revisionsGet(ctx, collection, id, revision)));
    revisions.command("restore <collection> <id> <revision>").description("Copy a revision into the record's working copy; nothing is published (asks to confirm)")
        .action(action((ctx, collection: string, id: string, revision: string) => dataCmd.revisionsRestore(ctx, collection, id, revision, { yes: ctx.flags.yes })));
    data.command("rm <collection> <id>").description("Delete a record (asks to confirm)").action(action((ctx, collection: string, id: string) => dataCmd.recordsRm(ctx, collection, id, { yes: ctx.flags.yes })));
    data.command("export <collection>").description("Export every record as CSV or JSON to a file or stdout")
        .addOption(new Option("--format <format>", "file format").choices(["csv", "json"]).default("csv"))
        .option("--out <file>", "write to this file (required with --json)")
        .action(action((ctx, collection: string, opts: any) => dataCmd.recordsExport(ctx, collection, { format: opts.format, out: opts.out })));
    data.command("keys").description("The publishable key and whether a secret key and webhook secret exist")
        .option("--create-secret", "create or replace the secret key (pfk_…); shown once")
        .option("--rotate-publishable", "replace the publishable key (asks to confirm)")
        .option("--revoke-secret", "revoke the secret key (asks to confirm)")
        .action(action((ctx, opts: any) => dataCmd.keys(ctx, { createSecret: opts.createSecret, rotatePublishable: opts.rotatePublishable, revokeSecret: opts.revokeSecret, yes: ctx.flags.yes })));
    data.command("hooks").description("The last 50 change hook deliveries").option("--collection <name>", "only this collection")
        .action(action((ctx, opts: any) => dataCmd.hooks(ctx, { collection: opts.collection })));

    // Faz 12: site kullanıcıları, roller ve Stüdyo (backend docs/API.md §23)
    const users = program.command("users").description("Site users: the people who edit this project's content in Studio or the site's own admin (not Perafly accounts)")
        .action(action((ctx) => siteCmd.usersLs(ctx)));
    users.command("ls").description("List site users with role, status and last sign-in").action(action((ctx) => siteCmd.usersLs(ctx)));
    users.command("get <user>").description("Show a site user (usr_… or email)").action(action((ctx, who: string) => siteCmd.usersGet(ctx, who)));
    users.command("invite <email>").description("Invite a person; they get an email with a link to set a password")
        .option("--role <role>", "role name (see: perafly roles ls)")
        .option("--name <name>", "display name")
        .addOption(new Option("--locale <locale>", "language of the invitation email").choices(["en", "tr"]))
        .option("--show-link", "also print the set-password link once (a credential; not with --json)")
        .action(action((ctx, email: string, opts: any) => siteCmd.usersInvite(ctx, email, { role: opts.role, name: opts.name, locale: opts.locale, showLink: opts.showLink })));
    users.command("update <user>").description("Change a site user's role or name, or stop or allow their sign-in")
        .option("--role <role>", "new role")
        .option("--name <name>", "new display name")
        .option("--disable", "stop sign-in and end their sessions")
        .option("--enable", "allow sign-in again")
        .action(action((ctx, who: string, opts: any) => siteCmd.usersUpdate(ctx, who, { role: opts.role, name: opts.name, disable: opts.disable, enable: opts.enable })));
    users.command("rm <user>").description("Delete a site user (asks to confirm)").action(action((ctx, who: string) => siteCmd.usersRm(ctx, who, { yes: ctx.flags.yes })));
    users.command("password-link <user>").description("Email a site user a new link to set a password (earlier links stop working)")
        .option("--show-link", "also print the link once (a credential; not with --json)")
        .action(action((ctx, who: string, opts: any) => siteCmd.usersPasswordLink(ctx, who, { showLink: opts.showLink })));

    const GRANT_HELP = "\nGrants: --content takes <collection>=<actions> and can repeat. Actions: read, create, update, delete, publish; or all, none, inherit.\n* is every collection without its own row; a collection's own row replaces it (posts=none closes posts; posts=inherit removes the row).\nExamples:\n  perafly roles create writer --label Writer --content '*=read' --content posts=read,create,update --media write\n  perafly roles update writer --content posts=all --manage-users\n  perafly roles update writer --grants grants.json     { \"content\": { \"*\": [\"read\"] }, \"media\": \"read\", \"users\": false }";
    const roles = program.command("roles").description("Roles of site users: what each role may do with content, media and other users")
        .action(action((ctx) => siteCmd.rolesLs(ctx)));
    roles.command("ls").description("List roles with their grants and how many users have them").action(action((ctx) => siteCmd.rolesLs(ctx)));
    roles.command("show <role>").description("Show a role's grants per collection").action(action((ctx, role: string) => siteCmd.rolesShow(ctx, role)));
    roles.command("create <name>").description("Create a role (a role cannot give more than the signed-in caller has)")
        .option("--label <label>", "name shown to people")
        .option("--grants <file>", "grants JSON { content, media, users }, or - for stdin")
        .option("--content <expr>", "<collection|*>=<actions>; repeatable", collect, [])
        .addOption(new Option("--media <level>", "media library access").choices(["none", "read", "write"]))
        .option("--manage-users", "may invite and manage site users")
        .addHelpText("after", GRANT_HELP)
        .action(action((ctx, name: string, opts: any) => siteCmd.rolesCreate(ctx, name, { label: opts.label, grants: opts.grants, content: opts.content, media: opts.media, manageUsers: opts.manageUsers })));
    roles.command("update <role>").description("Change a role's label or grants; flags change only what they name")
        .option("--label <label>", "name shown to people")
        .option("--grants <file>", "the complete grants JSON { content, media, users }, or - for stdin")
        .option("--content <expr>", "<collection|*>=<actions>; repeatable", collect, [])
        .addOption(new Option("--media <level>", "media library access").choices(["none", "read", "write"]))
        .option("--manage-users", "may invite and manage site users")
        .option("--no-manage-users", "may not manage site users")
        .addHelpText("after", GRANT_HELP)
        .action(action((ctx, role: string, opts: any) => siteCmd.rolesUpdate(ctx, role, { label: opts.label, grants: opts.grants, content: opts.content, media: opts.media, manageUsers: opts.manageUsers })));
    roles.command("rm <role>").description("Delete a role nobody has (asks to confirm)").action(action((ctx, role: string) => siteCmd.rolesRm(ctx, role, { yes: ctx.flags.yes })));

    program.command("studio").description("Open Perafly Studio, the content editor of this project; or set where the site previews drafts")
        .option("--local [address]", "edit visually against the site running on this computer (default http://localhost:3000)")
        .option("--preview-path <path>", "the site's draft preview route, e.g. /api/perafly/preview (none clears it)")
        .option("--set-password-path <path>", "the site's own set-password page for site users (none uses the panel's /admin/set-password)")
        .addHelpText("after", "\nWithout options it prints the Studio address; in an interactive terminal it also opens it in the browser.\nExamples:\n  perafly studio\n  perafly studio --local 3000\n  perafly studio --preview-path /api/perafly/preview")
        .action(action((ctx, opts: any) => siteCmd.studio(ctx, { previewPath: opts.previewPath, setPasswordPath: opts.setPasswordPath, local: opts.local })));

    // Faz 14: ticaret modülü (backend docs/API.md §24–§25). Para tamsayı küçük birimdir (kuruş, sent)
    const store = program.command("store").description("The site's store: products, orders, discounts and customers, paid into the site owner's Efespay account");
    store.command("setup").description("Turn the store on: settings with defaults, a store-manager site role and the publishable data key (safe to repeat)").action(action((ctx) => storeCmd.setup(ctx)));
    store.command("summary").description("Products, stock alerts, orders to fulfil, today's and the last 30 days' sales, and what is left to set up").action(action((ctx) => storeCmd.summary(ctx)));
    store.command("settings").description("Show or change the store settings; flags change one value, --data sends whole groups")
        .option("--data <file>", "settings JSON (any of currency, business, shippingOptions, pickup, tax, checkout, cart, lowStock, productFields, paths, orderEmail, successPath, cancelPath), or - for stdin; each group sent replaces that group")
        .option("--currency <code>", "TRY, USD, EUR or GBP")
        .option("--shipping <minor>", "flat shipping per order, in minor units (kuruş, cents)")
        .option("--free-above <minor>", "free shipping from this subtotal after discount (none removes it)")
        .option("--order-email <email>", "where new-order emails go (none: the team owner)")
        .option("--success-path <path>", "the site page customers return to after paying, e.g. /siparis")
        .option("--cancel-path <path>", "the site page customers return to when they cancel, e.g. /sepet")
        .addHelpText("after", "\nExamples:\n  perafly store settings --shipping 4990 --free-above 100000\n  perafly store settings --data settings.json     { \"tax\": { \"included\": true, \"defaultRateBps\": 2000 }, \"pickup\": { \"enabled\": true, \"name\": \"Shop\" } }")
        .action(action((ctx, opts: any) => storeCmd.settings(ctx, { data: opts.data, currency: opts.currency, shipping: opts.shipping, freeAbove: opts.freeAbove, orderEmail: opts.orderEmail, successPath: opts.successPath, cancelPath: opts.cancelPath })));
    const payments = store.command("payments").description("The site owner's Efespay account");
    payments.command("connect").description("Connect an Efespay secret key, read from stdin or a hidden prompt (never from arguments)")
        .addHelpText("after", "\nPerafly tries the key, sets up the webhook endpoint and the site's return origins at Efespay and keeps the key encrypted.\nExample:\n  printf %s \"$EFESPAY_KEY\" | perafly store payments connect")
        .action(action((ctx) => storeCmd.paymentsConnect(ctx)));
    payments.command("disconnect").description("Remove the webhook endpoint at Efespay and forget the key (asks to confirm)").action(action((ctx) => storeCmd.paymentsDisconnect(ctx, { yes: ctx.flags.yes })));

    const PAGE = (cmd: Command) => cmd.option("--limit <n>", "how many (1–100, default 50)").option("--offset <n>", "skip this many (next page)");
    const products = store.command("products").description("Products with variants, stock and visibility");
    PAGE(products.command("ls").description("List products, newest change first")
        .option("-q, --query <text>", "search in name, SKU, barcode, tags and categories")
        .option("--visibility <values>", "public, hidden, scheduled (comma-separated)")
        .option("--type <values>", "physical, service (comma-separated)")
        .option("--category <ids>", "category ids (cat_…, comma-separated)")
        .option("--tag <tags>", "tags (comma-separated)")
        .addOption(new Option("--stock <level>", "in, low (at or under the threshold) or out").choices(["in", "low", "out"]))
        .option("--on-sale", "only products on sale")
        .option("--featured", "only featured products")
        .option("--ids <ids>", "only these products (prd_…, comma-separated)")
        .addOption(new Option("--sort <order>", "sort order").choices(["updated", "-updated", "created", "-created", "name", "-name", "price", "-price", "stock", "-stock"])))
        .action(action((ctx, opts: any) => storeCmd.productsLs(ctx, { query: opts.query, visibility: opts.visibility, type: opts.type, category: opts.category, tag: opts.tag, stock: opts.stock, onSale: opts.onSale, featured: opts.featured, ids: opts.ids, sort: opts.sort, limit: opts.limit, offset: opts.offset })));
    products.command("get <product>").description("Show a product with its variants (prd_…)").action(action((ctx, id: string) => storeCmd.productsGet(ctx, id)));
    const productWrite = (cmd: Command, create: boolean) => cmd
        .option("--data <file>", "product JSON (name, description, images, optionNames, variants, categoryIds, tags, seo, fields …), or - for stdin")
        .option("--name <name>", "product name")
        .option("--price <minor>", "price in minor units (simple product)")
        .option("--sale-price <minor>", "sale price in minor units, under the price (none removes it)")
        .option("--sku <sku>", "stock keeping unit (none removes it)")
        .addOption(new Option("--visibility <visibility>", "who sees it").choices(["public", "hidden", "scheduled"]))
        .addOption(new Option("--type <type>", "physical ships; service does not").choices(["physical", "service"]))
        .option("--stock <n>", create ? "starting stock (none: not tracked)" : "not accepted here: use perafly store products stock");
    productWrite(products.command("create").description("Add a product; a simple one takes --price, --stock and --sku, one with options sends variants in --data"), true)
        .addHelpText("after", "\nExamples:\n  perafly store products create --name \"Mug\" --price 24900 --stock 10\n  perafly store products create --data product.json\nFlags override the same fields in --data.")
        .action(action((ctx, opts: any) => storeCmd.productsCreate(ctx, opts)));
    productWrite(products.command("update <product>").description("Change a product; only what is sent changes (variants, when sent, is the whole list); stock never changes here"), false)
        .action(action((ctx, id: string, opts: any) => storeCmd.productsUpdate(ctx, id, opts)));
    products.command("rm <product>").description("Delete a product (asks to confirm); past orders keep their copy").action(action((ctx, id: string) => storeCmd.productsRm(ctx, id, { yes: ctx.flags.yes })));
    products.command("duplicate <product>").description("Copy a product as a hidden draft (new slug, no SKU or barcode, stock 0)").action(action((ctx, id: string) => storeCmd.productsDuplicate(ctx, id)));
    products.command("stock <product>").description("Change a variant's stock without racing against orders")
        .option("--variant <id>", "variant (var_…); may be left out for a product with one variant")
        .option("--delta <n>", "add (or with a minus sign remove) this many")
        .option("--set <n>", "write this value (none: stop tracking stock)")
        .option("--expected <n>", "with --set: only if the stock is this now (none: not tracked)")
        .option("--reason <text>", "why (kept in the history)")
        .addHelpText("after", "\nExamples:\n  perafly store products stock prd_… --delta 5\n  perafly store products stock prd_… --variant var_… --set 0 --expected 3")
        .action(action((ctx, id: string, opts: any) => storeCmd.productsStock(ctx, id, { variant: opts.variant, delta: opts.delta, set: opts.set, expected: opts.expected, reason: opts.reason })));
    products.command("import <file>").description("Create or update products from a CSV file (one row per variant; at most 1.5 MB and 2,000 rows)")
        .option("--dry-run", "report what would happen; write nothing")
        .addOption(new Option("--mode <mode>", "upsert (default) or create").choices(["upsert", "create"]))
        .addHelpText("after", "\nIf any row has a problem the result is still printed (rows, created, updated, skipped, errors), and the command\nexits 2 with the error code import_rows_invalid, with --dry-run too. Without --dry-run the rows without problems\nare written. A clean import exits 0.\nExamples:\n  perafly store products import products.csv --dry-run && perafly store products import products.csv")
        .action(action((ctx, file: string, opts: any) => storeCmd.productsImport(ctx, file, { dryRun: opts.dryRun, mode: opts.mode })));
    products.command("export").description("Products as CSV in the import format")
        .option("--out <file>", "write to this file (default: stdout)")
        .option("--ids <ids>", "only these products (prd_…, comma-separated)")
        .option("-q, --query <text>", "search").option("--visibility <values>").option("--type <values>").option("--category <ids>").option("--tag <tags>")
        .addOption(new Option("--stock <level>", "in, low or out").choices(["in", "low", "out"]))
        .option("--on-sale", "only products on sale").option("--no-on-sale", "only products not on sale")
        .option("--featured", "only featured products").option("--no-featured", "only products that are not featured")
        .action(action((ctx, opts: any) => storeCmd.productsExport(ctx, { out: opts.out, ids: opts.ids, query: opts.query, visibility: opts.visibility, type: opts.type, category: opts.category, tag: opts.tag, stock: opts.stock, onSale: opts.onSale, featured: opts.featured })));
    products.command("bulk <action> <product...>").description("One change to up to 100 products: delete (asks to confirm), set-visibility, set-featured, add-tags, remove-tags, add-categories, remove-categories")
        .addOption(new Option("--visibility <visibility>", "with set-visibility").choices(["public", "hidden"]))
        .option("--featured", "with set-featured: feature them").option("--no-featured", "with set-featured: stop featuring them")
        .option("--tags <tags>", "with add-tags, remove-tags: tags, comma-separated (1–50)")
        .option("--categories <ids>", "with add-categories, remove-categories: category ids (cat_…, comma-separated, 1–20)")
        .addHelpText("after", "\nEach product reports its own result (not_found, store_conflict); the others are still changed.\nExamples:\n  perafly store products bulk set-visibility prd_1 prd_2 --visibility hidden\n  perafly store products bulk add-tags prd_1 prd_2 --tags summer,sale\n  perafly store products bulk delete prd_1 prd_2 --yes")
        .action(action((ctx, act: string, ids: string[], opts: any) => storeCmd.productsBulk(ctx, act, ids, { visibility: opts.visibility, featured: opts.featured, tags: opts.tags, categories: opts.categories, yes: ctx.flags.yes })));

    const categories = store.command("categories").description("Product categories (a tree of at most three levels)");
    categories.command("ls").description("List categories with their product counts").action(action((ctx) => storeCmd.categoriesLs(ctx)));
    const categoryWrite = (cmd: Command) => cmd
        .option("--data <file>", "category JSON (name, slug, parentId, position, description, image, seo), or - for stdin")
        .option("--name <name>", "category name").option("--slug <slug>", "address part, e.g. mugs")
        .option("--parent <id>", "parent category (cat_…; none: top level)").option("--position <n>", "order among its siblings")
        .option("--description <text>", "description (none removes it)");
    categoryWrite(categories.command("create").description("Add a category")).action(action((ctx, opts: any) => storeCmd.categoriesCreate(ctx, opts)));
    categoryWrite(categories.command("update <category>").description("Rename, move or reorder a category (cat_…)")).action(action((ctx, id: string, opts: any) => storeCmd.categoriesUpdate(ctx, id, opts)));
    categories.command("rm <category>").description("Delete a category (asks to confirm); its subcategories move up one level").action(action((ctx, id: string) => storeCmd.categoriesRm(ctx, id, { yes: ctx.flags.yes })));
    store.command("tags").description("Product tags in use, with how many products carry each").action(action((ctx) => storeCmd.tags(ctx)));

    const discounts = store.command("discounts").description("Discount codes and automatic discounts (one applies per order: the one that saves most)");
    PAGE(discounts.command("ls").description("List discounts")
        .option("-q, --query <text>", "search in name and code")
        .addOption(new Option("--status <status>", "only this status").choices(["active", "scheduled", "inactive"]))
        .option("--automatic", "only automatic discounts").option("--no-automatic", "only discounts with a code"))
        .action(action((ctx, opts: any) => storeCmd.discountsLs(ctx, { query: opts.query, status: opts.status, automatic: opts.automatic, limit: opts.limit, offset: opts.offset })));
    discounts.command("get <discount>").description("Show a discount (dsc_…)").action(action((ctx, id: string) => storeCmd.discountsGet(ctx, id)));
    const discountWrite = (cmd: Command) => cmd
        .option("--data <file>", "discount JSON (name, code, automatic, kind, value, scope, minSubtotalMinor, usageLimit, oncePerCustomer, startsAt, endsAt, enabled), or - for stdin")
        .option("--name <name>", "name shown to people").option("--code <code>", "what the customer types (none: automatic)").option("--automatic", "applies without a code")
        .option("--percent <n>", "percentage off (1–100)").option("--amount <minor>", "amount off in minor units").option("--free-shipping", "free shipping")
        .option("--min-subtotal <minor>", "minimum subtotal in minor units (none removes it)").option("--usage-limit <n>", "how many times it can be used (none: no limit)")
        .option("--starts-at <iso>", "start time (none: now)").option("--ends-at <iso>", "end time (none: no end)")
        .addOption(new Option("--enabled <on|off>", "turn it on or off").choices(["on", "off"]));
    discountWrite(discounts.command("create").description("Add a discount"))
        .addHelpText("after", "\nExamples:\n  perafly store discounts create --name \"Welcome\" --code WELCOME10 --percent 10\n  perafly store discounts create --name \"Free shipping\" --automatic --free-shipping --min-subtotal 50000")
        .action(action((ctx, opts: any) => storeCmd.discountsCreate(ctx, opts)));
    discountWrite(discounts.command("update <discount>").description("Change a discount; only what is sent changes")).action(action((ctx, id: string, opts: any) => storeCmd.discountsUpdate(ctx, id, opts)));
    discounts.command("rm <discount>").description("Delete a discount (asks to confirm); orders that used it keep their totals").action(action((ctx, id: string) => storeCmd.discountsRm(ctx, id, { yes: ctx.flags.yes })));

    const customers = store.command("customers").description("Customers who placed a paid order");
    PAGE(customers.command("ls").description("List customers with order count and spend")
        .option("-q, --query <text>", "name, email or phone").option("--marketing", "only customers who accept marketing email")
        .addOption(new Option("--sort <order>", "sort order").choices(["-lastOrder", "lastOrder", "-spent", "spent", "name", "-name"])))
        .action(action((ctx, opts: any) => storeCmd.customersLs(ctx, { query: opts.query, marketing: opts.marketing, sort: opts.sort, limit: opts.limit, offset: opts.offset })));
    customers.command("get <customer>").description("Show a customer (cus_…)").action(action((ctx, id: string) => storeCmd.customersGet(ctx, id)));
    customers.command("update <customer>").description("Change a customer's name, phone, note, tags or marketing consent")
        .option("--data <file>", "JSON { name, phone, note, tags, acceptsMarketing }, or - for stdin")
        .option("--name <name>").option("--phone <phone>", "none removes it").option("--note <text>", "none removes it").option("--tags <tags>", "the whole tag list, comma-separated")
        .addOption(new Option("--marketing <on|off>", "accepts marketing email").choices(["on", "off"]))
        .action(action((ctx, id: string, opts: any) => storeCmd.customersUpdate(ctx, id, { data: opts.data, name: opts.name, phone: opts.phone, note: opts.note, tags: opts.tags, marketing: opts.marketing })));

    const orders = store.command("orders").description("Orders: paid ones by default; unpaid under --view pending");
    PAGE(orders.command("ls").description("List orders, newest first")
        .option("-q, --query <text>", "order number, customer name or email")
        .addOption(new Option("--view <view>", "tab: all (paid), unfulfilled, fulfilled, cancelled, pending (awaiting payment), abandoned").choices(["all", "unfulfilled", "fulfilled", "cancelled", "pending", "abandoned"]))
        .option("--status <values>", "pending_payment, paid, fulfilled, cancelled, expired, refunded (comma-separated)")
        .option("--payment-status <values>", "pending, paid, partially_refunded, refunded (comma-separated)")
        .option("--fulfillment-status <values>", "unfulfilled, partial, fulfilled (comma-separated)")
        .addOption(new Option("--method <method>", "delivery method").choices(["shipping", "pickup"]))
        .option("--product <id>", "orders with this product (prd_…)").option("--customer <id>", "customer id (cus_…) or email")
        .option("--from <iso>", "created at or after").option("--to <iso>", "created before").option("--attention", "only orders that need attention")
        .addOption(new Option("--sort <order>", "sort order").choices(["created", "-created", "total", "-total", "number", "-number"])))
        .action(action((ctx, opts: any) => storeCmd.ordersLs(ctx, { query: opts.query, view: opts.view, status: opts.status, paymentStatus: opts.paymentStatus, fulfillmentStatus: opts.fulfillmentStatus, method: opts.method, product: opts.product, customer: opts.customer, from: opts.from, to: opts.to, attention: opts.attention, sort: opts.sort, limit: opts.limit, offset: opts.offset })));
    orders.command("get <order>").description("Show an order: customer, address, lines, fulfilments, refunds (ord_… or rec_…)").action(action((ctx, id: string) => storeCmd.ordersGet(ctx, id)));
    const fulfillOptions = (cmd: Command) => cmd
        .option("--line <id=qty>", "ship only this many of a line, e.g. l1=2 (line ids l1, l2, … are in orders get); repeatable (default: everything that is left)", collect, [])
        .option("--carrier <name>", "the shipping company")
        .option("--tracking-number <number>", "the tracking number")
        .option("--tracking-url <url>", "the tracking page (https)")
        .option("--no-notify", "do not email the customer")
        .action(action((ctx, order: string, opts: any) => storeCmd.fulfill(ctx, order, { line: opts.line, carrier: opts.carrier, trackingNumber: opts.trackingNumber, trackingUrl: opts.trackingUrl, notify: opts.notify })));
    fulfillOptions(orders.command("fulfill <order>").description("Ship a paid order, or some of its lines, and email the customer the tracking details"));
    fulfillOptions(store.command("fulfill <order>").description("Same as perafly store orders fulfill (ord_… or rec_…)"));
    orders.command("cancel <order>").description("Cancel an order (asks to confirm). A paid one is refunded in full first: a person's job with a full sign-in")
        .option("--reason <text>", "why (at most 500 characters)").option("--no-restock", "do not put the items back in stock").option("--no-notify", "do not email the customer")
        .action(action((ctx, order: string, opts: any) => storeCmd.ordersCancel(ctx, order, { reason: opts.reason, restock: opts.restock, notify: opts.notify, yes: ctx.flags.yes })));
    orders.command("refund <order>").description("Refund a paid order in full or in part to the customer's card (asks to confirm; a person's job with a full sign-in)")
        .option("--amount <minor>", "amount in minor units (default: everything that is left)")
        .option("--reason <text>", "why (at most 500 characters)")
        .option("--restock <id=qty>", "put this many of a line back in stock, e.g. l1=1 (line ids are in orders get); repeatable", collect, [])
        .option("--no-notify", "do not email the customer")
        .addHelpText("after", "\nThe refund goes through the site owner's Efespay account and stays pending until Efespay confirms it.\nExample:\n  perafly store orders refund ord_… --amount 4990 --reason \"Damaged\" --yes")
        .action(action((ctx, order: string, opts: any) => storeCmd.ordersRefund(ctx, order, { amount: opts.amount, reason: opts.reason, restock: opts.restock, notify: opts.notify, yes: ctx.flags.yes })));
    orders.command("note <order> <text...>").description("Add an internal note to the order's timeline (the customer never sees it)")
        .action(action((ctx, order: string, text: string[]) => storeCmd.ordersNote(ctx, order, text)));
    orders.command("export").description("Orders as CSV, one row per line item (carries customer details)")
        .option("--out <file>", "write to this file (default: stdout)")
        .option("--ids <ids>", "only these orders (comma-separated)")
        .option("--view <view>", "a tab of perafly store orders ls").option("--from <iso>", "created at or after").option("--to <iso>", "created before")
        .action(action((ctx, opts: any) => storeCmd.ordersExport(ctx, { out: opts.out, ids: opts.ids, view: opts.view, from: opts.from, to: opts.to })));

    const extensions = program.command("extensions").description("Extensions of the project: change hooks, product feed, order report, site assistant");
    extensions.command("ls").description("Extensions the project can connect, and which are connected").action(action((ctx) => extensionsCmd.ls(ctx)));
    extensions.command("get <extension>").description("What an extension does, its settings and, when connected, its state").action(action((ctx, slug: string) => extensionsCmd.get(ctx, slug)));
    extensions.command("connect <extension>").description("Connect an extension or change its settings (a person's job with a full sign-in)")
        .option("--set <name=value>", "a setting; repeatable (multiselect: comma-separated values)", collect, [])
        .option("--data <file>", "settings JSON { name: value }, or - for stdin")
        .option("--show-secret", "with --json: also write a new signing secret to stderr (it is never in the JSON)")
        .addHelpText("after", "\nA signing secret (webhooks) is shown once, on stderr; it cannot be read again.\nExample:\n  perafly extensions connect webhooks --set url=https://example.com/hook --set events=order.paid,order.fulfilled")
        .action(action((ctx, slug: string, opts: any) => extensionsCmd.connect(ctx, slug, { set: opts.set, data: opts.data, showSecret: opts.showSecret })));
    extensions.command("disconnect <extension>").description("Disconnect an extension (asks to confirm); its secret and connections are removed")
        .action(action((ctx, slug: string) => extensionsCmd.disconnect(ctx, slug, { yes: ctx.flags.yes })));
    extensions.command("action <extension> <action>").description("Run an action: test (a test delivery) or rotate-secret (asks to confirm; the new secret is shown once)")
        .option("--show-secret", "with --json: also write a new signing secret to stderr")
        .action(action((ctx, slug: string, name: string, opts: any) => extensionsCmd.action(ctx, slug, name, { showSecret: opts.showSecret, yes: ctx.flags.yes })));
    extensions.command("deliveries <extension>").description("Recent deliveries of an extension that sends events, newest first (kept for 30 days)")
        .option("--limit <n>", "how many (1–100, default 50)").option("--offset <n>", "skip this many (next page, at most 5000)")
        .addHelpText("after", "\nThe human output ends with the total and the next --offset. --json prints the API page as is: { data, total, limit, offset }.")
        .action(action((ctx, slug: string, opts: any) => extensionsCmd.deliveries(ctx, slug, { limit: opts.limit, offset: opts.offset })));

    const envGroup = program.command("env").description("Environment variables of the project; changes apply from the next version");
    envGroup.command("ls").description("List variables (sensitive values are never shown)").action(action((ctx) => envCmd.ls(ctx)));
    envGroup.command("set <name>").description("Add or change a variable; the value is read from stdin or a hidden prompt, never from arguments")
        .option("--plain", "not sensitive: the value stays visible to the team")
        .action(action((ctx, name: string, opts: any) => envCmd.set(ctx, name, { plain: opts.plain })));
    envGroup.command("rm <name>").description("Remove a variable (asks to confirm)").action(action((ctx, name: string) => envCmd.rm(ctx, name, { yes: ctx.flags.yes })));

    const storage = program.command("storage").description("Project storage: files under public/ (served at /_files/) and private/");
    storage.command("ls [prefix]").description("List folders and files under a prefix").option("--limit <n>", "files per page (1–1000)").option("--cursor <cursor>", "next page")
        .action(action((ctx, prefix: string | undefined, opts: any) => storageCmd.ls(ctx, prefix, { limit: opts.limit, cursor: opts.cursor })));
    storage.command("put <file> <path>").description("Upload a file (a path ending in / keeps the file name)").option("--content-type <type>", "for extensions Perafly doesn't know")
        .action(action((ctx, file: string, path: string, opts: any) => storageCmd.put(ctx, file, path, { contentType: opts.contentType })));
    storage.command("get <path> [file]").description("Download a file (to the file name here, a folder, or - for stdout)")
        .action(action((ctx, path: string, file: string | undefined) => storageCmd.get(ctx, path, file)));
    storage.command("mv <from> <to>").description("Move or rename a file, or a folder when <from> ends with /").option("--overwrite", "replace files that already exist")
        .action(action((ctx, from: string, to: string, opts: any) => storageCmd.mv(ctx, from, to, { overwrite: opts.overwrite })));
    storage.command("rm <path>").description("Delete a file, or a folder when the path ends with / (asks to confirm)").action(action((ctx, path: string) => storageCmd.rm(ctx, path, { yes: ctx.flags.yes })));
    storage.command("sync <dir> <prefix>").description("Upload files that are missing or differ in size under a prefix; deletes nothing").option("--dry-run", "show what would be uploaded")
        .action(action((ctx, dir: string, prefix: string, opts: any) => storageCmd.sync(ctx, dir, prefix, { dryRun: opts.dryRun })));

    const sftp = program.command("sftp").description("SFTP accounts for project storage (paid plans; a person's sign-in)");
    sftp.command("ls").description("Accounts, the server to connect to and whether the plan includes SFTP").action(action((ctx) => sftpCmd.ls(ctx)));
    sftp.command("add <label>").description("Open an account with an SSH public key or a generated password (shown once)")
        .option("--key <file>", "SSH public key file (.pub)")
        .option("--password", "generate a password (pfs_…) instead")
        .option("--readonly", "read and list only")
        .option("--folder <folder>", "read and write only this folder, e.g. public/uploads")
        .option("--ip <cidr>", "allow sign-in only from this address range; repeatable", collect, [])
        .option("--expires <date>", "ISO date when the account stops working")
        .action(action((ctx, label: string, opts: any) => sftpCmd.add(ctx, label, { key: opts.key, password: opts.password, readonly: opts.readonly, folder: opts.folder, ip: opts.ip, expires: opts.expires })));
    sftp.command("rm <account>").description("Revoke an account (sfa_… or its label; asks to confirm)").action(action((ctx, who: string) => sftpCmd.rm(ctx, who, { yes: ctx.flags.yes })));

    // Faz 10: Git ve CI (backend docs/API.md §21)
    const gitGroup = program.command("git").description("Git: GitHub connection, direct push remote, builds (status when no subcommand)")
        .action(action((ctx) => gitCmd.status(ctx)));
    gitGroup.command("status").description("GitHub connection, production branch, automatic deploys, push URL and the last 5 builds").action(action((ctx) => gitCmd.status(ctx)));
    gitGroup.command("remote").description("Add the project's push URL as a remote of this repository and let Git ask perafly for the key (never touches origin)")
        .option("--name <name>", "remote name", "perafly")
        .action(action((ctx, opts: any) => gitCmd.remote(ctx, { name: opts.name })));
    // Git'in kimlik yardımcısı: hata atmaz, çıkış hep 0 (Git sıradaki yolu dener); stdout'a yalnız yanıt satırları
    gitGroup.command("credential [operation]").description("Git credential helper (get, store, erase); Git runs it after perafly git remote")
        .action(async (operation: string | undefined, _opts: unknown, cmd: Command) => {
            try {
                const ctx = await Context.create(cmd.optsWithGlobals() as GlobalFlags, deps);
                await gitCredential.credentialHelper(ctx, operation);
            } catch (error) {
                (deps.stderr ?? process.stderr).write(`perafly: ${redact(error instanceof Error ? error.message : String(error))}\n`);
            }
        });
    gitGroup.command("set").description("Connect a GitHub repository or change the production branch and automatic deploys")
        .option("--production-branch <branch>", "branch that publishes to live")
        .addOption(new Option("--auto-production <on|off>", "publish the production branch to live automatically (turning on needs versions.promote)").choices(["on", "off"]))
        .addOption(new Option("--auto-previews <on|off>", "build other branches as branch previews").choices(["on", "off"]))
        .option("--repository <owner/name>", "GitHub repository from the team's installations")
        .option("--installation <id>", "with --repository: the GitHub installation to look in (default: all of the team's)")
        .addOption(new Option("--sync <on|off>", "write each publish to the repository as a commit (live → production branch)").choices(["on", "off"]))
        .addOption(new Option("--sync-previews <on|off>", "also write versions that did not go live, to the preview branch").choices(["on", "off"]))
        .option("--preview-branch <branch>", "branch for versions that did not go live (default: preview)")
        .action(action((ctx, opts: any) => gitCmd.set(ctx, { productionBranch: opts.productionBranch, autoProduction: opts.autoProduction, autoPreviews: opts.autoPreviews, repository: opts.repository, installation: opts.installation, sync: opts.sync, syncPreviews: opts.syncPreviews, previewBranch: opts.previewBranch })));
    gitGroup.command("create").description("Create an empty GitHub repository for the project, connect it and write each publish to it")
        .option("--name <repo>", "repository name (default: the project name)")
        .option("--public", "create a public repository (default: private)")
        .option("--installation <id>", "the GitHub installation (account) to create it in; needed when the team has several")
        .option("--no-sync", "connect only; don't write publishes to it")
        .action(action((ctx, opts: any) => gitCmd.create(ctx, { name: opts.name, public: opts.public, installation: opts.installation, sync: opts.sync })));
    gitGroup.command("sync").description("Write the live version to the production branch now")
        .option("--wait", "wait up to 60 seconds for the commit (exit 1 if it fails)")
        .action(action((ctx, opts: any) => gitCmd.sync(ctx, { wait: opts.wait })));
    gitGroup.command("disconnect").description("Disconnect the GitHub repository (asks to confirm); versions and branch previews stay").action(action((ctx) => gitCmd.disconnect(ctx, { yes: ctx.flags.yes })));
    gitGroup.command("builds").description("The last 50 Git builds")
        .addOption(new Option("--status <status>", "only this status").choices(["queued", "running", "succeeded", "failed", "superseded", "awaiting_approval", "canceled"]))
        .action(action((ctx, opts: any) => gitCmd.builds(ctx, { status: opts.status })));
    gitGroup.command("approve <build>").description("Build a pull request from a fork (gbd_…); its code gets the project's environment variables (asks to confirm)")
        .action(action((ctx, build: string) => gitCmd.approve(ctx, build, { yes: ctx.flags.yes })));
    program.command("branches").description("Branch preview addresses and the version each one serves").action(action((ctx) => gitCmd.branches(ctx)));

    // Faz 11: yardımcılar (backend docs/API.md §15.3, §22.4)
    program.command("api <method> <path>").description("Raw request to the public API with this CLI's sign-in: GET, POST, PUT, PATCH or DELETE /v1/… (DELETE asks to confirm)")
        .option("-d, --data <json>", "JSON body: the value, @file or - for stdin")
        .option("-i, --include", "print the HTTP status and response headers to stderr")
        .addHelpText("after", "\nThe output is the response body (pretty JSON; one line with --json). The path stays on the configured API: full URLs are refused.\nExamples:\n  perafly api GET /v1/me\n  perafly api GET '/projects?q=site'\n  perafly api PATCH /v1/projects/my-site --data '{\"title\":\"My site\"}'")
        .action(action((ctx, method: string, path: string, opts: any) => apiCmd.api(ctx, method, path, { data: opts.data, include: opts.include })));
    program.command("inspect <address>").description("Which project and version a Perafly address belongs to (live, version, branch preview, custom domain, storage file)")
        .action(action((ctx, address: string) => inspectCmd.inspect(ctx, address)));
    program.command("docs <query...>").description("Search the Perafly docs (no sign-in needed)")
        .addOption(new Option("--lang <lang>", "en or tr (default: the system language, else en)").choices(["en", "tr"]))
        .option("--limit <n>", "how many results (1–20, default 8)")
        .action(action((ctx, words: string[], opts: any) => docsCmd.docs(ctx, words, { lang: opts.lang, limit: opts.limit })));
    // Yapılandırma okunamasa da rapor yazılsın: bağlamı doctor kendisi kurar
    program.command("doctor").description("Check this computer's setup: Node.js, API, sign-in, project link, perafly.jsonc, Git remote, agent clients")
        .action(async (_opts: unknown, cmd: Command) => {
            try {
                await doctorCmd.doctor(cmd.optsWithGlobals() as GlobalFlags, deps);
            } catch (error) {
                fail(error);
            }
        });

    // Çıplak `perafly` = status
    program.action(action((ctx) => project.status(ctx)));

    try {
        await program.parseAsync(["node", "perafly", ...argv]);
    } catch (error) {
        if (error instanceof CommanderError) {
            if (error.code === "commander.helpDisplayed" || error.code === "commander.version" || error.code === "commander.help") return 0;
            // Commander iletisini zaten yazdı; JSON kipinde hata nesnesi de verilir
            if (jsonRequested) fail(new CliError("validation_error", error.message.replace(/^error:\s*/i, ""), { exitCode: 2 }));
            return 2;
        }
        fail(error);
    }
    return exitCode;
};

/** Tek dosya ikilide (scripts/build-binary.mjs, Node SEA) derlemede `true`; npm paketinde tanımsız */
declare const __PERAFLY_BINARY__: boolean | undefined;
const isBinary = typeof __PERAFLY_BINARY__ === "boolean" && __PERAFLY_BINARY__;

/* Doğrudan çalıştırıldıysa (dist/cli.js) ya da ikiliyse (giriş her zaman bu dosyadır) */
const isMain = (() => {
    if (isBinary) return true;
    try {
        const self = new URL(import.meta.url).pathname;
        const entry = process.argv[1] ? new URL(`file://${process.argv[1]}`).pathname : "";
        return entry === self || /(^|[\\/])(perafly|pf|cli\.js)$/.test(process.argv[1] ?? "");
    } catch {
        return false;
    }
})();

if (isMain && !process.env.VITEST) {
    // İkilide `argv[1]` ham `argv[0]`'dır; Git kimlik yardımcısı mutlak yol yazsın (src/binary.ts)
    if (isBinary) {
        process.argv[1] = binaryEntryPath({
            argv1: process.argv[1], execPath: process.execPath, pathEnv: process.env.PATH, platform: process.platform, cwd: process.cwd(),
            realpath: (p) => {
                try {
                    return realpathSync(p);
                } catch {
                    return null;
                }
            }
        });
    }
    const ac = new AbortController();
    process.on("SIGINT", () => {
        ac.abort();
        process.exit(130);
    });
    run(process.argv.slice(2)).then((code) => process.exit(code));
}
