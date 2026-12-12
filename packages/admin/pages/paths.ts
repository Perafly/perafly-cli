/*
 * Bu sitede hangi adrese sayfa kurulabilir: kural ../core/paths.ts'te, sitenin rotaları `@site/config`'tedir
 * (`PATH_RULES`).
 */
import { PATH_RULES } from "@site/config";
import { isBuiltinIn, pathProblemIn } from "../core/paths";
import { UI_LANG } from "../i18n";

export const isBuiltinPath = (path: string): boolean => isBuiltinIn(PATH_RULES, path);

/** `path` yeni bir sayfaya verilebilir mi: verilemiyorsa nedeni (arayüzün dilinde), verilebiliyorsa `null` */
export const pathProblem = (path: string | null): string | null => pathProblemIn(PATH_RULES, path, UI_LANG);
