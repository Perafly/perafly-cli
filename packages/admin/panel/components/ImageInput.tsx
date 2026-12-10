"use client";

/*
 * Görsel alanının girdisi: önizleme, adres, alternatif metin ve bilgisayardan yükleme.
 *
 * Yükleme kaydı değiştirmez: dosyayı projenin depolamasına koyar ve adresini "Adres" girdisine yazar. Sitede
 * görünmesi için kayıt yine kaydedilir. Dosya girdisinin adı yoktur, kayıt formuyla gönderilmez.
 *
 * Kayıt listesinin satır başındaki küçük görsel de buradadır (`ImageThumb`): ikisi de kayıttaki adresi olduğu gibi
 * gösterir.
 */
import { useRef, useState, useTransition, type ChangeEvent } from "react";
import type { Field } from "@perafly/site";
import { uploadImage } from "../../actions/actions";
import { Button, cx } from "../../editor/shell/ui";
import { inputName } from "../lib/fields";
import { ACCEPTED_IMAGES, MAX_UPLOAD_BYTES } from "../lib/upload";
import "../styles/fields.css";

interface Props {
    id: string;
    field: Field;
    /** Kayıttaki (ya da son gönderilen) değerler */
    src: string;
    alt: string;
    disabled: boolean;
    required: boolean;
    invalid: boolean;
    describedBy?: string;
    /** Rol depolamaya yazabiliyor mu */
    mayUpload: boolean;
}

/** Uzun kenarı bundan büyük görsel yüklenmeden önce küçültülür: site görseli olduğu gibi sunar */
const MAX_EDGE = 2000;

/** Bu boyutun altındaki ve yeterince küçük görsel olduğu gibi yüklenir */
const KEEP_BELOW = 600 * 1024;

