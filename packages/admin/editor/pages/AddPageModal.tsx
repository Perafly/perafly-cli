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
        title="Sayfa ekle"
        blankLabel="Boş sayfa"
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

const PATH_RULE = "Küçük harf, rakam ve tire; en çok üç parça. Örnek: /kampanyalar";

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
    if (!title) return setProblem({ text: "Sayfaya bir ad verin.", field: "title" });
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
      title="Yeni sayfa"
      onClose={onClose}
      footer={
        <>
          <Button variant="light" onClick={onBack} disabled={busy}>
            Geri
          </Button>
          <Button busy={busy} onClick={submit}>
            Oluştur
          </Button>
        </>
      }
    >
      <p className="pfp-new-lead">
        {item ? `“${item.label}” şablonuyla açılır. Siz yayınlayana dek sitede görünmez.` : "Bir sayfa başlığı ve boş bir bölümle açılır. Siz yayınlayana dek sitede görünmez."}
        {addToMenu ? " Menünün sonuna da eklenir; menüde yayınlanınca görünür." : null}
      </p>
      <Row label="Sayfa adı" stack htmlFor={`${id}-title`} hint={titleError ? <span className="pfp-hint-error">{titleError}</span> : undefined}>
        <TextBox
          id={`${id}-title`}
          value={name}
          onChange={(value) => {
            setName(value);
            if (problem?.field === "title") setProblem(null);
          }}
          label="Sayfa adı"
          placeholder="Örnek: Yaz kampanyası"
          maxLength={PAGE_LIMITS.title}
          invalid={titleError !== null}
          autoFocus
          onEnter={submit}
        />
      </Row>
      <Row label="Adres" stack htmlFor={`${id}-path`} hint={pathError ? <span className="pfp-hint-error">{pathError}</span> : typed === null && path ? `Addan önerildi. ${PATH_RULE}` : PATH_RULE}>
        <TextBox
          id={`${id}-path`}
          value={path}
          onChange={(value) => {
            setTyped(value);
            if (problem?.field === "path") setProblem(null);
          }}
          label="Adres"
          icon="link"
          placeholder="/yeni-sayfa"
          maxLength={PAGE_LIMITS.path}
          invalid={pathError !== null}
          onEnter={submit}
        />
      </Row>
      {problem && problem.field !== "title" && problem.field !== "path" ? <Notice kind="error">{problem.text}</Notice> : null}
    </Modal>
  );
}
