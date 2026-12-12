"use client";

/*
 * "Bölüm ekle" penceresi: hazır bölümlerden biri, kaydedilen bir bölüm ya da boş bir bölüm düzenlenen belgenin
 * köküne, `index` sırasına konur.
 *
 * Pencere şablon penceresidir (./TemplatePicker.tsx): kategoriler `SECTION_CATEGORIES`, ögeler `SECTION_TEMPLATES`
 * (builder/templates), başlıkları `SECTION_SHELVES`. Küçük resimlerin blokları pencere açılırken bir kez kurulur;
 * seçilen şablon sayfaya konarken yeni kimliklerle yeniden kurulur (aynı şablon iki kez eklenebilir). Ekleme tek geri
 * alma adımıdır; depo yeni bölümü seçer ve bu pencereyi kapatır, tuval bölümü görünür yere kaydırır. Bölüm sığmazsa
 * eklenmez, pencerede uyarı çıkar.
 *
 * "Kaydedilenler" sitenin kaydedilen bölümleridir (`state.library`, en yeni başta; ../../core/saved.ts): bölümün
 * kartındaki kalp düğmesiyle kaydedilir (./SaveSectionModal.tsx). Eklenen, kaydın yeni kimlikli bir kopyasıdır. Silmek
 * sunucuda hemen yazılır (app/admin/siteActions.ts `deleteSection`) ve geri alınmaz; bu yüzden iki tıklama ister.
 *
 * Sitenin ortak bir parçasının bölümleri (`BlockMeta.part`: alt bilginin koddaki bölümü) sayfa düzenlenirken hiç
 * sunulmaz; o parça düzenlenirken, belgede yoksa "Alt bilgi" görünümünde sunulur.
 */
import { useState, type ReactNode } from "react";
import { deleteSection, type SectionsAnswer } from "../../actions/siteActions";
import { BLOCKS, BLOCK_LIST } from "@site/blocks";
import { newId } from "../../core/ids";
import { canPlace, createBlock, seedBlock } from "../../core/normalize";
import type { Part } from "../../core/state";
import { ROOT, ROOT_SLOT, clone } from "../../core/tree";
import { LIMITS, type Block, type SectionTemplate } from "../../core/types";
import { defaultFooter } from "../../pages/footer";
import { SECTION_CATEGORIES, SECTION_TEMPLATES } from "@site/templates";
import { buildSection } from "../../templates";
import { hasRoom } from "../drop";
import type { Shell } from "../env";
import { useStore } from "../useStore";
import { PickerWindow, SECTION_SHELVES, type PickerGroup, type PickerItem, type PickerView } from "./TemplatePicker";
import { Notice } from "./ui";
import { UI_LOCALE, texts, upper } from "../../i18n";

const T = texts({
  tr: {
    offline: "Sunucuya ulaşılamadı. Bağlantınızı denetleyip yeniden deneyin.",
    justNow: "Az önce",
    noRoom: (footer: boolean, sections: number, blocks: number) =>
      `Bu bölüm buraya sığmıyor. ${footer ? "Alt bilgide" : "Bir sayfada"} en çok ${sections} bölüm ve toplam ${blocks} blok olabilir; yer açmak için bir bölümü kaldırın.`,
    deleteFailed: (error: string) => `Bölüm silinemedi: ${error}`,
    saved: "Kaydedilenler",
    noSaved: "Kaydedilen bölüm yok",
    noSavedText: "Sayfadaki bir bölümü, kartındaki kalp düğmesiyle buraya kaydedebilirsiniz.",
    footer: "Alt bilgi",
    title: "Bölüm ekle",
    blank: "Boş bölüm",
  },
  en: {
    offline: "Couldn't reach the server. Check your connection and try again.",
    justNow: "Just now",
    noRoom: (footer: boolean, sections: number, blocks: number) =>
      `This section doesn't fit here. ${footer ? "The footer" : "A page"} can have at most ${sections} sections and ${blocks} blocks in total; remove a section to make room.`,
    deleteFailed: (error: string) => `Couldn't delete the section: ${error}`,
    saved: "Saved",
    noSaved: "No saved sections",
    noSavedText: "Save a section from the page with the heart button on its card, and it appears here.",
    footer: "Footer",
    title: "Add section",
    blank: "Blank section",
  },
});

export interface AddSectionModalProps {
  shell: Shell;
  /** Yeni bölümün kökteki sırası */
  index: number;
  onClose: () => void;
}

const OFFLINE = T.offline;

/** Ayrı görünümlerin adları (kategori kimlikleriyle karışmaz) */
const SAVED = "saved";
const PART = "part";

/** Blok sitenin ortak bir parçasının mı (alt bilginin koddaki bölümü): sayfanın belgesine konamaz */
const inPart = (block: Block): boolean => BLOCKS.get(block.type)?.part !== undefined;

/** Şablondan köke konabilecek bir bölüm; kurulamıyorsa, bölüm değilse ya da ortak bir parçanınsa `null` */
const sectionOf = (template: SectionTemplate): Block | null => {
  const block = buildSection(template, newId);
  return block && BLOCKS.get(block.type)?.root === true && !inPart(block) ? block : null;
};

/** Pencerenin kategorileri, küçük resimleriyle; kurulamayan şablon atlanır */
const sectionGroups = (): PickerGroup[] =>
  SECTION_CATEGORIES.map((category) => ({
    id: category.id,
    label: category.label,
    items: SECTION_TEMPLATES.filter((template) => template.category === category.id).flatMap((template) => {
      const block = sectionOf(template);
      return block ? [{ id: template.id, label: template.label, blocks: [block] }] : [];
    }),
  }));

