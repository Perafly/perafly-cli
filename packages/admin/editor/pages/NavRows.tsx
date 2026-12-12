"use client";

/*
 * Sayfalar ekranının satırları: sayfa (bağlantıdır: seçilen sayfa sağda önizlenir), menüdeki bağlantı, açılır menü ve
 * menüde olup sitede olmayan sayfa. Satır kenardan kenara 44 yüksektir; araçları (çark sağda, çöp kutusu solda) üzerine
 * gelince ya da odak satırdayken görünür. Düğmeler ana ögenin içinde olamaz (iç içe etkileşimli öge): kardeştirler ve
 * satırın üstüne yerleşirler.
 *
 * Ana öge sürüklemenin ve klavyeyle taşımanın işleyicilerini taşır (./useNavDrag.ts `bind`); ölçüm işaretleri
 * (`data-pfp-row`, `data-pfp-out`) satırın kendisindedir. Menü değiştirilemiyorsa işleyici yoktur ve tıklanacak bir
 * işi olmayan satırın ana ögesi düz metindir.
 */
import { Link } from "../shell/Link";
import { useId, type ReactNode, type RefObject } from "react";
import type { NavFolder, NavLink } from "../../core/nav";
import type { PageStatus, PageSummary } from "../../pages/types";
import { Icon } from "../icons";
import { Chip, IconButton, cx } from "../shell/ui";
import type { DragView, RowHandlers } from "./useNavDrag";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    draft: "Taslak",
    changed: "Değişiklik var",
    settings: "Sayfa ayarları",
    deletePage: "Sayfayı sil",
    removeHint: ": menüden kaldır",
    missing: "Sitede yok",
    removeFromMenu: "Menüden kaldır",
    editHint: ": düzenle",
    editLink: "Bağlantıyı düzenle",
    renameFolder: "Açılır menüyü yeniden adlandır",
    removeFolder: "Açılır menüyü kaldır",
  },
  en: {
    draft: "Draft",
    changed: "Has changes",
    settings: "Page settings",
    deletePage: "Delete page",
    removeHint: ": remove from menu",
    missing: "Not on site",
    removeFromMenu: "Remove from menu",
    editHint: ": edit",
    editLink: "Edit link",
    renameFolder: "Rename dropdown",
    removeFolder: "Remove dropdown",
  },
});

/** Satırın sağındaki küçük işaret: yalnız ziyaretçinin gördüğünden farklı olan sayfada */
const STATUS_MARK: Partial<Record<PageStatus, string>> = { draft: T.draft, changed: T.changed };

/** Ölçüm işaretleri: `data-pfp-row` ve konumu ya da `data-pfp-out` */
export type RowMarks = Partial<Record<`data-${string}`, string>>;

/** Bütün satırların ortak bilgisi (ekran kurar) */
export interface RowBase {
  marks: RowMarks;
  /** 1: açılır menünün içinde, bir basamak içeride */
  depth: 0 | 1;
  /** Ana ögenin kimliği: klavyeyle taşınınca odak satırla gider */
  focusId: string;
  /** Sürükleme ve Alt+↑/↓; menü değiştirilemiyorsa yok */
  handlers?: RowHandlers;
  /** Taşıma ipucunun kimliği (ekran okuyucu) */
  hintId?: string;
  /** Satır sürükleniyor: yerinde soluk durur */
  dragged: boolean;
}

/** Satırın ana ögesi: adresi varsa bağlantı, işi varsa düğme, yoksa düz metin */
function Main({ href, current, onClick, expanded, controls, handlers, hintId, focusId, children }: { href?: string; current?: boolean; onClick?: (() => void) | null; expanded?: boolean; controls?: string; children: ReactNode } & Pick<RowBase, "handlers" | "hintId" | "focusId">) {
  const common = {
    className: "pfp-row-link",
    "data-pfp-focus": focusId,
    "aria-describedby": handlers ? hintId : undefined,
    "aria-keyshortcuts": handlers ? "Alt+ArrowUp Alt+ArrowDown" : undefined,
    ...handlers,
  };
  if (href) {
    return (
      <Link href={href} draggable={false} aria-current={current ? "page" : undefined} {...common}>
        {children}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-expanded={expanded} aria-controls={controls} {...common}>
        {children}
      </button>
    );
  }
  return <span className="pfp-row-link">{children}</span>;
}

const rowClass = (base: RowBase, ...more: (string | false)[]) => cx("pfp-row", base.depth === 1 && "is-child", base.dragged && "is-dragged", ...more);

