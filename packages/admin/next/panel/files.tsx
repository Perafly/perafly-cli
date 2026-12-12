import type { Metadata } from "next";
import { Link } from "../../editor/shell/Link";
import type { CSSProperties } from "react";
import { canMedia, isPeraflyError, type PeraflyClient, type StoragePage } from "@perafly/site";
import { Icon } from "../../editor/icons";
import { LinkButton } from "../../editor/shell/ui";
import { NoAccess } from "../../panel/components/NoAccess";
import { FileGrid, type FileItem, type FolderItem } from "../../panel/files/FileGrid";
import { chainOf, cursorParam, drawable, extensionOf, filesHref, folderName, folderOf, folderParam, formatBytes, prefixOf, treeOf } from "../../panel/files/library";
import { DropZone, FilesUpload, UploadButton } from "../../panel/files/Upload";
import { requireSession } from "../../panel/lib/session";
import { sitePath } from "../../panel/lib/upload";
import { PageHeader } from "../../panel/shell/PageHeader";
import { dateFormat, texts } from "../../i18n";
import "../../panel/styles/files.css";

const T = texts({
    tr: {
        title: "Dosyalar",
        what: "sitenin dosyalarını görebilir",
        permission: "dosyaları görme",
        folders: "Klasörler",
        storage: "Depolama",
        crumbs: "Konum",
        count: (count: number, more: boolean) => `${count}${more ? "+" : ""} dosya`,
        pages: "Sayfalar",
        first: "İlk sayfa",
        more: "Daha fazla",
    },
    en: {
        title: "Files",
        what: "see the site's files",
        permission: "view files",
        folders: "Folders",
        storage: "Storage",
        crumbs: "Breadcrumb",
        count: (count: number, more: boolean) => `${count}${more ? "+" : ""} ${count === 1 && !more ? "file" : "files"}`,
        pages: "Pages",
        first: "First page",
        more: "Load more",
    },
});

export const metadata: Metadata = { title: T.title };

/** Bir sayfada en çok bu kadar dosya; fazlası "Daha fazla" ile */
const PAGE_SIZE = 100;

/** Dosyanın günü, arayüzün saat dilimiyle */
const DAY = dateFormat({ dateStyle: "medium" });

type Query = Readonly<Record<string, string | string[] | undefined>>;

interface Opened {
    folder: string;
    cursor: string | undefined;
    page: StoragePage;
}

/**
 * Adresteki klasörün dosyaları. API klasörü ya da sayfa imini reddederse (adres elle değiştirilmiştir) önce imsiz
 * ilk sayfa, sonra kök açılır; başka her hata hata sayfasına gider.
 */
const open = async (perafly: PeraflyClient, folder: string, cursor: string | undefined): Promise<Opened> => {
    try {
        return { folder, cursor, page: await perafly.media.list({ prefix: prefixOf(folder), limit: PAGE_SIZE, ...(cursor ? { cursor } : {}) }) };
    } catch (error) {
        if (!isPeraflyError(error) || error.status !== 400 || (folder === "" && cursor === undefined)) throw error;
        return cursor !== undefined ? open(perafly, folder, undefined) : open(perafly, "", undefined);
    }
};

/*
 * Sitenin herkese açık dosyaları (`public/…`): panelden yüklenen görseller (`public/uploads/<yıl>/`) ve sitenin oraya
 * konmuş başka dosyaları. Solda klasörler ve depolama göstergesi, sağda açık klasörün ızgarası.
 *
 * Okumak için rolün medyayı okuyabilmesi, yüklemek ve silmek için yazabilmesi gerekir; ikisini de API denetler, sayfa
 * yalnız neyin görüneceğine karar verir. API her listede bir düzey klasör verir (ve yalnız ilk sayfada): sol sütun
 * kökten açık klasöre kadar her düzeyi ayrıca sorar.
 */
