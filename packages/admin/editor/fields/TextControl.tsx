"use client";

/*
 * Metin alanı: tek satırlık girdi ya da kendiliğinden uzayan çok satırlı kutu. `markup` açıksa etiket satırının sağında
 * biçim düğmeleri durur (Vurgu, Kalın, Bağlantı, Değişken); düğmeler girdideki seçimle çalışır. "Değişken" bir menü
 * açar: site ayarlarından gelen değerler (builder/blocks/Rich.tsx `VARIABLES`).
 *
 * Girdi denetimlidir: gösterdiği metin her zaman `value`'dur. Yazarken imlecin yerinde kalması, ebeveynin yazılanı
 * aynı olay içinde saklayıp bileşeni yeni değerle yeniden çizmesine dayanır (React aynı metni girdiye yeniden yazmaz).
 *
 * Paragraflarının biçimi olan alanda (`paras`, Metin bloğu) biçim paragrafın başındaki işarettir (../../core/paras.ts):
 * kutu aynı çok satırlı kutudur, altında işaretleri sayan kısa bir not durur.
 */
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { VARIABLES } from "@site/text";
import { LIMITS, type TextField } from "../../core/types";
import { IconButton, Menu, Popover } from "../shell/ui";
import { insertText, makeLink, toggleMark, type Edit } from "./markupEdit";
import { Box, Shell, asText, describedBy, helpId, type ControlProps } from "./shared";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    linkText: "bağlantı",
    linkAddress: "/adres",
    emphasisText: "vurgu",
    strongText: "kalın",
    parasHelp:
      "Paragrafın başında: # … #### başlık, #p1 büyük, #p3 küçük, #mono eş aralıklı paragraf, > alıntı, - madde, #1 numaralı madde; maddenin önündeki iki boşluk bir girinti.",
    tooLong: (max: number) => `Sığmıyor: en çok ${max} karakter`,
    tools: (label: string) => `${label}: biçim`,
    emphasis: "Vurgu: *metin*",
    strong: "Kalın: **metin**",
    link: "Bağlantı: [metin](/adres)",
    variable: "Değişken: site ayarlarından bir değer",
    variables: "Değişkenler",
  },
  en: {
    linkText: "link",
    linkAddress: "/page",
    emphasisText: "accent",
    strongText: "bold",
    parasHelp:
      "At the start of a paragraph: # … #### heading, #p1 large, #p3 small, #mono monospace paragraph, > quote, - bullet, #1 numbered item; two spaces before a bullet indent it one level.",
    tooLong: (max: number) => `Doesn't fit: maximum ${max} characters`,
    tools: (label: string) => `${label}: formatting`,
    emphasis: "Accent: *text*",
    strong: "Bold: **text**",
    link: "Link: [text](/page)",
    variable: "Variable: a value from site settings",
    variables: "Variables",
  },
});

/** Sayaç, sınırın bu oranı aşılınca görünür */
const COUNT_FROM = 0.8;

/** Çok satırlı kutunun yüksekliği, satır olarak */
const MIN_ROWS = 3;
const MAX_ROWS = 12;

/** "Bağlantı" düğmesinin yazdığı yer tutucular: adres seçili kalır, kişi üstüne yazar */
const LINK_TEXT = T.linkText;
const LINK_ADDRESS = T.linkAddress;

/** Paragraf biçimlerinin işaretleri: paragrafın başına yazılır */
const PARAS_HELP = T.parasHelp;

