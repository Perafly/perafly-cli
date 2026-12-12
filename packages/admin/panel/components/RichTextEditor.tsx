"use client";

/*
 * Zengin metin alanının düzenleyicisi: paragraf, başlık, kalın, italik, liste ve bağlantı.
 *
 * Değer forma gizli bir girdiyle HTML olarak gider. Kişi metne dokunana kadar o girdi kayıttaki değeri harfi harfine
 * taşır: dokunulmamış alan "değişmedi" sayılır ve yeniden yazılmaz (lib/admin/fields.ts `recordBody`). Dokunulduktan
 * sonra düzenleyicinin içeriği `toHtml` ile sadeleştirilir.
 *
 * Güvenlik sınırı burası değildir: saklanan HTML'i API temizler (izin verilen etiketler dışında her şeyi atar).
 * Buradaki sadeleştirme yalnız kaydedilenin ekranda görünenle aynı olması içindir.
 *
 * Görünüş arayüz takımındandır: beyaz araç çubuğunda simge düğmeleri, altında gri dolgulu yazı alanı (diğer alanlar
 * gibi). Araç düğmeleri fareyle basılınca odağı almaz: metindeki seçim yerinde kalır.
 */
import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent, type MouseEvent } from "react";
import { Button, IconButton, cx } from "../../editor/shell/ui";
import { UI_LANG, formatNumber, texts } from "../../i18n";
import { useSignalChange } from "./changes";
import "../styles/fields.css";

const T = texts({
    tr: {
        toolbar: "Biçim",
        paragraph: "Paragraf",
        heading: "Başlık",
        subheading: "Alt başlık",
        bold: "Kalın",
        italic: "İtalik",
        bullets: "Madde listesi",
        numbers: "Numaralı liste",
        link: "Bağlantı ekle ya da değiştir",
        unlink: "Bağlantıyı kaldır",
        address: "Adres",
        addressHint: "/teklif-al ya da https://…",
        apply: "Uygula",
        cancel: "Vazgeç",
        badLink: "Sitedeki bir sayfa (/teklif-al), bir web adresi, e-posta ya da telefon yazın.",
        placeholder: "Metni buraya yazın…",
        count: (length: number, limit: number) => `${formatNumber(length)} / ${formatNumber(limit)} karakter`,
    },
    en: {
        toolbar: "Formatting",
        paragraph: "Paragraph",
        heading: "Heading",
        subheading: "Subheading",
        bold: "Bold",
        italic: "Italic",
        bullets: "Bulleted list",
        numbers: "Numbered list",
        link: "Add or change link",
        unlink: "Remove link",
        address: "URL",
        addressHint: "/contact or https://…",
        apply: "Apply",
        cancel: "Cancel",
        badLink: "Enter a page on the site (/contact), a web address, an email address or a phone number.",
        placeholder: "Type your text here…",
        count: (length: number, limit: number) => `${formatNumber(length)} / ${formatNumber(limit)} characters`,
    },
});

interface Props {
    id: string;
    /** Gizli girdinin adı (`f.<alan>`). Verilmezse gizli girdi yoktur: değer `onChange` ile bildirilir (iç içe alanlar) */
    name?: string;
    /** Metin her değiştiğinde temizlenmiş HTML (yapılı alanların düzenleyicisi: ./StructuredEditor.tsx) */
    onChange?: (html: string) => void;
    /** Kayıttaki (ya da son gönderilen) HTML */
    value: string;
    disabled: boolean;
    invalid: boolean;
    /** Alanın etiketinin `id`'si */
    labelledBy: string;
    describedBy?: string;
    maxLength?: number;
}

/* ─── HTML sadeleştirme ─── */

/** API'nin sakladığı etiketler (docs/API.md §23.1) */
const KEPT = new Set(["p", "br", "h2", "h3", "h4", "strong", "em", "u", "s", "a", "ul", "ol", "li", "blockquote", "code", "pre", "hr", "img", "figure", "figcaption"]);

