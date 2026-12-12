"use client";

/*
 * Liste alanı: ögeler alt alta satırlar, her satır açılıp kapanır. Kapalı satır sırasını ve adını gösterir, açık satır
 * alt alanlarının denetimlerini (tek değerli denetimler; listede liste yoktur). Satırın işlemleri: yukarı, aşağı,
 * çoğalt, sil; listenin altında "… ekle".
 *
 * Belgedeki ögelerin kimliği yoktur: alt alanlardan başka anahtar saklanmaz (normalize.ts atar). React'in satırları
 * ayırdığı anahtarlar ve hangi satırın açık olduğu bu yüzden bileşende, ögelerle aynı sırada tutulur; taşıma, çoğaltma
 * ve silme ikisini birlikte değiştirir, açık satır taşınınca açık kalır. Öge sayısı dışarıdan değişirse (geri alma,
 * başka bir blok seçildi) anahtarlar baştan verilir ve satırlar kapanır.
 */
import { useLayoutEffect, useRef, useState } from "react";
import { plain } from "../../core/markup";
import { emptyValue } from "../../core/normalize";
import { LIMITS, type ListField, type ListItem } from "../../core/types";
import { Icon, type IconName } from "../icons";
import { Button, IconButton } from "../shell/ui";
import { ScalarControl } from "./ScalarControl";
import { Shell, asText, isRecord, lower, type ControlProps } from "./shared";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    item: "Öge",
    limit: (max: number, item: string) => `En çok ${max} ${lower(item)} olabilir`,
    up: (n: number) => `${n}. ögeyi yukarı taşı`,
    down: (n: number) => `${n}. ögeyi aşağı taşı`,
    copyFull: (n: number, limit: string) => `${n}. ögeyi çoğalt (${lower(limit)})`,
    copy: (n: number) => `${n}. ögeyi çoğalt`,
    remove: (n: number) => `${n}. ögeyi sil`,
    empty: (item: string) => `Henüz ${lower(item)} yok.`,
    add: (item: string) => `${item} ekle`,
  },
  en: {
    item: "Item",
    limit: (max: number, _item: string) => `Limit of ${max} reached`,
    up: (n: number) => `Move item ${n} up`,
    down: (n: number) => `Move item ${n} down`,
    copyFull: (n: number, limit: string) => `Duplicate item ${n} (${lower(limit)})`,
    copy: (n: number) => `Duplicate item ${n}`,
    remove: (n: number) => `Delete item ${n}`,
    empty: (_item: string) => "Nothing added yet.",
    add: (item: string) => `Add ${lower(item)}`,
  },
});

interface Rows {
  /** Satırların anahtarları, ögelerle aynı sırada */
  keys: number[];
  /** Verilecek ilk yeni anahtar */
  next: number;
  /** Açık satırların anahtarları */
  open: ReadonlySet<number>;
}

type Act = "toggle" | "up" | "down" | "copy" | "remove" | "add";

/** İşlemden sonra odağın gideceği yer. Basılan düğme yok olabilir (silinen satır) ya da kapanabilir (en üste taşınan satırın "Yukarı taşı"sı) */
interface FocusTarget {
  key: number;
  act: Act | "first";
}

/** Odak, istenen düğme kapalıysa sıradakine gider */
const FALLBACK: Readonly<Record<Act, readonly Act[]>> = {
  toggle: ["toggle"],
  up: ["up", "down", "toggle"],
  down: ["down", "up", "toggle"],
  copy: ["copy", "toggle"],
  remove: ["toggle"],
  add: ["add"],
};

/** Yeni satırda odağı alacak ilk girdi; girdisi yoksa (yalnız anahtar ya da seçim) ilk düğme */
const ENTRY = 'input:not([type="hidden"], [type="file"], [type="radio"]), textarea:not([tabindex="-1"]), select';
const ANY = 'button:not(:disabled), input[type="radio"]';