export default async function FilesPage({ searchParams }: { searchParams: Promise<Query> }) {
    const { perafly, session } = await requireSession();
    if (!canMedia(session.grants)) return <NoAccess what={T.what} permission={T.permission} />;
    const write = canMedia(session.grants, true);
    const query = await searchParams;
    const { folder, cursor, page } = await open(perafly, folderParam(query.folder), cursorParam(query.cursor));
    const chain = chainOf(folder);
    const levels = await Promise.all(
        chain.map(async (level) => (level === folder && cursor === undefined ? page : await perafly.media.list({ prefix: prefixOf(level), limit: 1 })).folders.map(folderOf))
    );
    const tree = treeOf(chain, levels);
    const subfolders: FolderItem[] = cursor === undefined ? (levels[levels.length - 1] ?? []).map((sub) => ({ folder: sub, name: folderName(sub), href: filesHref(sub) })) : [];
    const files: FileItem[] = page.data.map((object) => {
        const name = object.path.slice(object.path.lastIndexOf("/") + 1);
        const address = sitePath(object.path);
        return {
            path: object.path,
            name,
            image: drawable(object.contentType),
            extension: extensionOf(name),
            contentType: object.contentType,
            size: formatBytes(object.size),
            date: DAY.format(new Date(object.updatedAt)),
            src: object.url ?? address,
            address,
        };
    });
    const { bytes, limit } = page.usage;

    return (
        // Klasör değişince yüklemenin durumu ve açık pencereler sıfırlanır
        <FilesUpload key={folder} folder={folder} enabled={write}>
            <PageHeader title={T.title} actions={write ? <UploadButton /> : undefined} />
            <div className="pff-layout">
                <aside className="pff-side">
                    <nav aria-label={T.folders} className="pff-tree">
                        <ul>
                            {tree.map((row) => (
                                <li key={row.folder || "/"}>
                                    <Link
                                        href={filesHref(row.folder)}
                                        className={row.folder === folder ? "pff-tree-item is-current" : "pff-tree-item"}
                                        aria-current={row.folder === folder ? "page" : undefined}
                                        style={{ "--pff-depth": row.depth } as CSSProperties}
                                    >
                                        <Icon name="folder" size={16} />
                                        <span className="pff-tree-name">{row.name}</span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </nav>
                    <div className="pff-meter">
                        <p className="pff-meter-label" id="pff-meter-label">
                            {T.storage}
                        </p>
                        <p className="pff-meter-value">{limit === null ? formatBytes(bytes) : `${formatBytes(bytes)} / ${formatBytes(limit)}`}</p>
                        {limit !== null && limit > 0 ? (
                            <div
                                className="pff-meter-bar"
                                role="meter"
                                aria-labelledby="pff-meter-label"
                                aria-valuemin={0}
                                aria-valuemax={limit}
                                aria-valuenow={Math.min(bytes, limit)}
                                aria-valuetext={`${formatBytes(bytes)} / ${formatBytes(limit)}`}
                            >
                                <span style={{ width: `${Math.min(100, (bytes / limit) * 100)}%` }} />
                            </div>
                        ) : null}
                    </div>
                </aside>
                <DropZone
                    head={
                        <div className="pff-bar">
                            <nav aria-label={T.crumbs} className="pff-crumbs">
                                <ol>
                                    {chain.map((level, index) => (
                                        <li key={level || "/"}>
                                            {index < chain.length - 1 || cursor !== undefined ? (
                                                <Link href={filesHref(level)}>{folderName(level)}</Link>
                                            ) : (
                                                <span aria-current="page">{folderName(level)}</span>
                                            )}
                                        </li>
                                    ))}
                                </ol>
                            </nav>
                            <p className="pff-count">{T.count(files.length, Boolean(page.nextCursor))}</p>
                        </div>
                    }
                >
                    <FileGrid folders={subfolders} files={files} write={write} />
                    {page.nextCursor || cursor !== undefined ? (
                        <nav aria-label={T.pages} className="pff-pages">
                            {cursor !== undefined ? (
                                <LinkButton variant="ghost" upper href={filesHref(folder)}>
                                    {T.first}
                                </LinkButton>
                            ) : null}
                            {page.nextCursor ? (
                                <LinkButton variant="outline" upper href={filesHref(folder, page.nextCursor)}>
                                    {T.more}
                                </LinkButton>
                            ) : null}
                        </nav>
                    ) : null}
                </DropZone>
            </div>
        </FilesUpload>
    );
}
