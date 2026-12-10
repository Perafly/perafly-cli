/*
 * Biçim düğmelerinin metne yaptığı: seçimi `*vurgu*`, `**kalın**` ya da `[metin](/adres)` yapar, değişken yazar
 * (işaretlerin anlamı ../../core/markup.ts'te). Saf fonksiyonlar: metin ve seçim girer, yeni metin ve kişinin
 * sonra yazacağı yeri gösteren yeni seçim çıkar.
 */

export interface Edit {
  value: string;
  /** Yeni seçimin başı ve sonu */
  start: number;
  end: number;
}

const SPACE = /\s/;

/**
 * Seçimin başındaki ve sonundaki boşluk işaretin dışında kalır: "*vurgu *" bir vurgu değildir (işaretin içi boşlukla
 * başlayamaz, bitemez). Çift tıklama bazı sistemlerde sözcüğün ardındaki boşluğu da seçer.
 */
const trim = (text: string, start: number, end: number): [number, number] => {
  let from = start;
  let to = end;
  while (from < to && SPACE.test(text[from])) from += 1;
  while (to > from && SPACE.test(text[to - 1])) to -= 1;
  return [from, to];
};

const starsBefore = (text: string, at: number): number => {
  let count = 0;
  while (at - count > 0 && text[at - count - 1] === "*") count += 1;
  return count;
};

const starsAfter = (text: string, at: number): number => {
  let count = 0;
  while (text[at + count] === "*") count += 1;
  return count;
};

/**
 * Seçimi vurgu (`size` 1: `*…*`) ya da kalın (`size` 2: `**…**`) yapar. Seçim zaten aynı işaretin içindeyse işaret
 * kalkar; öbür işaretin içindeyse işaret değişir: iki işaret iç içe tanınmaz (markup.ts), "***metin***" sayfada
 * yıldızlarıyla görünürdü. Boş seçimde `placeholder` yazılır ve seçili kalır: kişi üstüne yazar.
 */
export const toggleMark = (text: string, selectionStart: number, selectionEnd: number, size: 1 | 2, placeholder: string): Edit => {
  let [start, end] = trim(text, selectionStart, selectionEnd);
  // İşaretleriyle birlikte seçilmiş metin ("**kalın**" bütünüyle seçili): işaretin içine daralır. İçinde başka yıldız
  // olan seçim ("*bir* ve *iki*") iki ayrı işarettir, daralmaz
  const selected = text.slice(start, end);
  const lead = /^\*{1,2}/.exec(selected)?.[0].length ?? 0;
  const tail = /\*{1,2}$/.exec(selected)?.[0].length ?? 0;
  if (lead > 0 && lead === tail && selected.length > lead * 2 && !selected.slice(lead, -tail).includes("*")) {
    start += lead;
    end -= tail;
  }
  const marker = "*".repeat(size);
  const before = starsBefore(text, start);
  const current = end > start && before === starsAfter(text, end) && (before === 1 || before === 2) ? before : 0;
  if (current > 0) {
    const inner = text.slice(start, end);
    const head = text.slice(0, start - current);
    const rest = text.slice(end + current);
    const open = current === size ? "" : marker;
    const close = open;
    return { value: head + open + inner + close + rest, start: head.length + open.length, end: head.length + open.length + inner.length };
  }
  const inner = end > start ? text.slice(start, end) : placeholder;
  const head = text.slice(0, start) + marker;
  return { value: head + inner + marker + text.slice(end), start: head.length, end: head.length + inner.length };
};

/**
 * Seçimi bağlantı yapar: `[seçim](/adres)`; adres kısmı seçili kalır, kişi yerine gerçek adresi yazar. Boş seçimde
 * bağlantının metni `placeholder`'dır.
 */
export const makeLink = (text: string, selectionStart: number, selectionEnd: number, placeholder: string, address: string): Edit => {
  const [start, end] = trim(text, selectionStart, selectionEnd);
  const label = end > start ? text.slice(start, end) : placeholder;
  const head = `${text.slice(0, start)}[${label}](`;
  return { value: `${head}${address})${text.slice(end)}`, start: head.length, end: head.length + address.length };
};

/** Seçimin yerine `insert` yazar; imleç onun ardında kalır */
export const insertText = (text: string, start: number, end: number, insert: string): Edit => {
  const at = start + insert.length;
  return { value: text.slice(0, start) + insert + text.slice(end), start: at, end: at };
};
