"use client";

/*
 * Metin araç çubuğu: yerinde yazılan metnin üstünde duran beyaz şerit. Soldan sağa, örnek düzenleyicinin sırasıyla:
 * bloğun hizalama dışındaki hızlı alanları (düzey, boyut; türün `quick` listesi), paragraf biçimi (şu anki biçimin adı;
 * açılır listesi `PARA_FORMATS`, kısayolları ⌘⌥1…8), kalın, eğik, yazı rengi, bağlantı, değişken, hizalama, madde
 * işaretli liste, numaralı liste, alıntı ve imleç bir maddedeyken girintiyi azalt / artır, vurgu kalemi (açılır kutuda
 * "Yok" ve altı kalem, örnekleriyle), vurgu, üstü çizili, biçimi temizle; en sağda "Bitti". Paragraf biçimi, listeler,
 * alıntı ve girinti yalnız paragraflarının biçimi olan alandadır (Metin bloğu, ../../core/paras.ts); vurgu kalemi
 * her biçimli alanda. Düz alanda biçim düğmelerinin yerinde "Düz metin" notu durur.
 *
 * Şerit tuvalin belgesindedir ve `position: fixed` durur: ögenin 8 piksel üstünde, üstte yer yoksa altında, her
 * zaman görünüm alanının içinde; sayfa kaydıkça her karede ögenin yerinden okunur. Seçimi elinden almaz: düğmelerine
 * basmak odağı ögede bırakır. Odak isteyen kutular (bağlantı adresi) seçimi birimle hatırlar, iş ona uygulanır
 * (./TextController.ts). Açılır kutuların düğmeleri odağı alır: iş ögenin son seçimine uygulanır, odak ögeye döner.
 */
import { useEffectEvent, useLayoutEffect, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { BLOCKS } from "@site/blocks";
import { VARIABLES } from "@site/text";
import { HIGHLIGHTS } from "../../core/markup";
import { PARA_FORMATS, type ParaStyle } from "../../core/paras";
import { PALETTE_LABELS } from "../../core/theme";
import type { SelectField } from "../../core/types";
import { safeHref } from "../../core/url";
import type { PageLink } from "../../pages/types";
import type { EditorStore } from "../bridge";
import type { IconName } from "../icons";
import { Button, ColorField, cx, IconButton, Menu, Popover, Segmented, SelectBox, TextBox, Tooltip } from "../shell/ui";
import { useStore } from "../useStore";
import type { TextController, ToolbarState } from "./TextController";
import { UI_LANG } from "../lang";

/** Şeridin ögeyle arası ve görünüm alanının kenarıyla en az arası */
const GAP = 8;
const MARGIN = 8;

/** Bağlantı kutusunda en çok kaç sayfa önerilir */
const SUGGESTIONS = 6;

const MOD = typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/.test(navigator.platform) ? "⌘" : "Ctrl";

/** Paragraf biçiminin kısayolu: ⌘⌥ ya da Ctrl+Alt ve biçimin rakamı */
const FORMAT_KEYS: readonly string[] = MOD === "⌘" ? ["⌘", "⌥"] : ["Ctrl", "Alt"];

/** Biçim listesinde olmayan biçimlerin düğmedeki adı (alıntı ve maddelerin kendi düğmeleri vardır) */
const OTHER_STYLES: Partial<Record<ParaStyle, string>> = { quote: "Alıntı", ul: "Madde", ol: "Numaralı madde" };

/** Biçim düğmesinin yazısı: seçimin paragraflarının ortak biçimi; karışıksa "Karışık" */
const styleLabel = (style: ParaStyle | null): string => (style === null ? "Karışık" : (PARA_FORMATS.find((format) => format.style === style)?.label ?? OTHER_STYLES[style] ?? style));

/** Hizalama seçeneklerinin simgeleri; biri eksikse hizalama da seçim kutusudur */
const ALIGN_ICONS: Readonly<Record<string, IconName>> = { left: "align-left", start: "align-left", center: "align-center", right: "align-right", end: "align-right" };

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), Math.max(min, max));

/** Düğmeye basmak seçimi ögeden almasın; doğal seçim kutusu ve yazı kutusu odak alır */
const keepSelection = (event: ReactPointerEvent<HTMLElement> | ReactMouseEvent<HTMLElement>) => {
  const target = event.target as Element;
  if (target.closest("select, input, textarea")) return;
  event.preventDefault();
};

