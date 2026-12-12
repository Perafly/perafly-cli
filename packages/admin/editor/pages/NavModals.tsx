"use client";

/*
 * Menünün pencereleri (Sayfalar ekranı, "Ana menü"): bağlantı (ad, adres, yeni sekmede aç) ve açılır menü (ad). Ekleme
 * ve düzenleme aynı penceredir. Kaydı pencereyi açan yapar (`onSave`: hata metni ya da başarıda `null`); kayıt sürerken
 * düğme meşguldür, hata pencerede görünür ve pencere açık kalır, başarıda pencereyi açan kapatır.
 *
 * Ad ve adres menünün kuralından geçer (../../core/nav.ts `navLabel`, ../../core/url.ts `safeHref`): kaydedilen
 * menü sunucuda aynı kurallarla yeniden doğrulanır, geçersiz satır sessizce atılmasın diye burada söylenir.
 */
import { useId, useState, useTransition } from "react";
import { NAV_LIMITS, navLabel, type NavLink } from "../../core/nav";
import { safeHref } from "../../core/url";
import type { PageLink } from "../../pages/types";
import { Button, Menu, Modal, Notice, Row, TextBox, Toggle } from "../shell/ui";
import { lower, texts } from "../../i18n";

const T = texts({
  tr: {
    hrefRule: "Sitenin dışına (https://…), bir sayfaya (/teklif-al), bir bölüme (#form), e-postaya (mailto:) ya da telefona (tel:).",
    linkNoName: "Bağlantıya bir ad verin.",
    badHref: (rule: string) => `Bu adres bağlantı olamaz. ${rule}`,
    editLink: "Bağlantıyı düzenle",
    addLink: "Bağlantı ekle",
    cancel: "Vazgeç",
    save: "Kaydet",
    add: "Ekle",
    linkLead: "Menüde bir sayfa yerine bir adrese giden satır: sitenin dışına, bir bölüme ya da telefona.",
    name: "Ad",
    linkPlaceholder: "Örnek: Kampanyalar",
    href: "Adres",
    pages: "Sitenin sayfaları",
    blank: "Yeni sekmede aç",
    blankInfo: "Açıkken bağlantı ziyaretçinin tarayıcısında yeni bir sekmede açılır.",
    folderNoName: "Açılır menüye bir ad verin.",
    addFolder: "Açılır menü ekle",
    renameFolder: "Açılır menüyü yeniden adlandır",
    folderLead: "Menüde bir başlık: altında sayfalar ve bağlantılar toplanır. Eklendikten sonra sayfaları içine sürükleyin. İçi boşken sitede görünmez.",
    folderPlaceholder: "Örnek: Kurumsal",
  },
  en: {
    hrefRule: "Another site (https://…), a page (/contact), a section (#form), an email address (mailto:) or a phone number (tel:).",
    linkNoName: "Give the link a name.",
    badHref: (rule: string) => `This URL can't be used as a link. ${rule}`,
    editLink: "Edit link",
    addLink: "Add link",
    cancel: "Cancel",
    save: "Save",
    add: "Add",
    linkLead: "A menu item that goes to a URL instead of a page: another site, a section or a phone number.",
    name: "Name",
    linkPlaceholder: "Example: Campaigns",
    href: "URL",
    pages: "Site pages",
    blank: "Open in a new tab",
    blankInfo: "When on, the link opens in a new tab in the visitor's browser.",
    folderNoName: "Give the dropdown a name.",
    addFolder: "Add dropdown",
    renameFolder: "Rename dropdown",
    folderLead: "A heading in the menu that groups pages and links under it. After adding it, drag pages into it. It doesn't show on the site while it's empty.",
    folderPlaceholder: "Example: Company",
  },
});

/** Adres kutusunun altında en çok bu kadar sayfa önerilir */
const SUGGESTIONS = 5;

const HREF_RULE = T.hrefRule;

interface Problem {
  text: string;
  field?: "label" | "href";
}

const fold = (text: string): string => lower(text);

const errorHint = (problem: Problem | null, field: NonNullable<Problem["field"]>, otherwise?: string) => (problem && problem.field === field ? <span className="pfp-hint-error">{problem.text}</span> : otherwise);

