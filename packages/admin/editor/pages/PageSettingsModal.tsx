"use client";

/*
 * Sayfa ayarları penceresi (Sayfalar ekranında satırın çarkı): başlık, menü adı, adres, üst ve alt bilginin görünmesi,
 * arama motoru açıklaması, paylaşım görseli; yayın durumu, çoğaltma, silme. Belgeye (bloklara) dokunmaz.
 *
 * Ayarlar pencerede bir taslakta tutulur ve "Kaydet" ile hepsi birlikte yazılır (`savePageSettings`). Menü adı sayfanın
 * değil menünün parçasıdır (../../core/nav.ts `titles`): değiştiyse aynı "Kaydet" önce menüyü yazar (`saveNav`), sayfanın
 * bugünkü adresiyle; adres de değişiyorsa sunucu menü adını yeni adrese kendisi taşır. Menü site ayarlarında durur:
 * sayfa ayarları kaydedilemese de (deneme modu, rol) menü adı rol site ayarlarını kaydedebiliyorsa kaydedilir.
 * Yayınlama, çoğaltma ve silme taslağı beklemez: sayfanın kayıtlı hâline hemen uygulanır (`managePage`,
 * `duplicatePage`).
 *
 * Kaydedilemeyen durumda (deneme modu ya da rol izin vermiyor) ayarlar görünür ama girdiler kilitlidir. Kilit bir
 * `<fieldset disabled>`tir: içindeki bütün girdileri (metin kutusu, alan denetimi, anahtar) tarayıcı birlikte kapatır.
 */
import { usePathname, useRouter } from "next/navigation";
import { useId, useOptimistic, useState, useTransition, type ReactNode } from "react";
import { duplicatePage, managePage, savePageSettings, type PageRef } from "../../actions/pageActions";
import { saveNav } from "../../actions/siteActions";
import { NAV_LIMITS, navLabel, navPaths, withTitle, type SiteNav } from "../../core/nav";
import { PAGE_LIMITS, normalizePath } from "../../core/page";
import type { PageSettings } from "../../core/state";
import type { Field, ImageValue } from "../../core/types";
import { safeSrc } from "../../core/url";
import { pathProblem } from "../../pages/paths";
import type { PageRights, PageSummary } from "../../pages/types";
import { FieldControl } from "../fields/FieldControl";
import { Icon } from "../icons";
import { ActionRow, Button, Modal, Notice, Row, Tabs, TextBox, Toggle, cx } from "../shell/ui";
import { call, fieldOf } from "./call";
import { ConfirmModal } from "./Confirm";

export interface PageSettingsModalProps {
  page: PageSummary;
  /** Sayfa sağdaki önizlemede açık: silinirse ekran ana sayfaya döner */
  selected: boolean;
  /** Sitenin adı ve adresi: önizleme kartları için */
  site: { name: string; url: string };
  /** `pages` koleksiyonu açık; değilse hiçbir şey kaydedilemez */
  available: boolean;
  /** Koleksiyonda taslak var: sayfa yayına alınabilir ve yayından kaldırılabilir */
  drafts: boolean;
  rights: PageRights;
  /** Sitenin menüsü: sayfanın menü adı oradadır */
  nav: SiteNav;
  /** Rol menüyü kaydedebiliyor (site ayarları); sayfaların kaydedilip kaydedilemediğinden bağımsızdır */
  navWritable: boolean;
  onClose: () => void;
  /** Pencere kapanırken bırakılan ileti (silindi, varsayılana döndü): ekran gösterir */
  onNotice: (text: string) => void;
  /** Pencerenin açıldığı sekme; verilmezse "Genel" */
  tab?: Tab;
}

export type Tab = "general" | "navigation" | "seo" | "social" | "advanced";

const TABS: readonly { id: Tab; label: string }[] = [
  { id: "general", label: "Genel" },
  { id: "navigation", label: "Gezinme" },
  { id: "seo", label: "SEO" },
  { id: "social", label: "Paylaşım görseli" },
  { id: "advanced", label: "Gelişmiş" },
];

/** Sunucunun adını verdiği hatalı alan hangi sekmede (`menu`: menü adı, menünün kaydından) */
const TAB_OF: Readonly<Record<string, Tab>> = { title: "general", menu: "general", path: "general", hideHeader: "navigation", hideFooter: "navigation", description: "seo", noindex: "seo", image: "social" };