/** Belgedeki öge düz JSON'dur; yine de kopyalanamayan bir değer taşırsa sığ kopya yeter */
const clone = (row: ListItem): ListItem => {
  try {
    return structuredClone(row);
  } catch {
    return { ...row };
  }
};

interface ToolProps {
  act: Act;
  icon: IconName;
  label: string;
  disabled?: boolean;
  danger?: boolean;
  onClick: () => void;
}

/** Satırın simge düğmesi; `data-act` odağın işlemden sonra nereye döneceğini bulur */
function Tool({ act, icon, label, disabled, danger, onClick }: ToolProps) {
  return <IconButton icon={icon} label={label} size="sm" tip="top" tone={danger ? "danger" : "default"} data-act={act} disabled={disabled} onClick={onClick} />;
}

export function ListControl({ field, value, onChange, id, links }: ControlProps<ListField>) {
  const items: ListItem[] = Array.isArray(value) ? value.map((row) => (isRecord(row) ? row : {})) : [];
  const max = field.max ?? LIMITS.list;
  const full = items.length >= max;
  const itemLabel = field.itemLabel ?? T.item;
  const [rows, setRows] = useState<Rows>(() => ({ keys: items.map((_, index) => index), next: items.length, open: new Set() }));
  const root = useRef<HTMLDivElement>(null);
  const focus = useRef<FocusTarget | null>(null);

  // Öge sayısı dışarıdan değişti: anahtarlar baştan. Kendi işlemlerimiz anahtarları ögelerle aynı anda değiştirir
  let { keys } = rows;
  if (keys.length !== items.length) {
    keys = items.map((_, index) => rows.next + index);
    setRows({ keys, next: rows.next + items.length, open: new Set() });
  }

  useLayoutEffect(() => {
    const want = focus.current;
    const list = root.current;
    if (!want || !list) return;
    focus.current = null;
    if (want.act === "add") {
      list.querySelector<HTMLElement>('[data-act="add"]')?.focus();
      return;
    }
    const row = list.querySelector<HTMLElement>(`[data-key="${want.key}"]`);
    if (!row) return;
    if (want.act === "first") {
      const body = row.querySelector(".pfe-row-body");
      (body?.querySelector<HTMLElement>(ENTRY) ?? body?.querySelector<HTMLElement>(ANY))?.focus();
      return;
    }
    for (const act of FALLBACK[want.act]) {
      const button = row.querySelector<HTMLButtonElement>(`[data-act="${act}"]`);
      if (button && !button.disabled) {
        button.focus();
        return;
      }
    }
  });

  /** Satırın adı: başlık alanının (verilmezse ilk metin alanının) işaretsiz metni */
  const titleField = field.fields.find((sub) => sub.name === field.title) ?? field.fields.find((sub) => sub.type === "text");
  const title = (row: ListItem): string => (titleField ? plain(asText(row[titleField.name])) : "");

  const commit = (nextItems: ListItem[], next: Rows, target: FocusTarget | null) => {
    focus.current = target;
    setRows(next);
    onChange(nextItems);
  };

  const move = (index: number, by: -1 | 1) => {
    const to = index + by;
    if (to < 0 || to >= items.length) return;
    const nextItems = [...items];
    const nextKeys = [...keys];
    [nextItems[index], nextItems[to]] = [nextItems[to], nextItems[index]];
    [nextKeys[index], nextKeys[to]] = [nextKeys[to], nextKeys[index]];
    commit(nextItems, { ...rows, keys: nextKeys }, { key: keys[index], act: by < 0 ? "up" : "down" });
  };

  // Kopya, aslının hemen altına açık gelir; odak kopyanın "Çoğalt"ına geçer (art arda basılırsa çoğaltmaya devam eder)
  const duplicate = (index: number) => {
    if (full) return;
    const key = rows.next;
    const nextItems = [...items.slice(0, index + 1), clone(items[index]), ...items.slice(index + 1)];
    const nextKeys = [...keys.slice(0, index + 1), key, ...keys.slice(index + 1)];
    commit(nextItems, { keys: nextKeys, next: key + 1, open: new Set(rows.open).add(key) }, { key, act: "copy" });
  };

  // Silinen satırın düğmesi yok olur: odak alttaki (yoksa üstteki) satıra, liste boşaldıysa "ekle"ye gider
  const remove = (index: number) => {
    const open = new Set(rows.open);
    open.delete(keys[index]);
    const neighbour = keys[index + 1] ?? keys[index - 1];
    commit(
      items.filter((_, position) => position !== index),
      { ...rows, keys: keys.filter((_, position) => position !== index), open },
      neighbour === undefined ? { key: -1, act: "add" } : { key: neighbour, act: "toggle" },
    );
  };

  const add = () => {
    if (full) return;
    const key = rows.next;
    const row: ListItem = Object.fromEntries(field.fields.map((sub) => [sub.name, emptyValue(sub)]));
    commit([...items, row], { keys: [...keys, key], next: key + 1, open: new Set(rows.open).add(key) }, { key, act: "first" });
  };

  const toggle = (key: number) =>
    setRows((current) => {
      const open = new Set(current.open);
      if (open.has(key)) open.delete(key);
      else open.add(key);
      return { ...current, open };
    });

  const change = (index: number, name: string, next: unknown) => onChange(items.map((row, position) => (position === index ? { ...row, [name]: next } : row)));

  const limit = T.limit(max, itemLabel);

  return (
    <Shell
      id={id}
      field={field}
      group
      aside={
        <span className="pfe-count" data-state={full ? "full" : undefined}>
          {items.length} / {max}
        </span>
      }
    >
      <div className="pfe-list" ref={root}>
        {items.length ? (
          <ol className="pfe-rows">
            {items.map((row, index) => {
              const key = keys[index];
              const open = rows.open.has(key);
              const n = index + 1;
              const name = title(row);
              const rowId = `${id}-${key}`;
              return (
                <li key={key} className="pfe-row" data-key={key} data-open={open || undefined}>
                  <div className="pfe-row-head">
                    <button type="button" className="pfe-row-toggle" data-act="toggle" aria-expanded={open} aria-controls={`${rowId}-body`} onClick={() => toggle(key)}>
                      <span className="pfe-row-chevron">
                        <Icon name="chevron" size={14} />
                      </span>
                      <span className="pfe-row-num">{n}</span>
                      <span className="pfe-row-title" data-fallback={!name || undefined}>
                        {name || `${itemLabel} ${n}`}
                      </span>
                    </button>
                    <div className="pfe-row-tools">
                      <Tool act="up" icon="arrow-up" label={T.up(n)} disabled={index === 0} onClick={() => move(index, -1)} />
                      <Tool act="down" icon="arrow-down" label={T.down(n)} disabled={index === items.length - 1} onClick={() => move(index, 1)} />
                      <Tool act="copy" icon="duplicate" label={full ? T.copyFull(n, limit) : T.copy(n)} disabled={full} onClick={() => duplicate(index)} />
                      <Tool act="remove" icon="trash" label={T.remove(n)} danger onClick={() => remove(index)} />
                    </div>
                  </div>
                  {/* Kapalı satırın denetimleri yerinde kalır, yalnız gizlenir: içinde süren bir görsel yüklemesi yarıda kalmasın */}
                  <div className="pfe-row-body" id={`${rowId}-body`} hidden={!open}>
                    {field.fields.map((sub) => (
                      <ScalarControl key={sub.name} field={sub} value={row[sub.name]} onChange={(next) => change(index, sub.name, next)} id={`${rowId}-${sub.name}`} links={links} />
                    ))}
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="pfe-empty">{T.empty(itemLabel)}</p>
        )}
        <div className="pfe-add">
          <Button variant="light" size="sm" icon="plus" data-act="add" onClick={add} disabled={full} title={full ? limit : undefined}>
            {T.add(itemLabel)}
          </Button>
        </div>
      </div>
    </Shell>
  );
}