/** Sitenin bir sayfası: menüde menü adıyla, dışında kendi adıyla */
export function PageRow({ page, label, href, selected, onSettings, onDelete, ...base }: RowBase & { page: PageSummary; label: string; href: string; selected: boolean; onSettings: () => void; onDelete: (() => void) | null }) {
  const labelId = useId();
  const mark = STATUS_MARK[page.status];
  return (
    <div className={rowClass(base, selected && "is-selected")} {...base.marks}>
      {page.path === "/" ? (
        <span className="pfp-row-home">
          <Icon name="home" size={16} />
        </span>
      ) : null}
      <Main href={href} current={selected} {...base}>
        <Icon name="page" size={18} />
        <span id={labelId} className="pfp-row-label">
          {label}
        </span>
        {mark ? <Chip tone="light">{mark}</Chip> : null}
      </Main>
      <IconButton icon="gear" label={T.settings} size="sm" className="pfp-row-tool pfp-row-end" aria-describedby={labelId} onClick={onSettings} />
      {onDelete ? <IconButton icon="trash" label={T.deletePage} size="sm" className="pfp-row-tool pfp-row-start" aria-describedby={labelId} onClick={onDelete} /> : null}
    </div>
  );
}

/** Menüde duran ama sitede olmayan sayfa (başka bir yerden silinmiş): sitede çizilmez, menüden kaldırılabilir */
export function MissingRow({ label, onRemove, ...base }: RowBase & { label: string; onRemove: (() => void) | null }) {
  const labelId = useId();
  return (
    <div className={rowClass(base, "is-missing")} {...base.marks}>
      <Main onClick={onRemove} {...base}>
        <Icon name="page" size={18} />
        <span id={labelId} className="pfp-row-label">
          {label}
        </span>
        {onRemove ? <span className="pfs-vh">{T.removeHint}</span> : null}
        <Chip tone="light">{T.missing}</Chip>
      </Main>
      {onRemove ? <IconButton icon="trash" label={T.removeFromMenu} size="sm" className="pfp-row-tool pfp-row-start" aria-describedby={labelId} onClick={onRemove} /> : null}
    </div>
  );
}

/** Menüdeki bağlantı: adı ve sönük adresi. Tıklamak (ya da çark) düzenler */
export function LinkRow({ link, onEdit, onRemove, ...base }: RowBase & { link: NavLink; onEdit: (() => void) | null; onRemove: (() => void) | null }) {
  const labelId = useId();
  return (
    <div className={rowClass(base)} {...base.marks}>
      <Main onClick={onEdit} {...base}>
        <Icon name="link" size={18} />
        <span id={labelId} className="pfp-row-label">
          {link.label}
        </span>
        <span className="pfp-row-sub">{link.href}</span>
        {onEdit ? <span className="pfs-vh">{T.editHint}</span> : null}
        {link.blank ? <Icon name="external" size={14} /> : null}
      </Main>
      {onEdit ? <IconButton icon="gear" label={T.editLink} size="sm" className="pfp-row-tool pfp-row-end" aria-describedby={labelId} onClick={onEdit} /> : null}
      {onRemove ? <IconButton icon="trash" label={T.removeFromMenu} size="sm" className="pfp-row-tool pfp-row-start" aria-describedby={labelId} onClick={onRemove} /> : null}
    </div>
  );
}

/** Açılır menünün başlığı: tıklamak içini açar ya da kapar. `drop`: sürüklenen satır içine bırakılacak */
export function FolderRow({
  folder,
  open,
  listId,
  drop,
  onToggle,
  onRename,
  onRemove,
  ...base
}: RowBase & { folder: NavFolder; open: boolean; listId: string; drop: boolean; onToggle: () => void; onRename: (() => void) | null; onRemove: (() => void) | null }) {
  const labelId = useId();
  return (
    <div className={rowClass(base, "pfp-folder", drop && "is-drop")} {...base.marks}>
      <Main onClick={onToggle} expanded={open} controls={listId} {...base}>
        <Icon name="folder" size={18} />
        <span id={labelId} className="pfp-row-label">
          {folder.label}
        </span>
        <span className="pfp-row-chev">
          <Icon name={open ? "chevronDown" : "chevron"} size={14} />
        </span>
      </Main>
      {onRename ? <IconButton icon="gear" label={T.renameFolder} size="sm" className="pfp-row-tool pfp-row-end" aria-describedby={labelId} onClick={onRename} /> : null}
      {onRemove ? <IconButton icon="trash" label={T.removeFolder} size="sm" className="pfp-row-tool pfp-row-start" aria-describedby={labelId} onClick={onRemove} /> : null}
    </div>
  );
}

/** Boş açılır menünün içi: sürüklenen satırın bırakılacağı kutu */
export function EmptyFolder({ folder, drop, children }: { folder: number; drop: boolean; children: ReactNode }) {
  return (
    <p className={cx("pfp-empty", "pfp-empty-child", drop && "is-drop")} data-pfp-row="" data-kind="empty" data-folder={folder} data-index="0">
      {children}
    </p>
  );
}

/** Sürüklenen satırın imleci izleyen etiketi; konumunu sürükleme yazar */
export function DragGhost({ view, ghost }: { view: DragView; ghost: RefObject<HTMLDivElement | null> }) {
  return (
    <div ref={ghost} className="pfp-ghost" aria-hidden="true">
      <Icon name={view.icon} size={16} />
      <span className="pfp-row-label">{view.label}</span>
    </div>
  );
}
