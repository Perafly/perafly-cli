"use client";

/*
 * Ürünün görselleri (./ProductEditor.tsx "Görseller"): kutucuklar, ilki öne çıkan görseldir. Her kutucuğun menüsünde
 * adres, alternatif metin, sola ve sağa taşıma, kaldırma vardır; sonda "Görsel ekle" (yükle ya da adres yapıştır).
 * Girdiler `img.<sıra>.src`, `img.<sıra>.alt` ve `img.count`tur (./productForm.ts `imagesFrom`).
 *
 * JavaScript'siz: menüler `details`'tir, adres ve metin düz girdidir; adresi boşaltılan görsel kaldırılır, sondaki boş
 * satıra yapıştırılan adres eklenir. Sıra yalnız JavaScript'le değişir.
 */
import { useEffect, useId, useRef, useState, useTransition, type ChangeEvent } from "react";
import { uploadImage } from "../../../actions/actions";
import { Icon } from "../../../editor/icons";
import { cx } from "../../../editor/shell/ui";
import { formatNumber, texts } from "../../../i18n";
import { useFormAnswer } from "../../components/ActionForm";
import { useSignalChange } from "../../components/changes";
import { shrink } from "../../components/ImageInput";
import { ACCEPTED_IMAGES, MAX_UPLOAD_BYTES } from "../../lib/upload";
import { IMAGES_EVENT } from "./imagesEvent";
import { IMAGE_COUNT, MAX_IMAGES, imageInput } from "./productForm";

const T = texts({
    tr: {
        featured: "Öne çıkan görsel",
        image: (n: number) => `${formatNumber(n)}. görsel`,
        menu: (n: number) => `${formatNumber(n)}. görselin ayarları`,
        address: "Adres",
        alt: "Alternatif metin",
        altHelp: "Görseli göremeyenler için kısa bir tarif.",
        left: "Sola taşı",
        right: "Sağa taşı",
        remove: "Kaldır",
        add: "Görsel ekle",
        upload: "Dosya yükle",
        uploading: "Yükleniyor…",
        paste: "Görselin adresi",
        addAddress: "Ekle",
        noJsHint: "Adresi boşaltılan görsel kaydedince kaldırılır.",
        tooBig: (max: string) => `Görsel en çok ${max} olabilir.`,
        failed: "Görsel yüklenemedi.",
        offline: "Bağlantı yok; görsel yüklenemedi.",
        uploaded: "Görsel eklendi.",
        full: `En çok ${MAX_IMAGES} görsel eklenebilir.`,
        broken: "Önizleme yok",
    },
    en: {
        featured: "Featured image",
        image: (n: number) => `Image ${formatNumber(n)}`,
        menu: (n: number) => `Image ${formatNumber(n)} settings`,
        address: "Address",
        alt: "Alt text",
        altHelp: "A short description for people who can't see the image.",
        left: "Move left",
        right: "Move right",
        remove: "Remove",
        add: "Add image",
        upload: "Upload a file",
        uploading: "Uploading…",
        paste: "Image address",
        addAddress: "Add",
        noJsHint: "An image whose address is cleared is removed on save.",
        tooBig: (max: string) => `An image can be at most ${max}.`,
        failed: "The image couldn't be uploaded.",
        offline: "No connection; the image couldn't be uploaded.",
        uploaded: "Image added.",
        full: `At most ${MAX_IMAGES} images can be added.`,
        broken: "No preview",
    },
});

export interface ImageItem {
    src: string;
    alt: string;
}

/** Durumdaki görsel: `key` kutucuğun kalıcı kimliğidir (adres yazıldıkça değişmez; kutucuk yeniden kurulmasın, menü ve odak kalsın) */
type Tile = ImageItem & { key: number };

const megabytes = (bytes: number): string => `${formatNumber(Math.round((bytes / (1024 * 1024)) * 10) / 10)} MB`;