/** Tarayıcıların ürettiği, API'nin tanımadığı etiketlerin karşılığı */
const RENAMED: Record<string, string> = { b: "strong", i: "em", strike: "s", del: "s", div: "p", h1: "h2", h5: "h4", h6: "h4" };

const BLOCKS = new Set(["p", "h2", "h3", "h4", "ul", "ol", "blockquote", "pre", "hr", "figure"]);

/** İçeriğiyle birlikte atılanlar: metinleri yazı değildir */
const DROPPED = new Set(["script", "style", "template", "noscript", "iframe", "object", "embed", "svg", "math", "head", "title", "meta", "link"]);

const tagOf = (node: Node): string => (node.nodeType === 1 ? (node as Element).tagName.toLowerCase() : "");

const isBlock = (node: Node): boolean => BLOCKS.has(tagOf(node));

/** Sondaki satır sonu tarayıcının boş satırı ayakta tutmak için koyduğudur */
const dropTrailingBreak = (element: Element): void => {
    while (element.lastChild && tagOf(element.lastChild) === "br") element.lastChild.remove();
};

const isBlank = (element: Element): boolean => !(element.textContent ?? "").trim() && !element.querySelector("img");

const clean = (node: Node, doc: Document): Node[] => {
    // Sabit boşluk tarayıcının art arda boşluklar için koyduğudur; sitede satırların kırılmasını bozar
    if (node.nodeType === 3) return [doc.createTextNode((node.textContent ?? "").replace(/ /g, " "))];
    if (node.nodeType !== 1) return [];
    const source = node as Element;
    const original = source.tagName.toLowerCase();
    if (DROPPED.has(original)) return [];
    const tag = RENAMED[original] ?? original;
    const children = Array.from(source.childNodes).flatMap((child) => clean(child, doc));
    if (!KEPT.has(tag)) return children;
    // İçinde paragraf ya da liste olan `div` ve paragraf kabuktur: içindekiler yerine geçer. Paragrafın içinde liste
    // geçerli HTML değildir; tarayıcı onu okurken paragrafı böler ve boş paragraflar bırakır
    if (tag === "p" && children.some(isBlock)) return children;
    const element = doc.createElement(tag);
    if (tag === "a") {
        const href = source.getAttribute("href");
        if (href) element.setAttribute("href", href);
        if (source.getAttribute("target") === "_blank") element.setAttribute("target", "_blank");
    } else if (tag === "img") {
        for (const attribute of ["src", "alt", "width", "height"]) {
            const value = source.getAttribute(attribute);
            if (value) element.setAttribute(attribute, value);
        }
    }
    element.append(...children);
    return [element];
};

/** Düzenleyicinin içeriği → saklanacak HTML. Boş içerik boş metindir */
export const toHtml = (root: Element): string => {
    const doc = root.ownerDocument;
    const out = doc.createElement("div");
    let paragraph: Element | null = null;
    const flush = () => {
        if (!paragraph) return;
        dropTrailingBreak(paragraph);
        if (!isBlank(paragraph)) out.append(paragraph);
        paragraph = null;
    };
    for (const node of Array.from(root.childNodes).flatMap((child) => clean(child, doc))) {
        if (isBlock(node)) {
            flush();
            const element = node as Element;
            const tag = tagOf(element);
            if (tag === "hr") {
                out.append(element);
                continue;
            }
            if (tag === "p" || tag === "h2" || tag === "h3" || tag === "h4") dropTrailingBreak(element);
            for (const item of Array.from(element.querySelectorAll("li, p"))) dropTrailingBreak(item);
            if (!isBlank(element)) out.append(element);
        } else {
            // Bloğun dışında kalan metin (boş alana yazılan ilk satır) paragraf olur
            paragraph ??= doc.createElement("p");
            paragraph.append(node);
        }
    }
    flush();
    return out.innerHTML;
};

/* ─── Liste komutunun onarımı ─── */

/** Seçimin uçları: bir komut ağacı yeniden kurduktan sonra imleci aynı yere koymak için */
interface Caret {
    startNode: Node;
    startOffset: number;
    endNode: Node;
    endOffset: number;
}