function QuickField({ field, value, onChange }: { field: SelectField; value: string; onChange: (value: string) => void }) {
  const icons = field.name === "align" && field.options.every((option) => ALIGN_ICONS[option.value]);
  if (icons) {
    return <Segmented options={field.options.map((option) => ({ value: option.value, label: option.label, icon: ALIGN_ICONS[option.value] }))} value={value} onChange={onChange} label={field.label} iconOnly size="sm" />;
  }
  return <SelectBox options={field.options} value={value} onChange={onChange} label={field.label} />;
}

/** Vurgu kaleminin seçimi: "Yok" ve altı kalem, her biri küçük bir örnekle */
function HighlightPicker({ current, onPick }: { current: number; onPick: (index: number | null) => void }) {
  return (
    <div className="pfw-hl-list" role="group" aria-label="Vurgu kalemi">
      <Button variant="ghost" size="sm" block className={cx("pfw-hl-option", !current && "is-active")} aria-pressed={!current} onClick={() => onPick(null)}>
        <span className="pfw-hl-sample" aria-hidden="true">
          Abc
        </span>
        Yok
      </Button>
      {HIGHLIGHTS.map((entry, index) => (
        <Button
          key={entry.label}
          variant="ghost"
          size="sm"
          block
          className={cx("pfw-hl-option", current === index + 1 && "is-active")}
          aria-pressed={current === index + 1}
          onClick={() => onPick(index + 1)}
        >
          <span className="pfw-hl-sample" aria-hidden="true">
            <span className={`pf-hl pf-hl-${index + 1}`}>Abc</span>
          </span>
          {entry.label}
        </Button>
      ))}
    </div>
  );
}

function LinkBox({ initial, links, onApply, onRemove }: { initial: string; links: readonly PageLink[]; onApply: (href: string) => void; onRemove: (() => void) | null }) {
  const [draft, setDraft] = useState(initial);
  const [invalid, setInvalid] = useState(false);
  const query = draft.trim().toLocaleLowerCase("tr");
  const suggestions = links.filter((link) => !query || link.href.toLocaleLowerCase("tr").includes(query) || link.label.toLocaleLowerCase("tr").includes(query)).slice(0, SUGGESTIONS);
  const apply = (value: string) => {
    const href = safeHref(value);
    if (href) onApply(href);
    else setInvalid(true);
  };
  return (
    <div className="pfw-link">
      <TextBox
        value={draft}
        onChange={(value) => {
          setDraft(value);
          setInvalid(false);
        }}
        label="Bağlantı adresi"
        placeholder="/sayfa, #bölüm ya da https://…"
        icon="link"
        type="url"
        size="sm"
        invalid={invalid}
        onEnter={() => apply(draft)}
        native
        autoFocus
      />
      {invalid ? (
        <p className="pfw-error" role="alert">
          Geçerli bir adres yazın: /sayfa, #bölüm, https://, mailto: ya da tel:
        </p>
      ) : null}
      {suggestions.length ? <Menu label="Sitenin sayfaları" items={suggestions.map((link) => ({ id: link.href, label: `${link.label} · ${link.href}` }))} onSelect={apply} /> : null}
      <div className="pfw-link-actions">
        {onRemove ? (
          <Button variant="ghost" size="sm" icon="unlink" onClick={onRemove}>
            Bağlantıyı kaldır
          </Button>
        ) : null}
        <Button variant="dark" size="sm" onClick={() => apply(draft)}>
          Uygula
        </Button>
      </div>
    </div>
  );
}

