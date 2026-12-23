/**
 * Site şablonları (README §2.12): `perafly templates` listeler, `perafly init --template <ad>` kopyalar.
 * Yük npm paketindedir (`dist/templates.json`); ağ yok, şablondan hiçbir şey çalıştırılmaz.
 */
import { CliError } from "../errors.js";
import type { Context } from "../context.js";
import { table } from "../output/index.js";
import { copyTemplate, type CopyResult } from "./copy.js";
import { loadPayload } from "./payload.js";
import { findTemplate, TEMPLATES, type NextStep, type TemplateInfo } from "./registry.js";

export { TEMPLATES, findTemplate } from "./registry.js";
export type { NextStep, TemplateInfo } from "./registry.js";

export const templatesLs = async (ctx: Context) => {
    const data = TEMPLATES.map((t) => ({ name: t.name, description: t.description }));
    ctx.output.success(data, () =>
        `${table(TEMPLATES.map((t) => [t.name, t.description.en]), ["NAME", "DESCRIPTION"])}\n\nStart one: perafly init --template <name> [--cwd <dir>]`
    );
};

/** Adı doğrular; bilinmeyen ad yerel `validation_error` (çıkış 2), ağdan ve diskten önce */
export const resolveTemplate = (name: string): TemplateInfo => {
    const found = findTemplate(name);
    if (!found) {
        throw new CliError("validation_error", `Unknown template ${JSON.stringify(name).slice(0, 60)}. Templates: ${TEMPLATES.map((t) => t.name).join(", ")}.`, {
            exitCode: 2,
            suggestions: TEMPLATES.map((t) => t.name),
            recovery: "perafly templates"
        });
    }
    return found;
};

/** Şablonu `root`'a kopyalar */
export const writeTemplate = async (root: string, template: TemplateInfo, opts: { force?: boolean }): Promise<CopyResult> => {
    const payload = await loadPayload();
    const files = payload.templates[template.name];
    if (!files) throw new CliError("invalid_install", `The ${template.name} template is missing from this perafly package. Reinstall perafly.`, { exitCode: 1, recovery: "npm install -g perafly" });
    return copyTemplate(root, files, opts);
};

export const nextSteps = (template: TemplateInfo, opts: { linked: boolean }): NextStep[] => template.next(opts);