const readCaret = (): Caret | null => {
    const selection = document.getSelection();
    if (!selection || !selection.rangeCount) return null;
    const range = selection.getRangeAt(0);
    return { startNode: range.startContainer, startOffset: range.startOffset, endNode: range.endContainer, endOffset: range.endOffset };
};

const sizeOf = (node: Node): number => (node.nodeType === 3 ? (node.nodeValue ?? "").length : node.childNodes.length);

/**
 * İmleci eski yerine koyar; eski düğümler artık ağaçta değilse `fallback`'in sonuna (boşsa başına). Düzenleyicinin
 * kendisine bağlı bir uç (çocuk sırası) ağaç yeniden kurulunca başka yeri gösterir; o da `fallback`'e düşer.
 */
const placeCaret = (root: Element, caret: Caret | null, fallback: Element | null): void => {
    const selection = document.getSelection();
    if (!selection) return;
    const range = document.createRange();
    const holds = (node: Node): boolean => node !== root && root.contains(node);
    if (caret && holds(caret.startNode) && holds(caret.endNode)) {
        range.setStart(caret.startNode, Math.min(caret.startOffset, sizeOf(caret.startNode)));
        range.setEnd(caret.endNode, Math.min(caret.endOffset, sizeOf(caret.endNode)));
    } else if (fallback) {
        range.selectNodeContents(fallback);
        // Boş maddede imleç, tarayıcının satırı ayakta tutan <br>'sinin önünde durmalıdır
        range.collapse(!(fallback.textContent ?? "").length);
    } else {
        return;
    }
    selection.removeAllRanges();
    selection.addRange(range);
};

/**
 * Chrome ve Safari, imleç bir paragraftayken açılan listeyi paragrafın içine koyar (`<p><ul>…</ul></p>`) ve imleci
 * maddenin başına atar: sonraki Enter maddeyi böler, yazılan metin başa eklenir. Liste paragrafın dışına alınır;
 * paragrafın listeden sonraki metni kendi paragrafında kalır, boşalan paragraf silinir. Taşınan son listeyi döner.
 */
const liftLists = (root: Element): Element | null => {
    let last: Element | null = null;
    for (const list of Array.from(root.querySelectorAll("p > ul, p > ol, h2 > ul, h2 > ol, h3 > ul, h3 > ol, h4 > ul, h4 > ol"))) {
        const holder = list.parentElement;
        if (!holder) continue;
        const rest = holder.cloneNode(false) as Element;
        while (list.nextSibling) rest.append(list.nextSibling);
        holder.after(list);
        if (!isBlank(rest)) list.after(rest);
        if (isBlank(holder)) holder.remove();
        last = list;
    }
    return last;
};

/**
 * Chrome, listeden çıkarılan maddeyi paragrafa koymaz: metni düzenleyicinin doğrudan altında, yazı boyutunu satır içi
 * stille taşıyan bir `<span>` içinde ve ardında bir `<br>` ile bırakır. Bloğun dışında kalan her satır kendi
 * paragrafına alınır, o `span`'ler açılır: düzenleyicide görünen, kaydedilenle (`toHtml`) aynı olur ve listeden çıkan
 * her madde ayrı paragraf olur. Son değişen yeri döner; hiçbir şey değişmediyse `null`.
 */
const settleLoose = (root: Element): Element | null => {
    let touched: Element | null = null;
    // `span` saklanmaz (KEPT); tarayıcının koyduğu her zaman biçim taşıyıcısıdır
    for (const span of Array.from(root.querySelectorAll("span"))) {
        touched = span.parentElement;
        span.replaceWith(...Array.from(span.childNodes));
    }
    let paragraph: Element | null = null;
    for (const node of Array.from(root.childNodes)) {
        const tag = tagOf(node);
        if (BLOCKS.has(tag) || tag === "div") {
            paragraph = null;
            continue;
        }
        // Satır sonu açık paragrafı kapatır
        if (tag === "br" && paragraph) {
            node.remove();
            paragraph = null;
            continue;
        }
        if (!paragraph) {
            // Blokların arasındaki boşluk metin değildir
            if (node.nodeType === 3 && !(node.nodeValue ?? "").trim()) continue;
            paragraph = root.ownerDocument.createElement("p");
            node.before(paragraph);
            touched = paragraph;
        }
        paragraph.append(node);
    }
    return touched;
};