const IMAGE_FIELD: Field = { type: "image", name: "image", label: "Paylaşım görseli" };

const sameSettings = (a: PageSettings, b: PageSettings): boolean =>
  a.title === b.title &&
  a.path === b.path &&
  a.description === b.description &&
  a.noindex === b.noindex &&
  a.image.src === b.image.src &&
  a.image.alt === b.image.alt &&
  a.hideHeader === b.hideHeader &&
  a.hideFooter === b.hideFooter;

/** Görsel denetiminin verdiği değer güvenilmez: biçimi burada sabitlenir */
const asImage = (value: unknown): ImageValue => {
  const given = typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  return { src: typeof given.src === "string" ? given.src : "", alt: typeof given.alt === "string" ? given.alt : "" };
};

/** Adres çubuğundaki gibi: "europcarmanlift.com" */
const hostOf = (url: string): string => {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
};

/** Kayıtlı ayarlar; yerleşik sayfanın adresi her zaman kendi adresidir */
const savedOf = (page: PageSummary): PageSettings => (page.builtin ? { ...page.settings, path: page.path } : page.settings);

interface Problem {
  text: string;
  field?: string;
}

/** İçindeki bütün girdileri birlikte kilitler; kilitliyken yazı soluk görünür */
function Lock({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <fieldset className="pfp-lock" disabled={on}>
      {children}
    </fieldset>
  );
}