/** Kısayolun değiştirici tuşu, ipucunda. İpucu yalnız tarayıcıda çizilir: sunucu çiziminde okunmaz */
const modKey = (): string => (typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl");

/**
 * Çok satırlı kutunun yüksekliğini içeriğine göre ayarlar. Ölçü, görünmeyen bir eşinde alınır: kutunun kendisini
 * ölçmek için önce küçültmek, panel sonuna kaydırılmışken kaydırma yerini oynatırdı.
 */
const fit = (area: HTMLTextAreaElement | null, copy: HTMLTextAreaElement | null) => {
  if (!area || !copy) return;
  const style = getComputedStyle(area);
  const line = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.5 || 24;
  const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
  const border = parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
  copy.style.width = `${area.offsetWidth}px`;
  copy.value = area.value;
  const content = copy.scrollHeight - padding;
  const height = Math.min(line * MAX_ROWS, Math.max(line * MIN_ROWS, content));
  area.style.height = `${Math.ceil(height + padding + border)}px`;
  area.style.overflowY = content > line * MAX_ROWS ? "auto" : "hidden";
};

export function TextControl({ field, value, onChange, id }: ControlProps<TextField>) {
  const text = asText(value);
  const multiline = field.multiline === true;
  const max = field.max ?? (multiline ? LIMITS.text : LIMITS.line);
  const lineRef = useRef<HTMLInputElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const copyRef = useRef<HTMLTextAreaElement>(null);
  const varsButton = useRef<HTMLButtonElement>(null);
  /** Düğmenin yazdığı metin girdiye ulaşınca kurulacak seçim */
  const pending = useRef<Edit | null>(null);
  const [varsOpen, setVarsOpen] = useState(false);
  /** Düğmenin yaptığı değişiklik sınıra sığmadıysa etiket satırında kısa not; yalnız verildiği metin dururken görünür */
  const [note, setNote] = useState<{ text: string; value: string } | null>(null);

  const node = (): HTMLInputElement | HTMLTextAreaElement | null => lineRef.current ?? areaRef.current;

  // Düğmenin yazdığı metin girdiye yazıldıktan sonra seçimi kurar. React metni yeniden yazınca imleç sona gider
  useLayoutEffect(() => {
    const want = pending.current;
    const input = node();
    if (!want || !input || input.value !== want.value) return;
    pending.current = null;
    input.focus();
    input.setSelectionRange(want.start, want.end);
  });

  useLayoutEffect(() => {
    if (multiline) fit(areaRef.current, copyRef.current);
  }, [multiline, text]);

  // Panelin eni değişince (ya da kapalı bir liste satırı açılınca) satırlar yeniden kırılır
  useEffect(() => {
    const area = areaRef.current;
    if (!multiline || !area || typeof ResizeObserver === "undefined") return;
    let width = area.offsetWidth;
    const observer = new ResizeObserver(() => {
      if (area.offsetWidth === width) return;
      width = area.offsetWidth;
      fit(area, copyRef.current);
    });
    observer.observe(area);
    return () => observer.disconnect();
  }, [multiline]);

  /** Kişinin klavyeyle yazdığı */
  const write = (next: string) => {
    pending.current = null;
    if (note) setNote(null);
    onChange(next);
  };

  /** Bir düğmenin işi: girdinin şu anki metni ve seçimi üzerinde (girdi odağı kaybetse de seçimini korur) */
  const apply = (make: (current: string, start: number, end: number) => Edit) => {
    const input = node();
    if (!input) return;
    const current = input.value;
    const start = input.selectionStart ?? current.length;
    const end = input.selectionEnd ?? start;
    const edit = make(current, start, end);
    if (edit.value.length > max) {
      setNote({ text: T.tooLong(max), value: text });
      input.focus();
      return;
    }
    if (note) setNote(null);
    if (edit.value === current) {
      input.focus();
      input.setSelectionRange(edit.start, edit.end);
      return;
    }
    pending.current = edit;
    onChange(edit.value);
  };

  const emphasis = () => apply((current, start, end) => toggleMark(current, start, end, 1, T.emphasisText));
  const strong = () => apply((current, start, end) => toggleMark(current, start, end, 2, T.strongText));
  const link = () => apply((current, start, end) => makeLink(current, start, end, LINK_TEXT, LINK_ADDRESS));
  const variable = (name: string) => {
    setVarsOpen(false);
    apply((current, start, end) => insertText(current, start, end, `{${name}}`));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (!field.markup || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
    const key = event.key.toLowerCase();
    if (key === "b") {
      event.preventDefault();
      strong();
    } else if (key === "i") {
      event.preventDefault();
      emphasis();
    }
  };

  // Fareyle basılan düğme odağı girdiden almasın: seçim görünür kalır, yazmaya kalınan yerden devam edilir
  const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault();

  const count = text.length;
  const status =
    note && note.value === text ? (
      <span className="pfe-count pfe-note">{note.text}</span>
    ) : count > max * COUNT_FROM ? (
      <span className="pfe-count" data-state={count > max ? "over" : count === max ? "full" : undefined}>
        {count} / {max}
      </span>
    ) : null;

  const tools = field.markup ? (
    <div className="pfe-tools" role="group" aria-label={T.tools(field.label)}>
      <IconButton icon="sparkle" label={T.emphasis} keys={[modKey(), "I"]} size="sm" tip="top" onMouseDown={keepFocus} onClick={emphasis} aria-keyshortcuts="Control+I Meta+I" aria-controls={id} />
      <IconButton icon="bold" label={T.strong} keys={[modKey(), "B"]} size="sm" tip="top" onMouseDown={keepFocus} onClick={strong} aria-keyshortcuts="Control+B Meta+B" aria-controls={id} />
      <IconButton icon="link" label={T.link} size="sm" tip="top" onMouseDown={keepFocus} onClick={link} aria-controls={id} />
      <IconButton
        ref={varsButton}
        icon="variable"
        label={T.variable}
        size="sm"
        tip="top"
        active={varsOpen}
        onMouseDown={keepFocus}
        onClick={() => setVarsOpen((open) => !open)}
        aria-haspopup="menu"
        aria-expanded={varsOpen}
      />
    </div>
  ) : null;

  const parasHelp = multiline && field.paras === true ? `${id}-paras` : undefined;
  const shared = {
    id,
    value: text,
    maxLength: max,
    placeholder: field.placeholder,
    onKeyDown,
    "aria-describedby": describedBy(parasHelp, helpId(id, field)),
  };

  return (
    <Shell
      id={id}
      field={field}
      labelFor={id}
      aside={
        status || tools ? (
          <>
            {status}
            {tools}
          </>
        ) : null
      }
    >
      {multiline ? (
        <Box multiline>
          <textarea {...shared} ref={areaRef} className="pfe-input pfe-textarea" rows={MIN_ROWS} onChange={(event) => write(event.target.value)} />
          <textarea ref={copyRef} className="pfe-input pfe-textarea pfe-shadow" rows={1} tabIndex={-1} aria-hidden="true" readOnly />
        </Box>
      ) : (
        <Box>
          <input {...shared} ref={lineRef} type="text" className="pfe-input" onChange={(event) => write(event.target.value)} />
        </Box>
      )}
      {parasHelp ? (
        <p className="pfe-help" id={parasHelp}>
          {PARAS_HELP}
        </p>
      ) : null}
      {field.markup ? (
        <Popover open={varsOpen} onClose={() => setVarsOpen(false)} anchor={varsButton} label={T.variables} side="bottom" align="end">
          <Menu label={T.variables} onSelect={variable} items={VARIABLES.map((entry) => ({ id: entry.name, label: entry.label, keys: [`{${entry.name}}`] }))} />
        </Popover>
      ) : null}
    </Shell>
  );
}