/* ─── Bağlantı adresi ─── */

/** Yazılan adres → `href`; kabul edilmeyen (ör. `javascript:`) için `null` */
export const linkHref = (typed: string): string | null => {
    const value = typed.trim();
    if (!value) return null;
    if (/^(https?:\/\/|mailto:|tel:)/i.test(value)) return value;
    if (value.startsWith("/") && !value.startsWith("//")) return value;
    if (value.startsWith("#")) return value;
    if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(value)) return null;
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return `mailto:${value}`;
    if (/^\+?[\d\s()-]{7,}$/.test(value)) return `tel:${value.replace(/[^\d+]/g, "")}`;
    return /^[^\s/]+\.[^\s/]+/.test(value) ? `https://${value}` : null;
};

/* ─── Araç çubuğu ─── */

type Command = "bold" | "italic" | "insertUnorderedList" | "insertOrderedList" | "unlink";
type Block = "p" | "h2" | "h3";

interface Active {
    block: string;
    bold: boolean;
    italic: boolean;
    bullets: boolean;
    numbers: boolean;
    link: boolean;
}

const INACTIVE: Active = { block: "", bold: false, italic: false, bullets: false, numbers: false, link: false };

/** Fare düğmeye basınca odak düzenleyiciden çıkmasın: seçim yerinde kalır */
const keepSelection = (event: MouseEvent<HTMLButtonElement>) => event.preventDefault();

/** Yazılı araç (Paragraf, Başlık): basılıyken gri dolgulu */
function BlockTool({ label, pressed, onRun }: { label: string; pressed: boolean; onRun: () => void }) {
    return (
        <Button variant={pressed ? "light" : "ghost"} size="sm" aria-pressed={pressed} onMouseDown={keepSelection} onClick={onRun}>
            {label}
        </Button>
    );
}