export function TextToolbar({ view, controller, store, links }: { view: ToolbarState; controller: TextController; store: EditorStore; links: readonly PageLink[] }) {
  const bar = useRef<HTMLDivElement>(null);
  const linkButton = useRef<HTMLButtonElement>(null);
  const variableButton = useRef<HTMLButtonElement>(null);
  const formatButton = useRef<HTMLButtonElement>(null);
  const highlightButton = useRef<HTMLButtonElement>(null);
  const [link, setLink] = useState<{ start: number; end: number; href: string } | null>(null);
  const [variables, setVariables] = useState(false);
  const [formats, setFormats] = useState(false);
  const [highlights, setHighlights] = useState(false);
  const theme = useStore(store, (state) => state.theme);
  const { element } = view;

  // Yer: ögenin üstünde, yer yoksa altında, görünüm alanının içinde. Her karede ögenin gerçek yerinden okunur
  useLayoutEffect(() => {
    const node = bar.current;
    if (!node) return;
    const root = element.ownerDocument.documentElement;
    let frame = 0;
    let shown = "";
    const place = () => {
      const rect = element.getBoundingClientRect();
      const width = node.offsetWidth;
      const height = node.offsetHeight;
      const above = rect.top - GAP - height;
      const top = clamp(above >= MARGIN ? above : rect.bottom + GAP, MARGIN, root.clientHeight - height - MARGIN);
      const left = clamp(rect.left, MARGIN, root.clientWidth - width - MARGIN);
      const next = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
      if (next !== shown) node.style.transform = shown = next;
      frame = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [element]);

  const openLink = () => {
    const target = controller.linkTarget();
    if (target) setLink(target);
  };
  // ⌘/Ctrl+K ögenin içinden gelir
  const onLinkKey = useEffectEvent(openLink);
  useEffect(() => controller.onLink(() => onLinkKey()), [controller]);

  const meta = BLOCKS.get(view.type);
  const quick = (meta?.quick ?? []).flatMap((name) => {
    const field = meta?.fields.find((entry) => entry.name === name);
    return field?.type === "select" ? [field] : [];
  });
  const palette = theme.palette.map((color, index) => ({ token: `@${index + 1}`, color, label: PALETTE_LABELS[index] }));
  const { marks, para } = view;
  // Hizalama örnekteki yerinde, bağlantıdan sonra durur; öteki hızlı alanlar şeridin başında
  const align = quick.find((field) => field.name === "align");
  const lead = quick.filter((field) => field !== align);
  const current = styleLabel(para?.style ?? null);

  return (
    <div ref={bar} lang={UI_LANG} className="pfs pfw-bar" data-pfb-ui="" role="toolbar" aria-label="Metin araç çubuğu" onPointerDown={keepSelection} onMouseDown={keepSelection}>
      {lead.length ? (
        <>
          {lead.map((field) => (
            <QuickField key={field.name} field={field} value={String(view.props[field.name] ?? "")} onChange={(value) => controller.quick(field.name, value)} />
          ))}
          <span className="pfw-sep" aria-hidden="true" />
        </>
      ) : null}

      {para ? (
        <>
          <Tooltip label="Paragraf biçimi" side="top">
            <Button
              ref={formatButton}
              variant="ghost"
              size="sm"
              trailing="chevron-down"
              className="pfw-format"
              aria-label={`Paragraf biçimi: ${current}`}
              aria-haspopup="menu"
              aria-expanded={formats}
              onClick={() => setFormats((open) => !open)}
            >
              {current}
            </Button>
          </Tooltip>
          <span className="pfw-sep" aria-hidden="true" />
        </>
      ) : null}

      {view.markup ? (
        <>
          <IconButton icon="bold" label="Kalın" keys={[MOD, "B"]} tip="top" active={Boolean(marks.strong)} onClick={() => controller.toggle("strong")} />
          <IconButton icon="italic" label="Eğik" keys={[MOD, "I"]} tip="top" active={Boolean(marks.em)} onClick={() => controller.toggle("em")} />
          <span className="pfw-color">
            <ColorField label="Yazı rengi" value={marks.color ?? ""} onChange={(value) => controller.color(value)} palette={palette} allowNone />
          </span>
          <IconButton
            ref={linkButton}
            icon="link"
            label={view.collapsed && !view.link ? "Bağlantı (önce metin seçin)" : "Bağlantı"}
            keys={[MOD, "K"]}
            tip="top"
            active={view.link !== null}
            disabled={view.collapsed && !view.link}
            aria-haspopup="dialog"
            aria-expanded={link !== null}
            onClick={openLink}
          />
          <IconButton
            ref={variableButton}
            icon="variable"
            label="Değişken ekle"
            tip="top"
            className={variables ? "is-active" : undefined}
            aria-haspopup="menu"
            aria-expanded={variables}
            onClick={() => setVariables((open) => !open)}
          />
        </>
      ) : (
        <span className="pfw-hint">Düz metin</span>
      )}

      {align ? (
        <>
          <span className="pfw-sep" aria-hidden="true" />
          <QuickField field={align} value={String(view.props[align.name] ?? "")} onChange={(value) => controller.quick(align.name, value)} />
        </>
      ) : null}

      {para ? (
        <>
          <span className="pfw-sep" aria-hidden="true" />
          <IconButton icon="list" label="Madde işaretli liste" tip="top" active={para.style === "ul"} onClick={() => controller.toggleParas("ul")} />
          <IconButton icon="list-ordered" label="Numaralı liste" tip="top" active={para.style === "ol"} onClick={() => controller.toggleParas("ol")} />
          <IconButton icon="quote" label="Alıntı" tip="top" active={para.style === "quote"} onClick={() => controller.toggleParas("quote")} />
          {para.list ? (
            <>
              <IconButton icon="outdent" label="Girintiyi azalt" keys={["⇧", "Tab"]} tip="top" disabled={!para.canOutdent} onClick={() => controller.indent(-1)} />
              <IconButton icon="indent" label="Girintiyi artır" keys={["Tab"]} tip="top" disabled={!para.canIndent} onClick={() => controller.indent(1)} />
            </>
          ) : null}
        </>
      ) : null}

      {view.markup ? (
        <>
          <span className="pfw-sep" aria-hidden="true" />
          <IconButton
            ref={highlightButton}
            icon="highlight"
            label="Vurgu kalemi"
            tip="top"
            active={Boolean(marks.highlight) || highlights}
            aria-haspopup="dialog"
            aria-expanded={highlights}
            onClick={() => setHighlights((open) => !open)}
          />
          <IconButton icon="sparkle" label="Vurgu" tip="top" active={Boolean(marks.mark)} onClick={() => controller.toggle("mark")} />
          <IconButton icon="strike" label="Üstü çizili" tip="top" active={Boolean(marks.strike)} onClick={() => controller.toggle("strike")} />
          <IconButton icon="clearFormat" label="Biçimi temizle" tip="top" disabled={view.collapsed} onClick={() => controller.clear()} />
        </>
      ) : null}

      <span className="pfw-limit" role="status">
        {view.limit ? `En çok ${view.max} karakter` : ""}
      </span>
      <span className="pfw-sep" aria-hidden="true" />
      <Button variant="dark" size="sm" onClick={() => controller.done()}>
        Bitti
      </Button>

      <Popover
        open={link !== null}
        onClose={() => {
          setLink(null);
          controller.focus();
        }}
        anchor={linkButton}
        label="Bağlantı"
        side="bottom"
        align="start"
        width={300}
      >
        {link ? (
          <LinkBox
            initial={link.href}
            links={links}
            onApply={(href) => {
              setLink(null);
              controller.link(link, href);
            }}
            onRemove={
              link.href
                ? () => {
                    setLink(null);
                    controller.link(link, null);
                  }
                : null
            }
          />
        ) : null}
      </Popover>

      <Popover
        open={variables}
        onClose={() => {
          setVariables(false);
          controller.focus();
        }}
        anchor={variableButton}
        label="Değişken ekle"
        side="bottom"
        align="start"
      >
        <Menu
          label="Değişkenler"
          items={VARIABLES.map((entry) => ({ id: entry.name, label: entry.label }))}
          onSelect={(name) => {
            setVariables(false);
            controller.variable(name);
          }}
        />
      </Popover>

      <Popover
        open={formats && para !== null}
        onClose={() => {
          setFormats(false);
          controller.focus();
        }}
        anchor={formatButton}
        label="Paragraf biçimi"
        side="bottom"
        align="start"
      >
        <Menu
          label="Paragraf biçimleri"
          items={PARA_FORMATS.map((format) => ({ id: format.style, label: format.label, keys: [...FORMAT_KEYS, format.key], checked: para?.style === format.style }))}
          onSelect={(id) => {
            setFormats(false);
            const format = PARA_FORMATS.find((entry) => entry.style === id);
            if (format) controller.paraStyle(format.style);
          }}
        />
      </Popover>

      <Popover
        open={highlights && view.markup}
        onClose={() => {
          setHighlights(false);
          controller.focus();
        }}
        anchor={highlightButton}
        label="Vurgu kalemi"
        side="bottom"
        align="start"
      >
        <HighlightPicker
          current={marks.highlight ?? 0}
          onPick={(index) => {
            setHighlights(false);
            controller.highlight(index);
          }}
        />
      </Popover>
    </div>
  );
}
