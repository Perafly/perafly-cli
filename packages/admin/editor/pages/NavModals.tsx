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

/** Adres kutusunun altında en çok bu kadar sayfa önerilir */
const SUGGESTIONS = 5;

const HREF_RULE = "Sitenin dışına (https://…), bir sayfaya (/teklif-al), bir bölüme (#form), e-postaya (mailto:) ya da telefona (tel:).";

interface Problem {
  text: string;
  field?: "label" | "href";
}

const fold = (text: string): string => text.toLocaleLowerCase("tr");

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
    if (!name) return setProblem({ text: "Bağlantıya bir ad verin.", field: "label" });
    if (!address) return setProblem({ text: `Bu adres bağlantı olamaz. ${HREF_RULE}`, field: "href" });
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
      title={link ? "Bağlantıyı düzenle" : "Bağlantı ekle"}
      onClose={onClose}
      footer={
        <>
          <Button variant="light" onClick={onClose} disabled={busy}>
            Vazgeç
          </Button>
          <Button busy={busy} onClick={submit}>
            {link ? "Kaydet" : "Ekle"}
          </Button>
        </>
      }
    >
      <p className="pfp-new-lead">Menüde bir sayfa yerine bir adrese giden satır: sitenin dışına, bir bölüme ya da telefona.</p>
      <Row label="Ad" stack htmlFor={`${id}-label`} hint={errorHint(problem, "label")}>
        <TextBox
          id={`${id}-label`}
          value={label}
          onChange={(value) => {
            setLabel(value);
            if (problem?.field === "label") setProblem(null);
          }}
          label="Ad"
          placeholder="Örnek: Kampanyalar"
          maxLength={NAV_LIMITS.label}
          invalid={problem?.field === "label"}
          autoFocus
          onEnter={submit}
        />
      </Row>
      <Row label="Adres" stack htmlFor={`${id}-href`} hint={errorHint(problem, "href", HREF_RULE)}>
        <TextBox
          id={`${id}-href`}
          type="url"
          icon="link"
          value={href}
          onChange={(value) => {
            setHref(value);
            if (problem?.field === "href") setProblem(null);
          }}
          label="Adres"
          placeholder="https://"
          invalid={problem?.field === "href"}
          onEnter={submit}
        />
        {suggestions.length ? (
          <div className="pfp-suggest">
            <Menu label="Sitenin sayfaları" items={suggestions.map((entry) => ({ id: entry.href, label: `${entry.label} · ${entry.href}`, icon: "page" as const }))} onSelect={pick} />
          </div>
        ) : null}
      </Row>
      <Row label="Yeni sekmede aç" info="Açıkken bağlantı ziyaretçinin tarayıcısında yeni bir sekmede açılır." htmlFor={`${id}-blank`}>
        <Toggle id={`${id}-blank`} checked={blank} onChange={setBlank} label="Yeni sekmede aç" />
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
    if (!name) return setProblem({ text: "Açılır menüye bir ad verin.", field: "label" });
    setProblem(null);
    start(async () => {
      const error = await onSave(name);
      if (error) setProblem({ text: error });
    });
  };

  return (
    <Modal
      size="small"
      title={initial === null ? "Açılır menü ekle" : "Açılır menüyü yeniden adlandır"}
      onClose={onClose}
      footer={
        <>
          <Button variant="light" onClick={onClose} disabled={busy}>
            Vazgeç
          </Button>
          <Button busy={busy} onClick={submit}>
            {initial === null ? "Ekle" : "Kaydet"}
          </Button>
        </>
      }
    >
      {initial === null ? <p className="pfp-new-lead">Menüde bir başlık: altında sayfalar ve bağlantılar toplanır. Eklendikten sonra sayfaları içine sürükleyin. İçi boşken sitede görünmez.</p> : null}
      <Row label="Ad" stack htmlFor={`${id}-label`} hint={errorHint(problem, "label")}>
        <TextBox
          id={`${id}-label`}
          value={label}
          onChange={(value) => {
            setLabel(value);
            if (problem?.field === "label") setProblem(null);
          }}
          label="Ad"
          placeholder="Örnek: Kurumsal"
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