export function PageSettingsModal({ page, selected, site, available, drafts, rights, nav, navWritable, onClose, onNotice, tab: firstTab = "general" }: PageSettingsModalProps) {
  const router = useRouter();
  const pathname = usePathname();
  const id = useId();
  const [tab, setTab] = useState<Tab>(firstTab);
  const [draft, setDraft] = useState<PageSettings>(() => savedOf(page));
  /** Menü adı: boşsa sayfa menüde kendi adıyla durur */
  const [menuName, setMenuName] = useState(() => nav.titles[page.path] ?? "");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [saving, startSave] = useTransition();
  const [working, startWork] = useTransition();

  const writable = available && rights.update;
  const dirty = !sameSettings(draft, savedOf(page));
  const menuDirty = navLabel(menuName) !== (nav.titles[page.path] ?? "");
  /** Kaydet'in yazacakları: kişinin değiştirebildiği ve değiştirdiği */
  const settingsChanged = writable && dirty;
  const menuChanged = navWritable && menuDirty;
  const inMenu = navPaths(nav).has(page.path);
  const live = page.status === "published" || page.status === "changed";
  const [shownLive, setShownLive] = useOptimistic(live);
  const ref: PageRef = { builtin: page.builtin ? page.path : null, id: page.builtin ? null : page.recordId };

  const normalized = normalizePath(draft.path);
  const pathIssue = page.builtin ? null : pathProblem(normalized);
  const moved = !page.builtin && live && normalized !== null && normalized !== page.path;
  const title = draft.title.trim() || page.name;
  const host = hostOf(site.url);

  const edit = (patch: Partial<PageSettings>) => {
    setDraft((before) => ({ ...before, ...patch }));
    setNotice(null);
  };

  const fail = (next: Problem) => {
    setProblem(next);
    setNotice(null);
    const where = next.field ? TAB_OF[next.field] : undefined;
    if (where) setTab(where);
  };

  const save = () => {
    if (!settingsChanged && !menuChanged) return;
    const cleanTitle = draft.title.trim();
    if (settingsChanged && !cleanTitle) return fail({ text: "Sayfa başlığı boş olamaz.", field: "title" });
    if (settingsChanged && pathIssue) return fail({ text: pathIssue, field: "path" });
    const settings: PageSettings | null = settingsChanged ? { ...draft, title: cleanTitle, path: page.builtin ? page.path : (normalized ?? draft.path), description: draft.description.trim() } : null;
    const menu = menuChanged ? withTitle(nav, page.path, menuName) : null;
    setProblem(null);
    startSave(async () => {
      // Önce menü adı, sayfanın bugünkü adresiyle: adres de değişiyorsa sunucu onu sayfayla birlikte taşır
      if (menu) {
        const answer = await call(() => saveNav(menu));
        if (!answer.ok) {
          fail({ text: `Menü adı kaydedilemedi. ${answer.error}`, field: "menu" });
          return;
        }
      }
      if (settings) {
        const answer = await call(() => savePageSettings({ ...ref, page: settings }));
        if (!answer.ok) {
          fail({ text: answer.error, field: fieldOf(answer) });
          return;
        }
      }
      onClose();
      router.refresh();
    });
  };

  const setLive = (next: boolean) => {
    setProblem(null);
    setNotice(null);
    startWork(async () => {
      setShownLive(next);
      const answer = await call(() => managePage(next ? "publish" : "unpublish", page.path));
      if (!answer.ok) {
        setProblem({ text: answer.error });
        return;
      }
      setNotice(answer.notice);
      router.refresh();
    });
  };

  const duplicate = () => {
    setProblem(null);
    setNotice(null);
    startWork(async () => {
      const answer = await call(() => duplicatePage(ref));
      if (!answer.ok) {
        setProblem({ text: answer.error });
        return;
      }
      onClose();
      router.push(`${pathname}?id=${encodeURIComponent(answer.id)}`);
    });
  };

  const remove = async (): Promise<string | null> => {
    const answer = await call(() => managePage("delete", page.path));
    if (!answer.ok) return answer.error;
    onNotice(answer.notice);
    onClose();
    // Yerleşik sayfa yerinde kalır (koddaki hâline döner); silinen sayfa seçiliyse ana sayfaya dönülür
    if (selected && !page.builtin) router.push(pathname);
    else router.refresh();
    return null;
  };

  const resettable = page.builtin && page.recordId !== null;
  const deletable = !page.builtin || resettable;
  const canDelete = available && rights.delete;
  const label = TABS.find((entry) => entry.id === tab)?.label ?? "";

  return (
    <Modal
      size="medium"
      title="Sayfa ayarları"
      onClose={onClose}
      aside={
        <>
          <p className="pfp-set-page">
            <span className="pfp-set-name">{page.name}</span>
            <span className="pfp-set-path">{page.path}</span>
          </p>
          <Tabs label="Ayar bölümleri" value={tab} onChange={setTab} tabs={TABS} />
        </>
      }
      footer={
        <Button busy={saving} disabled={!settingsChanged && !menuChanged} onClick={save}>
          Kaydet
        </Button>
      }
    >
      <div role="tabpanel" aria-label={label} className="pfp-set">
        <h3 className="pfp-set-h">{label}</h3>

        {writable ? null : (
          <div className="pfp-set-notice">
            <Notice kind="info">
              {available ? "Rolünüz sayfa ayarlarını değiştiremiyor: ayarları görebilirsiniz ama kaydedemezsiniz." : "Deneme modu: sayfalar bu projede henüz kaydedilemiyor. Ayarları görebilirsiniz ama değiştiremezsiniz."}
              {navWritable ? " Menü adı yine de kaydedilir." : null}
            </Notice>
          </div>
        )}
        {problem ? (
          <div className="pfp-set-notice">
            <Notice kind="error" onClose={() => setProblem(null)}>
              {problem.text}
            </Notice>
          </div>
        ) : null}
        {notice ? (
          <div className="pfp-set-notice">
            <Notice kind="ok" onClose={() => setNotice(null)}>
              {notice}
            </Notice>
          </div>
        ) : null}

        {tab === "general" ? (
          <>
            <Row label="Sayfa başlığı" info="Tarayıcı sekmesinde ve arama sonuçlarında görünür." stack htmlFor={`${id}-title`}>
              <Lock on={!writable}>
                <TextBox id={`${id}-title`} value={draft.title} onChange={(value) => edit({ title: value })} label="Sayfa başlığı" maxLength={PAGE_LIMITS.title} invalid={problem?.field === "title"} />
              </Lock>
            </Row>
            <Row
              label="Menü adı"
              info="Sayfanın sitenin menüsündeki adı. Boş bırakılırsa sayfanın adı görünür."
              stack
              htmlFor={`${id}-menu`}
              hint={navWritable ? (inMenu ? undefined : "Sayfa şu an menüde değil: bu ad, sayfa menüye eklenince görünür.") : "Rolünüz menüyü değiştiremiyor."}
            >
              <Lock on={!navWritable}>
                <TextBox
                  id={`${id}-menu`}
                  value={menuName}
                  onChange={(value) => {
                    setMenuName(value);
                    setNotice(null);
                  }}
                  label="Menü adı"
                  placeholder={page.builtin ? page.name : draft.title.trim() || page.name}
                  maxLength={NAV_LIMITS.label}
                  invalid={problem?.field === "menu"}
                />
              </Lock>
            </Row>
            <Row
              label="Adres"
              info="Sayfanın sitedeki yolu: alan adından sonraki kısım."
              stack
              htmlFor={`${id}-path`}
              hint={
                page.builtin ? (
                  "Sitenin yerleşik sayfası: adresi değişmez."
                ) : pathIssue ? (
                  <span className="pfp-hint-error">{pathIssue}</span>
                ) : moved ? (
                  `Sayfa yayında: adres değişirse ${page.path} adresi çalışmaz olur ve ona verilmiş bağlantılar kırılır.`
                ) : (
                  "Küçük harf, rakam ve tire; en çok üç parça. Örnek: /kampanyalar"
                )
              }
            >
              <Lock on={!writable || page.builtin}>
                <TextBox
                  id={`${id}-path`}
                  value={draft.path}
                  onChange={(value) => edit({ path: value })}
                  label="Adres"
                  icon={page.builtin ? "lock" : "link"}
                  maxLength={PAGE_LIMITS.path}
                  invalid={Boolean(pathIssue) || problem?.field === "path"}
                />
              </Lock>
            </Row>

            {!page.builtin && drafts && rights.publish && available ? (
              <Row
                label="Sayfa yayında"
                info="Kapalıyken sayfa sitede görünmez; taslağı saklanır."
                htmlFor={`${id}-live`}
                hint={page.status === "changed" ? "Yayınlanmamış değişiklikler var: düzenleyicide yayınlayınca siteye çıkar." : undefined}
              >
                <Toggle id={`${id}-live`} checked={shownLive} onChange={setLive} label="Sayfa yayında" disabled={working} />
              </Row>
            ) : null}
            {available && rights.create ? (
              <div className="pfp-set-action">
                <ActionRow label="Sayfayı çoğalt" icon="duplicate" onClick={duplicate} disabled={working} />
              </div>
            ) : null}
          </>
        ) : null}

        {tab === "navigation" ? (
          <>
            <p className="pfp-set-text">
              Sitenin üst bilgisi (logo ve menü) ve alt bilgisi her sayfada görünür. Bir sayfada gizlenebilirler: örneğin ziyaretçinin dikkati dağılmasın istenen bir kampanya sayfasında. Sayfanın menüdeki yeri ve sırası Sayfalar ekranındaki “Ana menü”den değişir.
            </p>
            <Row label="Üst bilgiyi göster" info="Kapalıyken bu sayfada sitenin üst bilgisi çizilmez." htmlFor={`${id}-header`}>
              <Toggle id={`${id}-header`} checked={!draft.hideHeader} onChange={(on) => edit({ hideHeader: !on })} label="Üst bilgiyi göster" disabled={!writable} />
            </Row>
            <Row label="Alt bilgiyi göster" info="Kapalıyken bu sayfada sitenin alt bilgisi çizilmez." htmlFor={`${id}-footer`}>
              <Toggle id={`${id}-footer`} checked={!draft.hideFooter} onChange={(on) => edit({ hideFooter: !on })} label="Alt bilgiyi göster" disabled={!writable} />
            </Row>
          </>
        ) : null}

        {tab === "seo" ? (
          <>
            <p className="pfp-set-text">Arama motorları sayfayı listelerken başlığı ve açıklamayı böyle gösterir. Açıklama boşsa sitenin genel açıklaması kullanılır.</p>
            <p className="pfp-set-cap">Arama sonucu önizlemesi</p>
            <div className="pfp-serp">
              <p className="pfp-serp-site">{site.name}</p>
              <p className="pfp-serp-url">
                {host}
                {page.path === "/" ? "" : page.path.split("/").filter(Boolean).map((part) => ` › ${part}`)}
              </p>
              <p className="pfp-serp-title">{title}</p>
              <p className={cx("pfp-serp-desc", !draft.description.trim() && "is-empty")}>{draft.description.trim() || "Açıklama yazılmadı: sitenin genel açıklaması görünür."}</p>
            </div>
            <Row label="Açıklama" info="Arama sonucunda başlığın altında görünür. 150–160 karakter iyi bir uzunluktur." stack htmlFor={`${id}-description`} hint={`${draft.description.length} / ${PAGE_LIMITS.description}`}>
              <Lock on={!writable}>
                <TextBox
                  id={`${id}-description`}
                  value={draft.description}
                  onChange={(value) => edit({ description: value })}
                  label="Açıklama"
                  multiline
                  rows={4}
                  maxLength={PAGE_LIMITS.description}
                  invalid={problem?.field === "description"}
                />
              </Lock>
            </Row>
            <Row label="Arama motorlarından gizle" info="Açıkken sayfa arama sonuçlarında çıkmaz ve site haritasına girmez." htmlFor={`${id}-noindex`}>
              <Toggle id={`${id}-noindex`} checked={draft.noindex} onChange={(value) => edit({ noindex: value })} label="Arama motorlarından gizle" disabled={!writable} />
            </Row>
          </>
        ) : null}

        {tab === "social" ? (
          <>
            <p className="pfp-set-text">Sayfa sosyal medyada ya da bir mesajda paylaşıldığında bağlantının yanında bu görsel görünür. Boşsa sitenin varsayılan görseli kullanılır.</p>
            <p className="pfp-set-cap">Paylaşım önizlemesi</p>
            <SocialCard src={page.builtin ? "" : safeSrc(draft.image.src)} builtin={page.builtin} host={host} title={title} description={draft.description.trim()} />
            {page.builtin ? (
              <Notice kind="info">Bu sitenin yerleşik sayfası: paylaşım görselini site kendisi üretir, burada seçilen görsel kullanılmaz.</Notice>
            ) : (
              <Lock on={!writable}>
                <FieldControl field={IMAGE_FIELD} value={draft.image} onChange={(value) => edit({ image: asImage(value) })} id={`${id}-image`} />
              </Lock>
            )}
          </>
        ) : null}

        {tab === "advanced" ? (
          <>
            {resettable ? (
              <>
                <p className="pfp-set-text">Bu sayfada düzenleyiciyle yaptığınız değişiklikler bir kayıtta duruyor. Kayıt silinirse site sayfayı yeniden koddaki hâliyle çizer.</p>
                <ActionRow label="Varsayılana dön" icon="refresh" tone="danger" onClick={() => setConfirming(true)} disabled={!canDelete} />
              </>
            ) : null}
            {!page.builtin ? (
              <>
                <p className="pfp-set-text">Sayfa ve bütün içeriği kalıcı olarak silinir; adresi sitede çalışmaz olur.</p>
                <ActionRow label="Sayfayı sil" icon="trash" tone="danger" onClick={() => setConfirming(true)} disabled={!canDelete} />
              </>
            ) : null}
            {page.builtin && !resettable ? <p className="pfp-set-text">Bu sayfa sitenin kodundan çiziliyor: sıfırlanacak bir kaydı yok.</p> : null}
            {deletable && !canDelete ? <p className="pfp-set-text is-muted">{available ? "Rolünüz sayfa silemiyor." : "Deneme modunda sayfa silinemez."}</p> : null}
          </>
        ) : null}
      </div>

      {confirming ? (
        <ConfirmModal title={page.builtin ? "Varsayılana dönülsün mü?" : "Sayfa silinsin mi?"} action={page.builtin ? "Varsayılana dön" : "Sil"} onClose={() => setConfirming(false)} onConfirm={remove}>
          {page.builtin ? `“${page.name}” sayfasında yaptığınız bütün değişiklikler silinir ve sayfa koddaki hâline döner. Bu geri alınamaz.` : `“${page.name}” sayfası (${page.path}) kalıcı olarak silinir. Bu geri alınamaz.`}
        </ConfirmModal>
      ) : null}
    </Modal>
  );
}

/** Paylaşım kartı: bir mesajlaşma uygulamasının bağlantı önizlemesine benzer */
function SocialCard({ src, builtin, host, title, description }: { src: string; builtin: boolean; host: string; title: string; description: string }) {
  return (
    <div className="pfp-social">
      <div className="pfp-social-media">
        {src ? (
          // Düz `<img>`: herhangi bir https adresi olabilir, Next.js'in görsel işleyicisi yalnız tanımlı kaynakları açar
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" decoding="async" />
        ) : (
          <span className="pfp-social-empty">
            <Icon name="photo" size={20} />
            {builtin ? "Sitenin ürettiği görsel" : "Sitenin varsayılan görseli"}
          </span>
        )}
      </div>
      <div className="pfp-social-body">
        <p className="pfp-social-host">{host}</p>
        <p className="pfp-social-title">{title}</p>
        {description ? <p className="pfp-social-desc">{description}</p> : null}
      </div>
    </div>
  );
}