/** Hatadan sonra yazılanlar */
const fromAnswer = (values: Record<string, string> | undefined): ImageItem[] | null => {
    if (!values || !(IMAGE_COUNT in values)) return null;
    const count = Math.min(MAX_IMAGES + 1, Number.parseInt(values[IMAGE_COUNT] ?? "", 10) || 0);
    const out: ImageItem[] = [];
    for (let index = 0; index < count; index += 1) {
        const src = (values[imageInput(index, "src")] ?? "").trim();
        if (src) out.push({ src, alt: values[imageInput(index, "alt")] ?? "" });
    }
    return out;
};

export function ImagesEditor({ images: initialImages, mayUpload, disabled }: { images: ImageItem[]; mayUpload: boolean; disabled?: boolean }) {
    const answer = useFormAnswer();
    const nextKey = useRef(0);
    const tile = (item: ImageItem): Tile => ({ ...item, key: (nextKey.current += 1) });
    const [images, setImages] = useState<Tile[]>(() => (fromAnswer(answer.values) ?? initialImages).map(tile));
    const [pasted, setPasted] = useState("");
    const [enhanced, setEnhanced] = useState(false);
    const [message, setMessage] = useState<{ kind: "error" | "notice"; text: string } | null>(null);
    const [broken, setBroken] = useState<Set<string>>(() => new Set());
    const [busy, startUpload] = useTransition();
    const picker = useRef<HTMLInputElement>(null);
    const signal = useRef<HTMLInputElement>(null);
    const pasteId = useId();
    const signature = images.map((image) => `${image.src}\n${image.alt}`).join("\n\n");
    useSignalChange(signal, signature);

    useEffect(() => setEnhanced(true), []);
    useEffect(() => {
        window.dispatchEvent(new CustomEvent(IMAGES_EVENT, { detail: images.map((image) => image.src.trim()).filter(Boolean) }));
    }, [signature]); // eslint-disable-line react-hooks/exhaustive-deps

    const update = (index: number, part: keyof ImageItem, value: string) => setImages((list) => list.map((image, position) => (position === index ? { ...image, [part]: value } : image)));
    const move = (index: number, by: -1 | 1) =>
        setImages((list) => {
            const target = index + by;
            if (target < 0 || target >= list.length) return list;
            const next = [...list];
            [next[index], next[target]] = [next[target], next[index]];
            return next;
        });
    const remove = (index: number) => setImages((list) => list.filter((_, position) => position !== index));
    const add = (src: string) => {
        const value = src.trim();
        if (!value) return;
        if (images.length >= MAX_IMAGES) {
            setMessage({ kind: "error", text: T.full });
            return;
        }
        setImages((list) => (list.some((image) => image.src === value) ? list : [...list, tile({ src: value, alt: "" })]));
        setPasted("");
    };

    const onPick = (event: ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(event.target.files ?? []);
        event.target.value = "";
        if (!files.length) return;
        setMessage(null);
        startUpload(async () => {
            for (const file of files) {
                const body = await shrink(file);
                if (body.size > MAX_UPLOAD_BYTES) {
                    setMessage({ kind: "error", text: T.tooBig(megabytes(MAX_UPLOAD_BYTES)) });
                    continue;
                }
                const form = new FormData();
                form.set("file", body, file.name);
                try {
                    const result = await uploadImage(form);
                    if (result.src) {
                        const src = result.src;
                        setImages((list) => (list.length >= MAX_IMAGES ? list : [...list, tile({ src, alt: "" })]));
                        setMessage({ kind: "notice", text: T.uploaded });
                    } else {
                        setMessage({ kind: "error", text: result.error ?? T.failed });
                    }
                } catch {
                    setMessage({ kind: "error", text: T.offline });
                }
            }
        });
    };

    // Sondaki boş satır: JavaScript'siz ekleme ve (JavaScript'le) "Ekle"ye basılmadan kaydedilen adres
    const count = images.length + 1;
    return (
        <div className="pfp-stack">
            <input ref={signal} type="hidden" name={IMAGE_COUNT} value={String(count)} />
            <ul className="pfp-images">
                {images.map((image, index) => {
                    const src = image.src.trim();
                    return (
                        <li key={image.key} className={cx("pfp-tile", index === 0 && "is-featured")}>
                            <div className="pfp-tile-frame">
                                {src && !broken.has(src) ? (
                                    // Önizleme yazılan adresi olduğu gibi gösterir
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={src} alt={image.alt} loading="lazy" decoding="async" onError={() => setBroken((set) => new Set(set).add(src))} />
                                ) : (
                                    <span className="pfp-sub">{T.broken}</span>
                                )}
                                {index === 0 ? <span className="pfp-tile-badge">{T.featured}</span> : null}
                            </div>
                            <details className="pfk-drop pfp-tile-tools">
                                <summary className="pfs-ibtn" aria-label={T.menu(index + 1)}>
                                    <Icon name="more" size={16} />
                                </summary>
                                <div className="pfk-drop-menu pfc-pop pfp-image-edit">
                                    <label className="pfc-field">
                                        <span className="pfc-label">{T.address}</span>
                                        <span className="pfs-field pfs-field-sm">
                                            <input className="pfs-input" name={imageInput(index, "src")} value={image.src} onChange={(event) => update(index, "src", event.target.value)} disabled={disabled} />
                                        </span>
                                    </label>
                                    <label className="pfc-field">
                                        <span className="pfc-label">{T.alt}</span>
                                        <span className="pfs-field pfs-field-sm">
                                            <input className="pfs-input" name={imageInput(index, "alt")} value={image.alt} maxLength={200} onChange={(event) => update(index, "alt", event.target.value)} disabled={disabled} />
                                        </span>
                                        <span className="pfc-help">{T.altHelp}</span>
                                    </label>
                                    {enhanced && !disabled ? (
                                        <div className="pfp-actions-row">
                                            <button type="button" className="pfs-btn pfs-btn-outline pfs-btn-sm" onClick={() => move(index, -1)} disabled={index === 0}>
                                                {T.left}
                                            </button>
                                            <button type="button" className="pfs-btn pfs-btn-outline pfs-btn-sm" onClick={() => move(index, 1)} disabled={index === images.length - 1}>
                                                {T.right}
                                            </button>
                                            <button type="button" className="pfs-btn pfs-btn-danger pfs-btn-sm" onClick={() => remove(index)}>
                                                {T.remove}
                                            </button>
                                        </div>
                                    ) : (
                                        <p className="pfc-help">{T.noJsHint}</p>
                                    )}
                                </div>
                            </details>
                        </li>
                    );
                })}
            </ul>
            {disabled ? null : (
                <div className="pfc-field">
                    <label className="pfc-label" htmlFor={pasteId}>
                        {T.paste}
                    </label>
                    <div className="pfp-image-add">
                        <span className="pfs-field pfs-field-sm">
                            <input
                                id={pasteId}
                                className="pfs-input"
                                name={imageInput(images.length, "src")}
                                value={pasted}
                                placeholder="https://"
                                autoComplete="off"
                                onChange={(event) => setPasted(event.target.value)}
                                onKeyDown={(event) => {
                                    if (event.key === "Enter") {
                                        event.preventDefault();
                                        add(pasted);
                                    }
                                }}
                            />
                        </span>
                        {enhanced ? (
                            <button type="button" className="pfs-btn pfs-btn-outline pfs-btn-sm" onClick={() => add(pasted)} disabled={!pasted.trim()}>
                                {T.addAddress}
                            </button>
                        ) : null}
                        {enhanced && mayUpload ? (
                            <>
                                <input ref={picker} type="file" accept={ACCEPTED_IMAGES.join(",")} multiple hidden onChange={onPick} />
                                <button type="button" className="pfs-btn pfs-btn-outline pfs-btn-sm" onClick={() => picker.current?.click()} disabled={busy} aria-busy={busy || undefined}>
                                    <Icon name="upload" size={14} />
                                    {busy ? T.uploading : T.upload}
                                </button>
                            </>
                        ) : null}
                    </div>
                </div>
            )}
            <p className={message?.kind === "error" ? "pfc-form-msg is-error" : "pfp-hint"} role={message?.kind === "error" ? "alert" : undefined} aria-live="polite">
                {message?.text ?? ""}
            </p>
        </div>
    );
}