const encode = (canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> => new Promise((resolve) => canvas.toBlob(resolve, type, quality));

/**
 * Büyük fotoğrafı (telefon çekimi 5–12 MB) tarayıcıda küçültür. Küçültülemeyen (hareketli GIF, tarayıcının açamadığı
 * dosya) olduğu gibi döner; sınırı sunucu denetler.
 */
export const shrink = async (file: File): Promise<Blob> => {
    if (file.type === "image/gif") return file;
    let bitmap: ImageBitmap;
    try {
        bitmap = await createImageBitmap(file);
    } catch {
        return file;
    }
    try {
        const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
        if (scale === 1 && file.size <= KEEP_BELOW) return file;
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext("2d");
        if (!context) return file;
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const webp = await encode(canvas, "image/webp", 0.84);
        // WebP yazamayan tarayıcı PNG döner. Saydamlığı olabilecek dosya JPEG'e çevrilmez
        if (webp && webp.type === "image/webp") return webp.size < file.size || scale < 1 ? webp : file;
        if (file.type !== "image/jpeg") return file;
        const jpeg = await encode(canvas, "image/jpeg", 0.86);
        return jpeg && jpeg.type === "image/jpeg" ? jpeg : file;
    } finally {
        bitmap.close();
    }
};

const megabytes = (bytes: number): string => (bytes / (1024 * 1024)).toLocaleString("tr-TR", { maximumFractionDigits: 1 });

/**
 * Kayıt listesinin satır başındaki 40 × 40 görsel. Adresi olmayan ya da açılamayan görselin yerinde boş bir kutu
 * durur: satırlar hizalı kalır. Süstür; satırın adı yanındaki metindir.
 */
export function ImageThumb({ src }: { src: string | null }) {
    const [broken, setBroken] = useState<string | null>(null);
    if (!src || broken === src) return <span className="pfc-thumb" aria-hidden="true" />;
    return (
        // Kayıttaki adres olduğu gibi gösterilir: herhangi bir https adresi olabilir, görsel işleyicisi yalnız tanımlı kaynakları açar
        // eslint-disable-next-line @next/next/no-img-element
        <img className="pfc-thumb" src={src} alt="" width={40} height={40} loading="lazy" decoding="async" onError={() => setBroken(src)} />
    );
}

export function ImageInput({ id, field, src: initialSrc, alt: initialAlt, disabled, required, invalid, describedBy, mayUpload }: Props) {
    const [src, setSrc] = useState(initialSrc);
    const [alt, setAlt] = useState(initialAlt);
    const [message, setMessage] = useState<{ kind: "error" | "notice"; text: string } | null>(null);
    /** Önizlemesi açılamayan adres */
    const [broken, setBroken] = useState<string | null>(null);
    const [busy, startUpload] = useTransition();
    const picker = useRef<HTMLInputElement>(null);

    const onPick = (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        // Aynı dosya yeniden seçilebilsin
        event.target.value = "";
        if (!file) return;
        setMessage(null);
        startUpload(async () => {
            const body = await shrink(file);
            if (body.size > MAX_UPLOAD_BYTES) {
                setMessage({ kind: "error", text: `Görsel en çok ${megabytes(MAX_UPLOAD_BYTES)} MB olabilir; bu dosya ${megabytes(body.size)} MB.` });
                return;
            }
            const form = new FormData();
            form.set("file", body, file.name);
            try {
                const answer = await uploadImage(form);
                if (answer.src) {
                    setSrc(answer.src);
                    setBroken(null);
                    setMessage({ kind: "notice", text: "Görsel yüklendi. Sitede görünmesi için kaydı kaydedin." });
                } else {
                    setMessage({ kind: "error", text: answer.error ?? "Görsel yüklenemedi. Yeniden deneyin." });
                }
            } catch {
                setMessage({ kind: "error", text: "Görsel yüklenemedi. Bağlantınızı denetleyip yeniden deneyin." });
            }
        });
    };

    const shown = src.trim();
    return (
        <div className="pfc-image">
            <div className="pfc-image-preview">
                {shown && broken !== shown ? (
                    // Önizleme yazılan adresi olduğu gibi gösterir: herhangi bir https adresi olabilir, görsel işleyicisi yalnız tanımlı kaynakları açar
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={shown} alt="" onError={() => setBroken(shown)} />
                ) : (
                    <span>{shown ? "Önizleme açılamadı" : "Görsel yok"}</span>
                )}
            </div>
            <div className="pfc-image-fields">
                <div className="pfc-sub">
                    <label className="pfc-sublabel" htmlFor={id}>
                        Adres
                    </label>
                    <div className={cx("pfs-field", "pfs-field-sm", invalid && "is-invalid", disabled && "is-disabled")}>
                        <input
                            id={id}
                            className="pfs-input"
                            name={inputName(field.name, "src")}
                            type="text"
                            value={src}
                            onChange={(event) => setSrc(event.target.value)}
                            placeholder="/_files/… ya da https://…"
                            disabled={disabled}
                            required={required}
                            aria-invalid={invalid || undefined}
                            aria-describedby={describedBy}
                        />
                    </div>
                </div>
                <div className="pfc-sub">
                    <label className="pfc-sublabel" htmlFor={`${id}-alt`}>
                        Alternatif metin
                    </label>
                    <div className={cx("pfs-field", "pfs-field-sm", disabled && "is-disabled")}>
                        <input
                            id={`${id}-alt`}
                            className="pfs-input"
                            name={inputName(field.name, "alt")}
                            type="text"
                            value={alt}
                            onChange={(event) => setAlt(event.target.value)}
                            placeholder="Görseli göremeyenler için kısaca anlatın"
                            disabled={disabled}
                        />
                    </div>
                </div>
                {disabled || !mayUpload ? null : (
                    <div className="pfc-image-upload">
                        <input ref={picker} type="file" accept={ACCEPTED_IMAGES.join(",")} onChange={onPick} hidden tabIndex={-1} aria-hidden="true" />
                        <Button variant="outline" upper icon="upload" busy={busy} onClick={() => picker.current?.click()}>
                            {shown ? "Başka görsel yükle" : "Görsel yükle"}
                        </Button>
                        <span className="pfc-help">JPEG, PNG, WebP, AVIF ya da GIF. Büyük fotoğraflar yüklenmeden önce küçültülür.</span>
                    </div>
                )}
                {message ? (
                    <p className={message.kind === "error" ? "pfc-error" : "pfc-image-notice"} role={message.kind === "error" ? "alert" : "status"}>
                        {message.text}
                    </p>
                ) : null}
            </div>
        </div>
    );
}