export function RichTextEditor({ id, name, onChange, value, disabled, invalid, labelledBy, describedBy, maxLength }: Props) {
    const editor = useRef<HTMLDivElement>(null);
    const linkInput = useRef<HTMLInputElement>(null);
    /** Bağlantı kutusu açılırken metindeki seçim ve imlecin içinde durduğu bağlantı */
    const saved = useRef<Range | null>(null);
    const edited = useRef<Element | null>(null);
    // İlk içerik bileşenin ömrü boyunca aynı nesnedir: React düzenlenen metnin üzerine yeniden yazmaz
    const [initial] = useState(() => ({ __html: value }));
    const [html, setHtml] = useState(value);
    const hidden = useRef<HTMLInputElement>(null);
    // Gizli girdi araç düğmeleriyle de değişir (olay doğurmadan): formun değişiklik izlemesine söylenir
    useSignalChange(hidden, html);
    const [active, setActive] = useState<Active>(INACTIVE);
    const [linking, setLinking] = useState(false);
    const [href, setHref] = useState("");
    const [linkError, setLinkError] = useState(false);

    const inside = useCallback((): Range | null => {
        const selection = document.getSelection();
        if (!selection || !selection.rangeCount || !editor.current) return null;
        const range = selection.getRangeAt(0);
        return editor.current.contains(range.commonAncestorContainer) ? range : null;
    }, []);

    /** İmlecin bulunduğu yerde hangi biçimler açık */
    const inspect = useCallback(() => {
        const range = inside();
        if (!range || !editor.current) return setActive(INACTIVE);
        let node: Node | null = range.startContainer;
        let block = "";
        let link = false;
        while (node && node !== editor.current) {
            const tag = tagOf(node);
            if (tag === "a") link = true;
            if (!block && (tag === "p" || tag === "h2" || tag === "h3" || tag === "h4" || tag === "div")) block = tag === "div" ? "p" : tag;
            node = node.parentNode;
        }
        const state = (command: string): boolean => {
            try {
                return document.queryCommandState(command);
            } catch {
                return false;
            }
        };
        setActive({ block, link, bold: state("bold"), italic: state("italic"), bullets: state("insertUnorderedList"), numbers: state("insertOrderedList") });
    }, [inside]);

    // Bildirim işlevi bir başvuruda durur: üst bileşen her çizimde yeni bir işlev verse de olay dinleyicileri yeniden kurulmaz
    const changed = useRef(onChange);
    useEffect(() => {
        changed.current = onChange;
    }, [onChange]);

    const sync = useCallback(() => {
        if (editor.current) {
            const next = toHtml(editor.current);
            setHtml(next);
            changed.current?.(next);
        }
        inspect();
    }, [inspect]);

    useEffect(() => {
        const onSelection = () => {
            if (editor.current && document.activeElement === editor.current) inspect();
        };
        document.addEventListener("selectionchange", onSelection);
        return () => document.removeEventListener("selectionchange", onSelection);
    }, [inspect]);

    useEffect(() => {
        if (linking) linkInput.current?.focus();
    }, [linking]);

    const run = (command: Command | "formatBlock", argument?: string) => {
        const root = editor.current;
        if (!root) return;
        root.focus();
        const caret = readCaret();
        document.execCommand(command, false, argument);
        if (command === "insertUnorderedList" || command === "insertOrderedList") {
            const lifted = liftLists(root);
            if (lifted) placeCaret(root, caret, lifted.querySelector("li:last-child") ?? lifted);
            // Toparlama düğümleri taşır: imleç komutun bıraktığı yerde kalmalı
            const left = readCaret();
            const settled = settleLoose(root);
            if (settled) placeCaret(root, left, settled);
        }
        sync();
    };

    const setBlock = (block: Block) => run("formatBlock", `<${block}>`);

    const openLink = () => {
        const range = inside();
        saved.current = range ? range.cloneRange() : null;
        let node: Node | null = range?.startContainer ?? null;
        edited.current = null;
        while (node && node !== editor.current) {
            if (tagOf(node) === "a") edited.current = node as Element;
            node = node.parentNode;
        }
        setHref(edited.current?.getAttribute("href") ?? "");
        setLinkError(false);
        setLinking(true);
    };

    const closeLink = () => {
        setLinking(false);
        editor.current?.focus();
        const selection = document.getSelection();
        if (saved.current && selection) {
            selection.removeAllRanges();
            selection.addRange(saved.current);
        }
    };

    const applyLink = () => {
        const target = linkHref(href);
        if (!target) return setLinkError(true);
        closeLink();
        const selection = document.getSelection();
        if (edited.current && editor.current?.contains(edited.current)) {
            // İmleç bir bağlantının içindeydi: adresi değişir, metni kalır
            edited.current.setAttribute("href", target);
        } else if (selection && selection.isCollapsed) {
            // Seçili metin yoksa adresin kendisi bağlantı metni olur
            const anchor = document.createElement("a");
            anchor.setAttribute("href", target);
            anchor.textContent = href.trim();
            document.execCommand("insertHTML", false, anchor.outerHTML);
        } else {
            document.execCommand("createLink", false, target);
        }
        sync();
    };

    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "k") {
            event.preventDefault();
            openLink();
        }
    };

    /** Yapıştırılan her şey düz metindir: başka sayfaların biçimi gelmez */
    const onPaste = (event: ClipboardEvent<HTMLDivElement>) => {
        event.preventDefault();
        const text = event.clipboardData.getData("text/plain");
        if (text) document.execCommand("insertText", false, text);
    };

    const length = html.length;
    const nearLimit = maxLength !== undefined && length > maxLength * 0.9;

    return (
        <div className="pfc-rich" data-invalid={invalid || undefined} data-disabled={disabled || undefined}>
            {name ? <input ref={hidden} type="hidden" name={name} value={html} disabled={disabled} /> : null}
            {disabled ? null : (
                <div className="pfc-rich-tools" role="toolbar" aria-label={T.toolbar}>
                    <BlockTool label={T.paragraph} pressed={active.block === "p"} onRun={() => setBlock("p")} />
                    <BlockTool label={T.heading} pressed={active.block === "h2"} onRun={() => setBlock("h2")} />
                    <BlockTool label={T.subheading} pressed={active.block === "h3"} onRun={() => setBlock("h3")} />
                    <span className="pfc-rich-sep" aria-hidden="true" />
                    <IconButton icon="bold" size="sm" label={T.bold} active={active.bold} onMouseDown={keepSelection} onClick={() => run("bold")} />
                    <IconButton icon="italic" size="sm" label={T.italic} active={active.italic} onMouseDown={keepSelection} onClick={() => run("italic")} />
                    <span className="pfc-rich-sep" aria-hidden="true" />
                    <IconButton icon="list" size="sm" label={T.bullets} active={active.bullets} onMouseDown={keepSelection} onClick={() => run("insertUnorderedList")} />
                    <IconButton icon="list-ordered" size="sm" label={T.numbers} active={active.numbers} onMouseDown={keepSelection} onClick={() => run("insertOrderedList")} />
                    <span className="pfc-rich-sep" aria-hidden="true" />
                    <IconButton icon="link" size="sm" label={T.link} keys={["⌘", "K"]} active={active.link || linking} onMouseDown={keepSelection} onClick={openLink} />
                    {active.link ? <IconButton icon="unlink" size="sm" label={T.unlink} onMouseDown={keepSelection} onClick={() => run("unlink")} /> : null}
                </div>
            )}
            {linking ? (
                <div className="pfc-rich-link">
                    <label className="pfc-sublabel" htmlFor={`${id}-link`}>
                        {T.address}
                    </label>
                    <div className={cx("pfs-field", "pfs-field-sm", linkError && "is-invalid")}>
                        <input
                            ref={linkInput}
                            id={`${id}-link`}
                            className="pfs-input"
                            type="text"
                            inputMode="url"
                            value={href}
                            placeholder={T.addressHint}
                            aria-invalid={linkError || undefined}
                            aria-describedby={linkError ? `${id}-link-error` : undefined}
                            onChange={(event) => {
                                setHref(event.target.value);
                                setLinkError(false);
                            }}
                            onKeyDown={(event) => {
                                // Enter formu göndermesin: bağlantıyı uygular
                                if (event.key === "Enter") {
                                    event.preventDefault();
                                    applyLink();
                                } else if (event.key === "Escape") {
                                    event.preventDefault();
                                    closeLink();
                                }
                            }}
                        />
                    </div>
                    <Button size="sm" upper onClick={applyLink}>
                        {T.apply}
                    </Button>
                    <Button variant="outline" size="sm" upper onClick={closeLink}>
                        {T.cancel}
                    </Button>
                    {linkError ? (
                        <p className="pfc-error" id={`${id}-link-error`}>
                            {T.badLink}
                        </p>
                    ) : null}
                </div>
            ) : null}
            <div
                ref={editor}
                id={id}
                className="pfc-rich-body"
                role="textbox"
                aria-multiline="true"
                aria-labelledby={labelledBy}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                aria-disabled={disabled || undefined}
                contentEditable={!disabled}
                suppressContentEditableWarning
                spellCheck
                lang={UI_LANG}
                data-placeholder={T.placeholder}
                dangerouslySetInnerHTML={initial}
                onInput={sync}
                onFocus={() => {
                    // Enter yeni paragraf açsın (bazı tarayıcılarda varsayılan `div`'dir)
                    document.execCommand("defaultParagraphSeparator", false, "p");
                    inspect();
                }}
                onBlur={() => setActive(INACTIVE)}
                onKeyDown={onKeyDown}
                onPaste={onPaste}
                onDrop={(event) => event.preventDefault()}
            />
            {nearLimit ? (
                <p className={cx("pfc-rich-count", length > (maxLength ?? Infinity) && "pfc-rich-count-over")} aria-live="polite">
                    {T.count(length, maxLength ?? 0)}
                </p>
            ) : null}
        </div>
    );
}
