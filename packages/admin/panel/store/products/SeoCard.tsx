"use client";

/*
 * Ürünün arama sonucu önizlemesi (./ProductEditor.tsx "Pazarlama"): başlık (SEO başlığı ya da ürünün adı), adres
 * (sitenin adresi + mağazanın ürün yolu, `paths.product`'taki `{slug}` yerine bağlantı adı) ve açıklama. Önizleme formun
 * girdilerini dinler, yazdıkça değişir. "Düzenle" bağlantı adını, SEO başlığını ve açıklamasını açar (`details`:
 * JavaScript'siz de açılır).
 */
import { useEffect, useRef, useState } from "react";
import { formatNumber, texts } from "../../../i18n";
import { Input, useFormAnswer } from "../../components/ActionForm";
import { P, PRODUCT_LIMITS } from "./productForm";

const T = texts({
    tr: {
        preview: "Arama sonucunda görünüşü",
        edit: "Düzenle",
        slug: "Bağlantı adı",
        slugHelp: "Adresin son parçası: küçük harf, rakam ve tire.",
        title: "SEO başlığı",
        titleHelp: (max: number) => `Boşsa ürünün adı kullanılır. En çok ${formatNumber(max)} karakter.`,
        description: "SEO açıklaması",
        descriptionHelp: (max: number) => `Arama sonuçlarında başlığın altında görünür; 160 karakteri geçmemesi iyi olur. En çok ${formatNumber(max)} karakter.`,
        noUrl: "Ürünün adresi mağazanın ayarlarındaki ürün yolundan gelir.",
        noDescription: "Açıklama yok.",
    },
    en: {
        preview: "How it looks in search results",
        edit: "Edit",
        slug: "URL handle",
        slugHelp: "The last part of the address: lowercase letters, digits and hyphens.",
        title: "SEO title",
        titleHelp: (max: number) => `The product name is used when empty. Up to ${formatNumber(max)} characters.`,
        description: "SEO description",
        descriptionHelp: (max: number) => `Shown under the title in search results; best kept under 160 characters. Up to ${formatNumber(max)} characters.`,
        noUrl: "The product's address comes from the product path in the store settings.",
        noDescription: "No description.",
    },
});

export interface SeoCardProps {
    /** Sitenin adresi (`https://…`, sonda `/` yok) */
    origin: string;
    /** Mağazanın ürün yolu (`/urun/{slug}`); okunamadıysa `null` */
    pattern: string | null;
    /** Ürünün sitedeki adresi (API'nin hesapladığı); yeni üründe `null` */
    url: string | null;
    name: string;
    slug: string;
    seoTitle: string;
    seoDescription: string;
    /** Ürünün açıklamasının düz metni (SEO açıklaması boşken) */
    summary: string;
    disabled?: boolean;
}

const read = (form: HTMLFormElement | null | undefined, name: string): string | null => {
    const element = form?.elements.namedItem(name);
    return element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement ? element.value : null;
};

const slugOf = (text: string): string =>
    text
        .toLocaleLowerCase("tr")
        .replace(/ı/g, "i")
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 80);

export function SeoCard({ origin, pattern, url, name, slug, seoTitle, seoDescription, summary, disabled }: SeoCardProps) {
    const answer = useFormAnswer();
    const box = useRef<HTMLDivElement>(null);
    const [live, setLive] = useState({
        name: answer.values?.[P.name] ?? name,
        slug: answer.values?.[P.slug] ?? slug,
        title: answer.values?.[P.seoTitle] ?? seoTitle,
        description: answer.values?.[P.seoDescription] ?? seoDescription,
    });

    useEffect(() => {
        const form = box.current?.closest("form");
        if (!form) return;
        const update = () =>
            setLive((before) => ({
                name: read(form, P.name) ?? before.name,
                slug: read(form, P.slug) ?? before.slug,
                title: read(form, P.seoTitle) ?? before.title,
                description: read(form, P.seoDescription) ?? before.description,
            }));
        update();
        form.addEventListener("input", update);
        return () => form.removeEventListener("input", update);
    }, []);

    const handle = live.slug.trim() || slugOf(live.name) || slug;
    const address = pattern ? `${origin}${pattern.startsWith("/") ? "" : "/"}${pattern.replace("{slug}", handle)}` : url;
    const title = live.title.trim() || live.name.trim();
    const description = live.description.trim() || summary;

    return (
        <div className="pfp-stack" ref={box}>
            <div className="pfp-seo" role="group" aria-label={T.preview}>
                <p className="pfp-seo-url">{address ?? T.noUrl}</p>
                <p className="pfp-seo-title">{title}</p>
                <p className="pfp-seo-text">{description || T.noDescription}</p>
            </div>
            <details className="pfp-details">
                <summary>{T.edit}</summary>
                <div className="pfp-stack">
                    <Input label={T.slug} name={P.slug} defaultValue={slug} hint={T.slugHelp} autoComplete="off" pattern="[a-z0-9]+(-[a-z0-9]+)*" disabled={disabled} />
                    <Input label={T.title} name={P.seoTitle} defaultValue={seoTitle} hint={T.titleHelp(PRODUCT_LIMITS.seoTitle)} maxLength={PRODUCT_LIMITS.seoTitle} disabled={disabled} />
                    <label className="pfc-field">
                        <span className="pfc-label">{T.description}</span>
                        <span className={answer.field === P.seoDescription ? "pfs-field pfs-field-sm is-invalid" : "pfs-field pfs-field-sm"}>
                            <textarea
                                className="pfs-input"
                                name={P.seoDescription}
                                defaultValue={answer.values?.[P.seoDescription] ?? seoDescription}
                                rows={3}
                                maxLength={PRODUCT_LIMITS.seoDescription}
                                disabled={disabled}
                                aria-invalid={answer.field === P.seoDescription || undefined}
                                aria-describedby="pfp-seo-description-help"
                            />
                        </span>
                        <span className="pfc-help" id="pfp-seo-description-help">
                            {T.descriptionHelp(PRODUCT_LIMITS.seoDescription)}
                        </span>
                    </label>
                </div>
            </details>
        </div>
    );
}
