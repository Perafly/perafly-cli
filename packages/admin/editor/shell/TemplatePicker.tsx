"use client";

/*
 * Şablon seçme penceresi: solda "+ Boş ekle", ayrı görünümler ("Kaydedilenler"…) ve başlıklar altında kategoriler;
 * sağda küçük resimler. "Sayfa ekle" (Sayfalar ekranı) ve "Bölüm ekle" (düzenleyici) aynı pencereyi kullanır; ne
 * ekleneceğine çağıran karar verir.
 *
 * Sol sütun iki katlıdır: kategoriler küçük başlıkların ("Tanıt", "Sat", "Göster") altında durur. Kategoriler
 * şablonlarındır (builder/templates); hangisinin hangi başlığın altında durduğu yalnız bu pencerenin işidir
 * (`SECTION_SHELVES`, `PAGE_SHELVES`). Ayrı görünümler kategorilerin üstünde simgeli satırlardır; neyi gösterdiklerine
 * ve seçilince ne olacağına çağıran karar verir (`PickerView`).
 *
 * Sağdaki küçük resimler taş duvar gibi dizilir (sütunlar bağımsız dolar); sağ üstteki seçici sütun sayısını
 * değiştirir (3, 2, 1). Bir küçük resim gerçek bir düğmedir: tıklamak ya da Enter onu seçer. Küçük resimler ancak
 * görünür alana yaklaşınca çizilir (./Thumb.tsx): kalabalık bir kategori de pencereyi hemen açar. Silinebilen bir
 * ögenin kartında, üzerinde durunca bir çöp kutusu çıkar: ilk tıklama onu kırmızı "Sil"e çevirir, ikincisi siler.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { SiteData } from "@site/data";
import type { SiteTheme } from "../../core/theme";
import type { Block, PageCategory, SectionCategory } from "../../core/types";
import type { IconName } from "../icons";
import { Thumb, ThumbTheme } from "./Thumb";
import { Button, Empty, Modal, Segmented, Spinner, Tabs, cx } from "./ui";
import "./picker.css";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    introduce: "Tanıt",
    sell: "Sat",
    show: "Göster",
    build: "Kur",
    other: "Diğer",
    small: "Küçük önizleme",
    medium: "Orta önizleme",
    single: "Büyük önizleme",
    none: "Hazır şablon yok",
    noneText: "Boş başlayıp kendiniz kurabilirsiniz.",
    size: "Önizleme boyu",
    removeOf: (label: string) => `Sil: ${label}`,
    remove: "Sil",
  },
  en: {
    introduce: "Introduce",
    sell: "Sell",
    show: "Show",
    build: "Build",
    other: "Other",
    small: "Small previews",
    medium: "Medium previews",
    single: "Large previews",
    none: "No templates",
    noneText: "Start blank and build it yourself.",
    size: "Preview size",
    removeOf: (label: string) => `Delete: ${label}`,
    remove: "Delete",
  },
});

export interface PickerItem {
  id: string;
  label: string;
  /** Küçük resmin altında, adın yanında: bir cümle */
  description?: string;
  /** Küçük resimde çizilecek bloklar */
  blocks: readonly Block[];
}

export interface PickerGroup {
  id: string;
  label: string;
  items: readonly PickerItem[];
}

export interface TemplatePickerProps {
  /** Pencerenin başlığı: "Sayfa ekle", "Bölüm ekle" */
  title: string;
  /** Soldaki kategoriler; ögesi olmayan kategori gösterilmez */
  groups: readonly PickerGroup[];
  /** "+ Boş ekle" satırının adı: "Boş sayfa", "Boş bölüm" */
  blankLabel: string;
  onBlank: () => void;
  onPick: (item: PickerItem) => void;
  onClose: () => void;
  data: SiteData;
  theme: SiteTheme;
  /** Seçim işlenirken (sayfa oluşturulurken) pencere kilitlenir */
  busy?: boolean;
}

/** Sol sütunun başlıkları, sırayla. Örnek düzenleyicideki gibi fiillerdir ("Tanıt", "Sat"…); basit başlangıç bölümleri "Kur"dadır */
const SHELVES = ["introduce", "sell", "show", "build"] as const;

