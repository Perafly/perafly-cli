/**
 * Şablon dosyalarını hedef klasöre yazar. Kurallar:
 *
 *  - yalnız hedef klasörün içine yazar; her yol `safeTemplatePath` ile yeniden denetlenir, kökten çıkan yol yazılmaz
 *  - bağlantı (symlink) izlenmez ve oluşturulmaz: yolda ya da hedefte bağlantı varsa `--force` ile bile durur; klasörler
 *    tek tek ve özyinelemesiz açılır, yeni dosya `O_EXCL` ile, üzerine yazılan dosya `O_NOFOLLOW` ile açılır
 *  - önce bütün yollar denetlenir, sonra yazılır: var olan dosya `--force` olmadan hiçbir şey yazdırmaz
 *  - çalıştırılabilir bit bırakılmaz: her dosya 0644 olur (üzerine yazılanlar da)
 */
import { constants } from "node:fs";
import { lstat, mkdir, open, realpath } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { CliError } from "../errors.js";
import { safeTemplatePath, type TemplateFile } from "./payload.js";

const FILE_MODE = 0o644;
const O_NOFOLLOW = constants.O_NOFOLLOW ?? 0;

const lstatOrNull = (path: string) => lstat(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
});

const unsafe = (path: string, why: string) =>
    new CliError("template_unsafe_target", `Refusing to write ${path}: ${why}. Nothing was written.`, { exitCode: 30, details: { path } });

/** `target` kökün içinde mi (kökün kendisi değil); güvenli parçalardan kurulan yol için ikinci bir denetim */
const inside = (root: string, target: string) => {
    const rel = relative(root, target);
    return !!rel && !isAbsolute(rel) && !rel.split(sep).includes("..");
};

export interface CopyResult {
    root: string;
    /** Yazılan dosyalar, köke göre, `/` ayraçlı */
    written: string[];
    /** `--force` ile üzerine yazılanlar (written'ın alt kümesi) */
    overwritten: string[];
}

/**
 * Hedef kökü hazırlar: yoksa açar (kökün kendisi), bağlantıysa gerçek yolunu alır (kullanıcının seçtiği klasör).
 * Kök bir klasör değilse durur.
 */
const prepareRoot = async (rootInput: string): Promise<string> => {
    const abs = resolve(rootInput);
    await mkdir(abs, { recursive: true });
    const root = await realpath(abs);
    const st = await lstat(root);
    if (!st.isDirectory()) throw unsafe(rootInput, "it is not a folder");
    return root;
};

export const copyTemplate = async (rootInput: string, files: readonly TemplateFile[], opts: { force?: boolean } = {}): Promise<CopyResult> => {
    const root = await prepareRoot(rootInput);
    const plan: { rel: string; segments: string[]; target: string; exists: boolean; bytes: Buffer }[] = [];
    const conflicts: string[] = [];
    // 1. Denetim: hiçbir şey yazılmadan bütün yollar
    for (const file of files) {
        const segments = safeTemplatePath(file.path);
        if (!segments) throw unsafe(String(file.path).slice(0, 200), "the path is not a plain relative path inside the folder");
        const rel = segments.join("/");
        const target = join(root, ...segments);
        if (!inside(root, target)) throw unsafe(rel, "the path leaves the folder");
        let cur = root;
        for (const seg of segments.slice(0, -1)) {
            cur = join(cur, seg);
            const st = await lstatOrNull(cur);
            if (!st) break;
            if (st.isSymbolicLink()) throw unsafe(relative(root, cur).split(sep).join("/"), "it is a symbolic link");
            if (!st.isDirectory()) throw unsafe(relative(root, cur).split(sep).join("/"), "a file is in the way of a folder");
        }
        const st = await lstatOrNull(target);
        if (st?.isSymbolicLink()) throw unsafe(rel, "it is a symbolic link");
        if (st && !st.isFile()) throw unsafe(rel, "it is not a regular file");
        if (st && !opts.force) conflicts.push(rel);
        plan.push({ rel, segments, target, exists: !!st, bytes: file.bytes });
    }
    if (conflicts.length) {
        throw new CliError("template_files_exist", `${conflicts.length} file${conflicts.length === 1 ? "" : "s"} of the template already exist${conflicts.length === 1 ? "s" : ""} here (${conflicts.slice(0, 3).join(", ")}${conflicts.length > 3 ? ", …" : ""}). Nothing was written. Use an empty folder (--cwd <dir>), or pass --force to overwrite them.`, {
            exitCode: 30,
            // Üzerine yazmak kişinin kararıdır: çalıştırılabilir sonraki komut önerilmez
            recovery: null,
            details: { files: conflicts.slice(0, 20), count: conflicts.length }
        });
    }
    // 2. Yazım: klasörler tek tek (bağlantı aranır), dosyalar bağlantı izlemeden
    const written: string[] = [];
    const overwritten: string[] = [];
    for (const item of plan) {
        let cur = root;
        for (const seg of item.segments.slice(0, -1)) {
            cur = join(cur, seg);
            const st = await lstatOrNull(cur);
            if (!st) {
                await mkdir(cur).catch((error: NodeJS.ErrnoException) => {
                    if (error.code !== "EEXIST") throw error;
                });
                const again = await lstat(cur);
                if (again.isSymbolicLink() || !again.isDirectory()) throw unsafe(relative(root, cur).split(sep).join("/"), "it changed while writing");
            } else if (st.isSymbolicLink() || !st.isDirectory()) {
                throw unsafe(relative(root, cur).split(sep).join("/"), "it changed while writing");
            }
        }
        const flags = item.exists
            ? constants.O_WRONLY | constants.O_TRUNC | O_NOFOLLOW
            : constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | O_NOFOLLOW;
        if (item.exists) {
            const st = await lstatOrNull(item.target);
            if (!st || st.isSymbolicLink() || !st.isFile()) throw unsafe(item.rel, "it changed while writing");
        }
        const handle = await open(item.target, flags, FILE_MODE).catch((error: NodeJS.ErrnoException) => {
            if (error.code === "EEXIST" || error.code === "ELOOP") throw unsafe(item.rel, "it changed while writing");
            throw error;
        });
        try {
            await handle.chmod(FILE_MODE);
            await handle.writeFile(item.bytes);
        } finally {
            await handle.close();
        }
        written.push(item.rel);
        if (item.exists) overwritten.push(item.rel);
    }
    return { root, written, overwritten };
};