/** Bağlantı penceresi. `link` verilmişse onu düzenler; `links` adres kutusunda önerilen site sayfalarıdır */
export function LinkModal({ link, links, onSave, onClose }: { link: NavLink | null; links: readonly PageLink[]; onSave: (link: NavLink) => Promise<string | null>; onClose: () => void }) {
  const id = useId();
  const [label, setLabel] = useState(link?.label ?? "");
  const [href, setHref] = useState(link?.href ?? "");
  const [blank, setBlank] = useState(link?.blank === true);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, start] = useTransition();

  const query = fold(href.trim());
  const suggestions = query ? links.filter((entry) => entry.href !== href.trim() && (fold(entry.href).includes(query) || fold(entry.label).includes(query))).slice(0, SUGGESTIONS) : [];

  const submit = () => {
    if (busy) return;
    const name = navLabel(label);
    const address = safeHref(href);
    if (!name) return setProblem({ text: T.linkNoName, field: "label" });
    if (!address) return setProblem({ text: T.badHref(HREF_RULE), field: "href" });
    setProblem(null);
    start(async () => {
      const error = await onSave(blank ? { kind: "link", label: name, href: address, blank: true } : { kind: "link", label: name, href: address });
      if (error) setProblem({ text: error });
    });
  };

  const pick = (value: string) => {
    const page = links.find((entry) => entry.href === value);
    setHref(value);
    if (page && !label.trim()) setLabel(page.label);
    if (problem?.field) setProblem(null);
  };

  return (
    <Modal
      size="small"
      title={link ? T.editLink : T.addLink}
      onClose={onClose}
      footer={
        <>
          <Button variant="light" onClick={onClose} disabled={busy}>
            {T.cancel}
          </Button>
          <Button busy={busy} onClick={submit}>
            {link ? T.save : T.add}
          </Button>
        </>
      }
    >
      <p className="pfp-new-lead">{T.linkLead}</p>
      <Row label={T.name} stack htmlFor={`${id}-label`} hint={errorHint(problem, "label")}>
        <TextBox
          id={`${id}-label`}
          value={label}
          onChange={(value) => {
            setLabel(value);
            if (problem?.field === "label") setProblem(null);
          }}
          label={T.name}
          placeholder={T.linkPlaceholder}
          maxLength={NAV_LIMITS.label}
          invalid={problem?.field === "label"}
          autoFocus
          onEnter={submit}
        />
      </Row>
      <Row label={T.href} stack htmlFor={`${id}-href`} hint={errorHint(problem, "href", HREF_RULE)}>
        <TextBox
          id={`${id}-href`}
          type="url"
          icon="link"
          value={href}
          onChange={(value) => {
            setHref(value);
            if (problem?.field === "href") setProblem(null);
          }}
          label={T.href}
          placeholder="https://"
          invalid={problem?.field === "href"}
          onEnter={submit}
        />
        {suggestions.length ? (
          <div className="pfp-suggest">
            <Menu label={T.pages} items={suggestions.map((entry) => ({ id: entry.href, label: `${entry.label} · ${entry.href}`, icon: "page" as const }))} onSelect={pick} />
          </div>
        ) : null}
      </Row>
      <Row label={T.blank} info={T.blankInfo} htmlFor={`${id}-blank`}>
        <Toggle id={`${id}-blank`} checked={blank} onChange={setBlank} label={T.blank} />
      </Row>
      {problem && !problem.field ? (
        <div className="pfp-confirm-error">
          <Notice kind="error">{problem.text}</Notice>
        </div>
      ) : null}
    </Modal>
  );
}

/** Açılır menü penceresi: yalnız adı. `label` verilmişse yeniden adlandırır */
export function FolderModal({ label: initial, onSave, onClose }: { label: string | null; onSave: (label: string) => Promise<string | null>; onClose: () => void }) {
  const id = useId();
  const [label, setLabel] = useState(initial ?? "");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, start] = useTransition();

  const submit = () => {
    if (busy) return;
    const name = navLabel(label);
    if (!name) return setProblem({ text: T.folderNoName, field: "label" });
    setProblem(null);
    start(async () => {
      const error = await onSave(name);
      if (error) setProblem({ text: error });
    });
  };

  return (
    <Modal
      size="small"
      title={initial === null ? T.addFolder : T.renameFolder}
      onClose={onClose}
      footer={
        <>
          <Button variant="light" onClick={onClose} disabled={busy}>
            {T.cancel}
          </Button>
          <Button busy={busy} onClick={submit}>
            {initial === null ? T.add : T.save}
          </Button>
        </>
      }
    >
      {initial === null ? <p className="pfp-new-lead">{T.folderLead}</p> : null}
      <Row label={T.name} stack htmlFor={`${id}-label`} hint={errorHint(problem, "label")}>
        <TextBox
          id={`${id}-label`}
          value={label}
          onChange={(value) => {
            setLabel(value);
            if (problem?.field === "label") setProblem(null);
          }}
          label={T.name}
          placeholder={T.folderPlaceholder}
          maxLength={NAV_LIMITS.label}
          invalid={problem?.field === "label"}
          autoFocus
          onEnter={submit}
        />
      </Row>
      {problem && !problem.field ? (
        <div className="pfp-confirm-error">
          <Notice kind="error">{problem.text}</Notice>
        </div>
      ) : null}
    </Modal>
  );
}