export type Shelf = (typeof SHELVES)[number];

/** Başlığı belirtilmemiş kategori (çağıranın başka bir kimliği) en sonda bunun altında durur: hiçbiri kaybolmaz */
const OTHER = "other" as const;

/** Başlıkların adları, arayüzün dilinde */
const SHELF_LABELS: Readonly<Record<Shelf | typeof OTHER, string>> = { introduce: T.introduce, sell: T.sell, show: T.show, build: T.build, other: T.other };

/** "Bölüm ekle"nin kategorileri hangi başlığın altında. Türün her kimliği anahtardır: her kategori tam bir kez durur */
export const SECTION_SHELVES: Readonly<Record<SectionCategory, Shelf>> = {
  intro: "introduce",
  about: "introduce",
  contact: "introduce",
  services: "sell",
  trust: "sell",
  media: "show",
  blank: "build",
};

/** "Sayfa ekle"nin kategorileri hangi başlığın altında */
export const PAGE_SHELVES: Readonly<Record<PageCategory, Shelf>> = {
  general: "introduce",
  about: "introduce",
  contact: "introduce",
  legal: "introduce",
  services: "sell",
  campaign: "sell",
};

/** Kategorilerin üstünde, simgeli bir satır olarak duran ayrı görünüm: "Kaydedilenler", alt bilgide "Alt bilgi" */
export interface PickerView {
  /** Kategorilerin kimlikleriyle karışmayan bir ad */
  id: string;
  label: string;
  icon: IconName;
  items: readonly PickerItem[];
  /** Bu görünümün bir ögesi seçilince (pencerenin `onPick`'i yerine) */
  onPick: (item: PickerItem) => void;
  /** Ögesi yokken sağda gösterilen boş durum */
  empty?: { title: string; text: string };
  /** Verilirse kartta çöp kutusu çıkar: ikinci tıklama (onay) bunu çağırır; iş bitene dek düğme döner */
  onRemove?: (item: PickerItem) => Promise<unknown>;
}

export interface PickerWindowProps extends TemplatePickerProps {
  /** Pencerenin içinde, küçük resimlerin üstünde bir ileti: "Bölüm ekle"de sığmayan bölüm, silinemeyen kayıt */
  notice?: ReactNode;
  /** Kategori kimliği → başlığı (`SECTION_SHELVES`, `PAGE_SHELVES`) */
  shelves: Readonly<Partial<Record<string, Shelf>>>;
  /** "+ Boş ekle"nin altında, kategorilerin üstünde */
  views?: readonly PickerView[];
  /** Pencere açılınca gösterilen görünümün kimliği; verilmezse (ya da artık yoksa) ilk kategori */
  initial?: string;
}

type Size = "small" | "medium" | "single";

const SIZES: readonly { value: Size; label: string; icon: "grid-small" | "grid-medium" | "grid-single" }[] = [
  { value: "small", label: T.small, icon: "grid-small" },
  { value: "medium", label: T.medium, icon: "grid-medium" },
  { value: "single", label: T.single, icon: "grid-single" },
];

const COLUMNS: Record<Size, number> = { small: 3, medium: 2, single: 1 };

/** Küçük resmin en çok boyu, genişliğine oranla: uzun bir sayfa şablonu baştan bir parça gösterilir */
const TALL: Record<Size, number> = { small: 1.5, medium: 1.25, single: 0.8 };

/** Kartlar arasındaki boşluk, iki yönde (picker.css `.pft-grid` `column-gap` ile aynı) */
const GAP = 24;

/** Izgaranın satır adımı (picker.css `.pft-grid` `grid-auto-rows` ile aynı) */
const ROW = 2;

/** Kartın adının ve açıklamasının yaklaşık boyu: kart ölçülene dek yer ayırmak için */
const META = 40;

/** Küçük resmin ölçülmeden önceki en-boy oranı (./Thumb.tsx ile aynı ölçek) */
const RATIO = 0.56;

const NO_VIEWS: readonly PickerView[] = [];

/** Kategorisi olmayan pencerenin boş durumu */
const NO_TEMPLATES = { title: T.none, text: T.noneText };

