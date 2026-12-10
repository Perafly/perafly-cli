/*
 * Belge üzerindeki işlemler: bul, ekle, taşı, sil, çoğalt, ayar değiştir.
 *
 * Hepsi saf fonksiyondur: belgeyi değiştirmez, yenisini döner. Değişmeyen her dal aynı nesne olarak kalır; böylece
 * geri alma belgenin eski hâlini saklamakla yetinir ve tuval yalnız değişen bloğu yeniden çizer. İşlem hiçbir şeyi
 * değiştirmiyorsa (olmayan kimlik, bloğu kendi içine taşıma) aynı belge geri döner.
 */
import { below, type BlockBox } from "./box";
import type { BlockLook } from "./look";
import type { MotionTrigger } from "./motion";
import type { Block, PageDoc, Props } from "./types";

/** Kökün "ebeveyn" kimliği ve yuva adı: `Place.parent === ROOT` belgenin en üst sırasıdır */
export const ROOT = "root";
export const ROOT_SLOT = "main";

/** Bir bloğun (ya da bırakılacağı yerin) belgedeki konumu */
export interface Place {
  /** Ebeveyn bloğun kimliği ya da `ROOT` */
  parent: string;
  /** Ebeveynin yuvası; kökte `ROOT_SLOT` */
  slot: string;
  /** Yuvadaki sıra, sıfırdan */
  index: number;
}

export interface Found {
  block: Block;
  place: Place;
  /** Kökteki blok 1 */
  depth: number;
}

const NONE: readonly Block[] = [];

/** Bir yuvanın blokları (kök için `ROOT`, `ROOT_SLOT`). Olmayan ebeveyn ya da yuva boş listedir */
export const zone = (doc: PageDoc, parent: string, slot: string): readonly Block[] => {
  if (parent === ROOT) return doc.blocks;
  return find(doc, parent)?.block.slots?.[slot] ?? NONE;
};

/** Her bloğu, ebeveyninden önce olmak üzere dolaşır. `visit` `false` dönerse dolaşma durur */
export const walk = (doc: PageDoc, visit: (found: Found) => boolean | void): void => {
  const go = (blocks: readonly Block[], parent: string, slot: string, depth: number): boolean => {
    for (let index = 0; index < blocks.length; index++) {
      const block = blocks[index];
      if (visit({ block, place: { parent, slot, index }, depth }) === false) return false;
      for (const [name, children] of Object.entries(block.slots ?? {})) {
        if (!go(children, block.id, name, depth + 1)) return false;
      }
    }
    return true;
  };
  go(doc.blocks, ROOT, ROOT_SLOT, 1);
};

export const find = (doc: PageDoc, id: string): Found | null => {
  let found: Found | null = null;
  walk(doc, (entry) => {
    if (entry.block.id !== id) return;
    found = entry;
    return false;
  });
  return found;
};

/** Belgedeki blok sayısı */
export const count = (doc: PageDoc): number => {
  let total = 0;
  walk(doc, () => void total++);
  return total;
};

/** `block`'un kendisi ya da içindeki bir blok `id` mi */
export const contains = (block: Block, id: string): boolean => {
  if (block.id === id) return true;
  return Object.values(block.slots ?? {}).some((children) => children.some((child) => contains(child, id)));
};

/** `id`'den köke doğru ebeveynler: önce en yakın ebeveyn */
export const ancestors = (doc: PageDoc, id: string): Block[] => {
  const chain: Block[] = [];
  let current = find(doc, id);
  while (current && current.place.parent !== ROOT) {
    const parent = find(doc, current.place.parent);
    if (!parent) break;
    chain.push(parent.block);
    current = parent;
  }
  return chain;
};

/** `id`'nin bölümü: kendisi kökteyse kendisi, değilse kökteki atası */
export const sectionOf = (doc: PageDoc, id: string): Block | null => doc.blocks.find((block) => contains(block, id)) ?? null;

