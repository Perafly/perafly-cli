"use client";

/*
 * "Sayfa ekle" penceresi. İki adımdır: önce bir şablon seçilir ya da boş sayfa (şablon penceresi:
 * ../shell/TemplatePicker.tsx), sonra küçük bir pencere sayfanın adını ve adresini sorar. Adres, kişi
 * kendisi yazmadıkça addan önerilir. "Oluştur" sayfayı taslak olarak açar (`createPage`) ve ekran yeni sayfayı seçer.
 * "Ana menü"nün "+"ından açılan pencerede yeni sayfa menünün sonuna da eklenir (`addToMenu`), ekran ondan sonra geçer.
 *
 * İkinci adımda şablon penceresi kapanır: iki kalıp pencere kardeş olarak açık kalsa odak hapisleri birbirini iter.
 * "Geri" şablon penceresini yeniden açar.
 */
import { usePathname, useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition } from "react";
import { createPage } from "../../actions/pageActions";
import { siteData, slugify, type SiteSource } from "@site/data";
import { newId } from "../../core/ids";
import { PAGE_LIMITS, normalizePath } from "../../core/page";
import type { SiteTheme } from "../../core/theme";
import { pathProblem } from "../../pages/paths";
import { PAGE_CATEGORIES, PAGE_TEMPLATES } from "@site/templates";
import { buildPage } from "../../templates";
import { TemplatePicker, type PickerGroup, type PickerItem } from "../shell/TemplatePicker";
import { Button, Modal, Notice, Row, TextBox } from "../shell/ui";
import { call, fieldOf } from "./call";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    title: "Sayfa ekle",
    blank: "Boş sayfa",
    pathRule: "Küçük harf, rakam ve tire; en çok üç parça. Örnek: /kampanyalar",
    noName: "Sayfaya bir ad verin.",
    heading: "Yeni sayfa",
    back: "Geri",
    create: "Oluştur",
    fromTemplate: (template: string) => `“${template}” şablonuyla açılır. Siz yayınlayana dek sitede görünmez.`,
    fromBlank: "Bir sayfa başlığı ve boş bir bölümle açılır. Siz yayınlayana dek sitede görünmez.",
    toMenu: " Menünün sonuna da eklenir; menüde yayınlanınca görünür.",
    name: "Sayfa adı",
    namePlaceholder: "Örnek: Yaz kampanyası",
    path: "Adres",
    suggested: (rule: string) => `Addan önerildi. ${rule}`,
    pathPlaceholder: "/yeni-sayfa",
  },
  en: {
    title: "Add page",
    blank: "Blank page",
    pathRule: "Lowercase letters, digits and hyphens; up to three parts. Example: /campaigns",
    noName: "Give the page a name.",
    heading: "New page",
    back: "Back",
    create: "Create",
    fromTemplate: (template: string) => `Opens with the “${template}” template. It won't appear on the site until you publish it.`,
    fromBlank: "Opens with a page title and an empty section. It won't appear on the site until you publish it.",
    toMenu: " It's also added to the end of the menu and shows there once published.",
    name: "Page name",
    namePlaceholder: "Example: Summer sale",
    path: "URL",
    suggested: (rule: string) => `Suggested from the name. ${rule}`,
    pathPlaceholder: "/new-page",
  },
});

export interface AddPageModalProps {
  /** Sitenin içeriği: küçük resimlerdeki bloklar bununla çizilir */
  source: SiteSource;
  /** Sitenin kayıtlı stilleri */
  theme: SiteTheme;
  onClose: () => void;
  /** Verilirse sayfa oluşunca menüye eklenir (adresiyle); hatasını ekran gösterir, sayfa yine açılır */
  addToMenu?: (path: string) => Promise<void>;
}

/** Şablonların küçük resimleri: bloklar bir kez, yeni kimliklerle kurulur */
const buildGroups = (): PickerGroup[] =>
  PAGE_CATEGORIES.map((category) => ({
    id: category.id,
    label: category.label,
    items: PAGE_TEMPLATES.filter((template) => template.category === category.id).map((template) => ({
      id: template.id,
      label: template.label,
      description: template.description,
      blocks: buildPage(template, newId),
    })),
  }));