/** Kilitlenen pencerede odak, kilit katmanına geçer: tıklanan kart etkisizleşince odak pencerenin dışına düşmesin */
const hold = (node: HTMLDivElement | null) => node?.focus({ preventScroll: true });

/** Kategoriler başlıklarının altında: başlıklar `SHELVES` sırasıyla, her başlıkta kategoriler çağıranın sırasıyla */
const shelve = (groups: readonly PickerGroup[], shelves: PickerWindowProps["shelves"]): { key: string; label: string; groups: PickerGroup[] }[] =>
  [...SHELVES, OTHER]
    .map((key) => ({ key, label: SHELF_LABELS[key], groups: groups.filter((group) => (shelves[group.id] ?? OTHER) === key) }))
    .filter((shelf) => shelf.groups.length > 0);

/**
 * Pencerenin kendisi. `TemplatePicker`ın ayarları başka paketlerin kullandığı sözleşmedir ve değişmez; bu yüzden
 * pencerenin içine ileti koymak (`notice`), ayrı görünümler (`views`) ve başlıkları seçmek (`shelves`) yalnız
 * buradadır.
 */
export function PickerWindow({ title, groups, blankLabel, onBlank, onPick, onClose, data, theme, busy = false, notice, shelves, views = NO_VIEWS, initial }: PickerWindowProps): ReactNode {
  const [chosen, setChosen] = useState<string | null>(initial ?? null);
  const [size, setSize] = useState<Size>("medium");
  const main = useRef<HTMLDivElement>(null);
  const shown = groups.filter((group) => group.items.length > 0);
  const open = views.find((entry) => entry.id === chosen) ?? null;
  const current = open ? null : (shown.find((group) => group.id === chosen) ?? shown[0] ?? null);
  const items = open?.items ?? current?.items ?? [];
  const empty = open?.empty ?? NO_TEMPLATES;

  const choose = (id: string) => {
    setChosen(id);
    // Yeni kategori baştan görünür: kaydırılan kap pencerenin gövdesidir (`.pft-main`in ebeveyni)
    const box = main.current?.parentElement;
    if (box) box.scrollTop = 0;
  };

  const blank = (
    <Button variant="ghost" icon="plus" className="pft-blank" disabled={busy} onClick={onBlank}>
      {blankLabel}
    </Button>
  );

  return (
    <Modal
      size="wide"
      title={title}
      // Seçim işlenirken pencere kapanmaz: oluşturma yarıda kalmasın
      onClose={busy ? () => undefined : onClose}
      aside={
        <div className="pft-side" inert={busy}>
          {blank}
          {views.map((entry) => (
            <Button key={entry.id} variant="ghost" icon={entry.icon} className={cx("pft-view", entry === open && "is-on")} aria-pressed={entry === open} onClick={() => choose(entry.id)}>
              {entry.label}
            </Button>
          ))}
          {shelve(shown, shelves).map((shelf) => (
            <div key={shelf.key} className="pft-shelf">
              <h3 className="pft-shelf-title">{shelf.label}</h3>
              <div className="pft-cats">
                <Tabs label={shelf.label} tabs={shelf.groups.map((group) => ({ id: group.id, label: group.label }))} value={current?.id ?? ""} onChange={choose} />
                <ol className="pft-counts" aria-hidden="true">
                  {shelf.groups.map((group) => (
                    <li key={group.id} className={cx(group === current && "is-on")}>
                      {group.items.length}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          ))}
        </div>
      }
    >
      <ThumbTheme theme={theme} />
      <div ref={main} className="pft-main" aria-busy={busy || undefined}>
        <div inert={busy}>
          {items.length > 0 ? (
            <div className="pft-bar">
              <Segmented iconOnly label={T.size} value={size} onChange={setSize} options={SIZES} />
            </div>
          ) : null}
          {notice ? <div className="pft-notice">{notice}</div> : null}
          {items.length > 0 ? (
            <section aria-label={open?.label ?? current?.label}>
              <Masonry items={items} columns={COLUMNS[size]} tall={TALL[size]} data={data} onPick={open?.onPick ?? onPick} onRemove={open?.onRemove} />
            </section>
          ) : (
            <div className="pft-none">
              <Empty icon={open?.icon ?? "grid"} title={empty.title} text={empty.text} action={open ? undefined : blank} />
            </div>
          )}
        </div>
        {busy ? (
          <div ref={hold} className="pft-busy" tabIndex={-1}>
            <Spinner size={24} />
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

/** "Sayfa ekle"nin penceresi (Sayfalar ekranı): kategorileri sayfa şablonlarınındır */
export function TemplatePicker(props: TemplatePickerProps): ReactNode {
  return <PickerWindow {...props} shelves={PAGE_SHELVES} />;
}

type Remove = (item: PickerItem) => Promise<unknown>;

/** Kartların ızgarası: genişliğini ölçer, sütun genişliğini kartlara verir */
function Masonry({ items, columns, tall, data, onPick, onRemove }: { items: readonly PickerItem[]; columns: number; tall: number; data: SiteData; onPick: (item: PickerItem) => void; onRemove?: Remove }) {
  const grid = useRef<HTMLDivElement>(null);
  const [space, setSpace] = useState<number | null>(null);

  useEffect(() => {
    const node = grid.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSpace(entry.contentRect.width);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const width = space === null ? null : Math.max(1, Math.floor((space - GAP * (columns - 1)) / columns));
  return (
    <div ref={grid} className="pft-grid" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {width === null
        ? null
        : items.map((item, index) => (
            <Card key={item.id} item={item} column={(index % columns) + 1} width={width} maxHeight={Math.round(width * tall)} data={data} onPick={onPick} onRemove={onRemove} />
          ))}
    </div>
  );
}

function Card({ item, column, width, maxHeight, data, onPick, onRemove }: { item: PickerItem; column: number; width: number; maxHeight: number; data: SiteData; onPick: (item: PickerItem) => void; onRemove?: Remove }) {
  const card = useRef<HTMLDivElement>(null);
  const describe = useId();
  // Kartın kapladığı satır sayısı: boyu ölçülünce (küçük resim çizilip boyu belli olunca yeniden)
  const [rows, setRows] = useState<number | null>(null);
  /** Çöp kutusuna bir kez basıldı: düğme kırmızı "Sil"dir, ikinci basış siler */
  const [armed, setArmed] = useState(false);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    const node = card.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      const height = entry?.borderBoxSize?.[0]?.blockSize ?? node.offsetHeight;
      setRows(Math.ceil((height + GAP) / ROW));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Onay yalnız o an içindir: imleç karttan çıkınca, odak düğmeden ayrılınca ya da Escape'te düşer
  const disarm = () => {
    if (!removing) setArmed(false);
  };

  const remove = async () => {
    if (!onRemove || removing) return;
    if (!armed) {
      setArmed(true);
      return;
    }
    setRemoving(true);
    try {
      await onRemove(item);
    } finally {
      setRemoving(false);
      setArmed(false);
    }
  };

  const guess = Math.ceil((Math.min(maxHeight, width * RATIO) + META + GAP) / ROW);
  return (
    <div ref={card} className="pft-card" style={{ gridColumn: column, gridRowEnd: `span ${rows ?? guess}` }} onPointerLeave={onRemove ? disarm : undefined}>
      <div className="pft-frame">
        <Thumb blocks={item.blocks} data={data} width={width} maxHeight={maxHeight} />
      </div>
      <div className="pft-meta">
        <button type="button" className="pft-pick" aria-describedby={item.description ? describe : undefined} onClick={() => onPick(item)}>
          {item.label}
        </button>
        {item.description ? (
          <p id={describe} className="pft-desc">
            {item.description}
          </p>
        ) : null}
      </div>
      {onRemove ? (
        // Aynı düğme iki hâlde de yerinde kalır: onaya geçince klavye odağı kaybolmaz
        <div className={cx("pft-remove", armed && "is-armed")}>
          <Button
            variant={armed ? "danger" : "card"}
            solid={armed}
            size="sm"
            icon="trash"
            busy={removing}
            aria-label={armed ? undefined : T.removeOf(item.label)}
            onClick={() => void remove()}
            onBlur={disarm}
            onKeyDown={(event) => {
              if (event.key !== "Escape" || !armed || removing) return;
              // Yalnız onay düşer; pencere açık kalır
              event.stopPropagation();
              setArmed(false);
            }}
          >
            {armed ? T.remove : null}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