/** `block`'un altındaki en derin yuva zinciri kaç kat: yuvası boş blok 1 */
export const height = (block: Block): number => 1 + Math.max(0, ...Object.values(block.slots ?? {}).flatMap((children) => children.map(height)));

/* ─── Değiştiren işlemler ─── */

/** `id`'li bloğu `change`'in döndürdüğüyle değiştirir; `null` dönerse bloğu kaldırır. Aynı nesne dönerse belge değişmez */
export const mapBlock = (doc: PageDoc, id: string, change: (block: Block) => Block | null): PageDoc => {
  const visit = (blocks: Block[]): Block[] => {
    let out: Block[] | null = null;
    for (let index = 0; index < blocks.length; index++) {
      const block = blocks[index];
      let next: Block | null = block;
      if (block.id === id) next = change(block);
      else if (block.slots) {
        let slots = block.slots;
        for (const [name, children] of Object.entries(block.slots)) {
          const changed = visit(children);
          if (changed === children) continue;
          if (slots === block.slots) slots = { ...block.slots };
          slots[name] = changed;
        }
        if (slots !== block.slots) next = { ...block, slots };
      }
      if (next === block) {
        out?.push(block);
        continue;
      }
      out ??= blocks.slice(0, index);
      if (next) out.push(next);
    }
    return out ?? blocks;
  };
  const blocks = visit(doc.blocks);
  return blocks === doc.blocks ? doc : { ...doc, blocks };
};

/** Bir yuvanın listesini `change` ile değiştirir */
const mapZone = (doc: PageDoc, parent: string, slot: string, change: (blocks: Block[]) => Block[]): PageDoc => {
  if (parent === ROOT) {
    const blocks = change(doc.blocks);
    return blocks === doc.blocks ? doc : { ...doc, blocks };
  }
  return mapBlock(doc, parent, (block) => {
    const current = block.slots?.[slot] ?? [];
    const next = change(current);
    return next === current ? block : { ...block, slots: { ...block.slots, [slot]: next } };
  });
};

const clamp = (index: number, length: number): number => Math.max(0, Math.min(Math.trunc(index) || 0, length));

/** Bloğu `place`'e koyar. Ebeveyn yoksa belge değişmez. Yuvanın o bloğu kabul edip etmediğine `accepts` bakar */
export const insert = (doc: PageDoc, block: Block, place: Place): PageDoc => {
  if (place.parent !== ROOT && !find(doc, place.parent)) return doc;
  return mapZone(doc, place.parent, place.slot, (blocks) => {
    const next = blocks.slice();
    next.splice(clamp(place.index, blocks.length), 0, block);
    return next;
  });
};

export const remove = (doc: PageDoc, id: string): PageDoc => mapBlock(doc, id, () => null);

/** Bloğun kutusunu değiştirir; `null` kutuyu kaldırır */
const boxed = (block: Block, box: BlockBox | null | undefined): Block => {
  if (box === undefined) return block;
  if (box !== null) return { ...block, box };
  if (!block.box) return block;
  const next = { ...block };
  delete next.box;
  return next;
};

/**
 * Bloğu başka bir yere taşır. `place.index` bloğun şimdiki dizilişine göredir ("şu bloğun önüne"): blok aynı yuvada
 * daha geriye taşınıyorsa, kendisi çıkınca sıra bir kayar ve burada düzeltilir. Blok kendi içine taşınamaz.
 *
 * `box` verilirse blok yeni yerinde o kutuyu alır (serbest ızgaraya taşınan blok); `null` kutusunu kaldırır
 * (ızgaradan alt alta dizen bir yuvaya taşınan blok).
 */