/**
 * Düzenlenen ortak parçanın kendi bölümleri: sayfa kipinde hiç yok, alt bilgi kipinde alt bilginin koddaki bölümü.
 * Varsayılan alt bilgideki bölüm kimliğiyle alınır: kaldırılıp geri konan alt bilgi yeniden varsayılan hâlindedir ve
 * kaydedilince kayıttan kalkar (../../pages/footer.ts `isDefaultFooter`).
 */
const partBlocks = (part: Part): Block[] => {
  if (part === "page") return [];
  const defaults = defaultFooter().blocks;
  return BLOCK_LIST.filter((def) => def.part === part).flatMap((def) => {
    const block = defaults.find((entry) => entry.type === def.type) ?? createBlock(BLOCKS, def.type, newId);
    return block ? [block] : [];
  });
};

const TIME = new Intl.RelativeTimeFormat(UI_LOCALE, { numeric: "auto" });

/** Birimler ve bir üst birime geçilen değer: 60 dakika bir saattir… */
const STEPS: readonly (readonly [Intl.RelativeTimeFormatUnit, number])[] = [
  ["minute", 60],
  ["hour", 24],
  ["day", 7],
  ["week", 30 / 7],
  ["month", 12],
  ["year", Infinity],
];

/** Kaydedildiği an, pencerenin açıldığı ana göre gündelik dille: "Az önce", "3 saat önce", "Dün", "Geçen ay" */
const ago = (at: string, now: number): string => {
  let amount = (now - Date.parse(at)) / 60_000;
  // Bir dakikadan yeni, saati ileride ya da okunamayan an
  if (!(amount >= 1)) return T.justNow;
  for (const [unit, step] of STEPS) {
    if (amount < step) {
      const text = TIME.format(-Math.floor(amount), unit);
      return upper(text.charAt(0)) + text.slice(1);
    }
    amount /= step;
  }
  return "";
};

export function AddSectionModal({ shell, index, onClose }: AddSectionModalProps): ReactNode {
  const { store } = shell.bridge;
  const theme = useStore(store, (state) => state.theme);
  const library = useStore(store, (state) => state.library);
  const doc = useStore(store, (state) => state.doc);
  const [groups] = useState(sectionGroups);
  // Kip pencere açıkken değişmez: kip değişince açık pencere kapanır (core/state.ts `part`)
  const [own] = useState(() => partBlocks(store.getState().part));
  const [now] = useState(Date.now);
  const [problem, setProblem] = useState<string | null>(null);

  /** Bölümü belgeye koyar; sığmazsa pencerede uyarı gösterir */
  const add = (block: Block | null) => {
    const state = store.getState();
    const place = { parent: ROOT, slot: ROOT_SLOT, index: Math.max(0, Math.min(index, state.doc.blocks.length)) };
    if (!block || !canPlace(state.doc, BLOCKS, block, place) || !hasRoom(state.doc, block)) {
      setProblem(T.noRoom(state.part === "footer", LIMITS.root, LIMITS.blocks));
      return;
    }
    const { bridge } = shell;
    store.dispatch({ type: "insert", block, place });
    // Tuval yeni bölümü bir sonraki karede çizmiş olur
    requestAnimationFrame(() => bridge.canvas?.reveal(block.id));
    onClose();
  };

  const remove = async (item: PickerItem) => {
    const answer = await deleteSection(item.id).catch((): SectionsAnswer => ({ ok: false, error: OFFLINE }));
    if (!answer.ok) {
      setProblem(T.deleteFailed(answer.error));
      return;
    }
    setProblem(null);
    store.dispatch({ type: "library", items: answer.items });
  };

  // Koddaki bölüm belgede bir kez durabilir
  const offered = own.filter((block) => !doc.blocks.some((entry) => entry.type === block.type));
  const views: PickerView[] = [
    {
      id: SAVED,
      label: T.saved,
      icon: "heart",
      items: library.map((entry) => ({ id: entry.id, label: entry.label, description: ago(entry.at, now), blocks: [entry.block] })),
      onPick: (item) => {
        const entry = library.find((saved) => saved.id === item.id);
        add(entry ? clone(entry.block, newId) : null);
      },
      empty: { title: T.noSaved, text: T.noSavedText },
      // Liste sitenin ayarlarındadır: ayarları değiştiremeyen rol silemez
      onRemove: shell.env.styles ? remove : undefined,
    },
  ];
  if (offered.length) {
    views.push({
      id: PART,
      label: T.footer,
      icon: "section",
      items: offered.map((block) => ({ id: block.type, label: BLOCKS.get(block.type)?.label ?? block.type, description: BLOCKS.get(block.type)?.description, blocks: [block] })),
      onPick: (item) => add(offered.find((block) => block.type === item.id) ?? null),
    });
  }

  return (
    <PickerWindow
      title={T.title}
      blankLabel={T.blank}
      groups={groups}
      shelves={SECTION_SHELVES}
      views={views}
      // Alt bilgi düzenlenirken koddaki bölümü eksikse ilk o gösterilir
      initial={offered.length ? PART : undefined}
      data={shell.data}
      theme={theme}
      onClose={onClose}
      onBlank={() => add(seedBlock(BLOCKS, { type: "free", slots: { content: [] } }, newId))}
      onPick={(item) => {
        const template = SECTION_TEMPLATES.find((entry) => entry.id === item.id);
        add(template ? sectionOf(template) : null);
      }}
      notice={
        problem ? (
          <Notice kind="error" onClose={() => setProblem(null)}>
            {problem}
          </Notice>
        ) : null
      }
    />
  );
}