export function AddPageModal({ source, theme, onClose, addToMenu }: AddPageModalProps) {
  const [groups] = useState(buildGroups);
  const data = useMemo(() => siteData(source), [source]);
  /** `null`: şablon seçiliyor; `{ item: null }`: boş sayfa */
  const [choice, setChoice] = useState<{ item: PickerItem | null } | null>(null);
  if (choice === null) {
    return (
      <TemplatePicker
        title={T.title}
        blankLabel={T.blank}
        groups={groups}
        onBlank={() => setChoice({ item: null })}
        onPick={(item) => setChoice({ item })}
        onClose={onClose}
        data={data}
        theme={theme}
      />
    );
  }
  return <NameStep item={choice.item} onBack={() => setChoice(null)} onClose={onClose} addToMenu={addToMenu} />;
}

/** Addan önerilen adres: "Yaz Kampanyası" → "/yaz-kampanyasi" (bir parçanın sınırına kırpılır) */
const suggest = (name: string): string => {
  const slug = slugify(name).slice(0, PAGE_LIMITS.segment).replace(/-+$/, "");
  return slug ? `/${slug}` : "";
};

const PATH_RULE = T.pathRule;

interface Problem {
  text: string;
  field?: string;
}

function NameStep({ item, onBack, onClose, addToMenu }: { item: PickerItem | null; onBack: () => void; onClose: () => void; addToMenu?: (path: string) => Promise<void> }) {
  const router = useRouter();
  const pathname = usePathname();
  const id = useId();
  const [name, setName] = useState("");
  /** Kişinin yazdığı adres; `null` iken addan önerilir */
  const [typed, setTyped] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, start] = useTransition();

  const path = typed ?? suggest(name);
  const pathIssue = path.trim() ? pathProblem(normalizePath(path)) : null;
  const titleError = problem?.field === "title" ? problem.text : null;
  const pathError = problem?.field === "path" ? problem.text : pathIssue;

  const submit = () => {
    if (busy) return;
    const title = name.trim();
    if (!title) return setProblem({ text: T.noName, field: "title" });
    if (pathIssue) return setProblem({ text: pathIssue, field: "path" });
    const raw = path.trim();
    setProblem(null);
    start(async () => {
      // Boş adres: sunucu addan türetir
      const answer = await call(() => createPage({ title, path: raw ? (normalizePath(raw) ?? raw) : undefined, template: item?.id ?? null }));
      if (!answer.ok) {
        setProblem({ text: answer.error, field: fieldOf(answer) });
        return;
      }
      await addToMenu?.(answer.path);
      onClose();
      router.push(`${pathname}?id=${encodeURIComponent(answer.id)}`);
    });
  };

  return (
    <Modal
      size="small"
      title={T.heading}
      onClose={onClose}
      footer={
        <>
          <Button variant="light" onClick={onBack} disabled={busy}>
            {T.back}
          </Button>
          <Button busy={busy} onClick={submit}>
            {T.create}
          </Button>
        </>
      }
    >
      <p className="pfp-new-lead">
        {item ? T.fromTemplate(item.label) : T.fromBlank}
        {addToMenu ? T.toMenu : null}
      </p>
      <Row label={T.name} stack htmlFor={`${id}-title`} hint={titleError ? <span className="pfp-hint-error">{titleError}</span> : undefined}>
        <TextBox
          id={`${id}-title`}
          value={name}
          onChange={(value) => {
            setName(value);
            if (problem?.field === "title") setProblem(null);
          }}
          label={T.name}
          placeholder={T.namePlaceholder}
          maxLength={PAGE_LIMITS.title}
          invalid={titleError !== null}
          autoFocus
          onEnter={submit}
        />
      </Row>
      <Row label={T.path} stack htmlFor={`${id}-path`} hint={pathError ? <span className="pfp-hint-error">{pathError}</span> : typed === null && path ? T.suggested(PATH_RULE) : PATH_RULE}>
        <TextBox
          id={`${id}-path`}
          value={path}
          onChange={(value) => {
            setTyped(value);
            if (problem?.field === "path") setProblem(null);
          }}
          label={T.path}
          icon="link"
          placeholder={T.pathPlaceholder}
          maxLength={PAGE_LIMITS.path}
          invalid={pathError !== null}
          onEnter={submit}
        />
      </Row>
      {problem && problem.field !== "title" && problem.field !== "path" ? <Notice kind="error">{problem.text}</Notice> : null}
    </Modal>
  );
}