export const move = (doc: PageDoc, id: string, place: Place, box?: BlockBox | null): PageDoc => {
  const from = find(doc, id);
  if (!from) return doc;
  if (place.parent !== ROOT) {
    const target = find(doc, place.parent);
    if (!target || contains(from.block, place.parent)) return doc;
  }
  const same = from.place.parent === place.parent && from.place.slot === place.slot;
  const length = zone(doc, place.parent, place.slot).length;
  let index = clamp(place.index, length);
  const block = boxed(from.block, box);
  if (same) {
    if (index > from.place.index) index -= 1;
    if (index === from.place.index) return block === from.block ? doc : mapBlock(doc, id, () => block);
  }
  return insert(remove(doc, id), block, { ...place, index });
};

/** Bloğun ayarlarını `patch` ile birleştirir. Değeri aynı kalan ayar belgeyi değiştirmez */
export const setProps = (doc: PageDoc, id: string, patch: Props): PageDoc =>
  mapBlock(doc, id, (block) => {
    const changed = Object.keys(patch).some((name) => !Object.is(block.props[name], patch[name]));
    return changed ? { ...block, props: { ...block.props, ...patch } } : block;
  });

const sameBox = (a: BlockBox, b: BlockBox): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Blokların ızgaradaki yerlerini değiştirir: kimlik → kutu. Belgede olmayan kimlik atlanır */
export const setBoxes = (doc: PageDoc, boxes: Readonly<Record<string, BlockBox>>): PageDoc => {
  let next = doc;
  for (const [id, box] of Object.entries(boxes)) {
    next = mapBlock(next, id, (block) => {
      const current = block.box;
      const same = current !== undefined && sameBox(current, box);
      return same ? block : { ...block, box };
    });
  }
  return next;
};

/** Bloğun görünümünü değiştirir; `undefined` görünümü kaldırır */
export const setLook = (doc: PageDoc, id: string, look: BlockLook | undefined): PageDoc =>
  mapBlock(doc, id, (block) => {
    if (JSON.stringify(block.look) === JSON.stringify(look)) return block;
    const next = { ...block };
    if (look) next.look = look;
    else delete next.look;
    return next;
  });

/** Bloğun animasyonlarını değiştirir; `undefined` hepsini kaldırır */
export const setMotion = (doc: PageDoc, id: string, motion: MotionTrigger[] | undefined): PageDoc =>
  mapBlock(doc, id, (block) => {
    if (JSON.stringify(block.motion) === JSON.stringify(motion)) return block;
    const next = { ...block };
    if (motion?.length) next.motion = motion;
    else delete next.motion;
    return next;
  });

/** Bloğun, içindekilerle birlikte, yeni kimlikli bir kopyası */
export const clone = (block: Block, id: () => string): Block => ({
  ...block,
  id: id(),
  props: structuredClone(block.props),
  ...(block.slots ? { slots: Object.fromEntries(Object.entries(block.slots).map(([name, children]) => [name, children.map((child) => clone(child, id))])) } : {}),
});

/** Bloğun kopyasını hemen ardına koyar; kopyanın kimliğini de döner. Serbest ızgarada kopya, aslının altına yerleşir */
export const duplicate = (doc: PageDoc, id: string, newId: () => string): { doc: PageDoc; id: string | null } => {
  const found = find(doc, id);
  if (!found) return { doc, id: null };
  const copy = clone(found.block, newId);
  if (copy.box) copy.box = below(copy.box);
  return { doc: insert(doc, copy, { ...found.place, index: found.place.index + 1 }), id: copy.id };
};

/** Bloğu yuvasında `by` kadar kaydırır (−1 yukarı, +1 aşağı). Uçtaysa belge değişmez */
export const shift = (doc: PageDoc, id: string, by: -1 | 1): PageDoc => {
  const found = find(doc, id);
  if (!found) return doc;
  const target = found.place.index + by;
  if (target < 0 || target >= zone(doc, found.place.parent, found.place.slot).length) return doc;
  // `move` sırayı bloğun şimdiki dizilişine göre okur: bir aşağı inmek, ardındaki bloğun ardına geçmektir
  return move(doc, id, { ...found.place, index: by === 1 ? target + 1 : target });
};
