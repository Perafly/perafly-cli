"use client";

/*
 * Dosyalar ekranının ızgarası: açık klasörün alt klasörleri ve dosyaları, görsel önizlemesi, silme onayı, adres
 * kopyalama. Sunucu sayfası (../../next/panel/files.tsx) listeyi düz veri olarak verir; burada yalnız seçim tutulur.
 *
 * Kartın işlemleri üzerine gelince ve klavye odağında görünür, dokunmatik ekranda hep görünür. "Adresi kopyala"
 * sitedeki adresi (`/_files/…`) kopyalar: görsel alanlarına yazılan adres odur. "Aç" ve küçük resimler dosyanın
 * kendi adresini kullanır (API'nin verdiği `url`), çünkü sitedeki adres yalnız yayındaki sitede yönlendirilir.
 *
 * Silmek geri alınamaz ve dosyayı kullanan sayfa ya da kayıt kırık görsel gösterir: onay penceresi ikisini de söyler.
 * Silme `deleteFile` ile yapılır; izni API denetler, ekran yalnız yazma izni olmayana düğmeyi göstermez.
 */
import { useEffect, useRef, useState, useTransition } from "react";
import { Link } from "../../editor/shell/Link";
import { useRouter } from "next/navigation";
import { deleteFile } from "../../actions/actions";
import { Icon } from "../../editor/icons";
import { Button, IconButton, IconLink, LinkButton, Modal, Notice, TextBox } from "../../editor/shell/ui";
import { ACCEPTS } from "./library";
import { EmptyUploadButton } from "./Upload";

export interface FileItem {
    /** Depolama yolu: `public/uploads/2026/a.png` */
    path: string;
    name: string;
    /** Küçük resmi çizilebilir */
    image: boolean;
    /** Tür kutusundaki kısa ad ("PDF") */
    extension: string;
    contentType: string;
    size: string;
    date: string;
    /** Dosyanın açılan adresi */
    src: string;
    /** Sitedeki adresi: kopyalanan budur */
    address: string;
}

export interface FolderItem {
    folder: string;
    name: string;
    href: string;
}

/** Bildirim çubuğunun ekranda kalma süresi */
const TOAST_MS = 2600;

export function FileGrid({ folders, files, write }: { folders: readonly FolderItem[]; files: readonly FileItem[]; write: boolean }) {
    const router = useRouter();
    const [preview, setPreview] = useState<string | null>(null);
    const [removing, setRemoving] = useState<string | null>(null);
    const [removeError, setRemoveError] = useState<string | null>(null);
    const [deleting, startDelete] = useTransition();
    const [toast, setToast] = useState<string | null>(null);
    /** Önizlemede az önce kopyalanan adres ve sonucu */
    const [copied, setCopied] = useState<{ path: string; ok: boolean } | null>(null);
    const timers = useRef<{ toast?: number; copied?: number }>({});

    useEffect(() => {
        const pending = timers.current;
        return () => {
            window.clearTimeout(pending.toast);
            window.clearTimeout(pending.copied);
        };
    }, []);

    const notify = (text: string) => {
        window.clearTimeout(timers.current.toast);
        setToast(text);
        timers.current.toast = window.setTimeout(() => setToast(null), TOAST_MS);
    };

    /** Kartta sonuç bildirim çubuğunda, önizlemede adres kutusunun altında söylenir (pencere çubuğun üstündedir) */
    const copy = async (file: FileItem, inPreview: boolean) => {
        let ok = true;
        try {
            await navigator.clipboard.writeText(file.address);
        } catch {
            ok = false;
        }
        if (inPreview) {
            window.clearTimeout(timers.current.copied);
            setCopied({ path: file.path, ok });
            timers.current.copied = window.setTimeout(() => setCopied(null), TOAST_MS);
        } else {
            notify(ok ? "Adres kopyalandı." : "Adres kopyalanamadı: tarayıcı panoya yazmaya izin vermedi.");
        }
    };

    const askRemove = (file: FileItem) => {
        setRemoveError(null);
        setRemoving(file.path);
    };

    const remove = (file: FileItem) => {
        setRemoveError(null);
        startDelete(async () => {
            let answer: { ok?: true; error?: string };
            try {
                answer = await deleteFile(file.path);
            } catch {
                answer = { error: "Dosya silinemedi. Bağlantınızı denetleyip yeniden deneyin." };
            }
            if (answer.ok) {
                setRemoving(null);
                setPreview(null);
                notify(`${file.name} silindi.`);
                router.refresh();
            } else {
                setRemoveError(answer.error ?? "Dosya silinemedi. Yeniden deneyin.");
            }
        });
    };

    const previewed = files.find((file) => file.path === preview) ?? null;
    const removed = files.find((file) => file.path === removing) ?? null;
    const copiedHere = previewed && copied?.path === previewed.path ? copied : null;
    const justCopied = copiedHere?.ok === true;

    const confirm = removed ? (
        <Modal
            title="Dosya silinsin mi?"
            size="small"
            onClose={() => setRemoving(null)}
            footer={
                <>
                    <Button variant="outline" onClick={() => setRemoving(null)}>
                        Vazgeç
                    </Button>
                    <Button variant="danger" solid busy={deleting} onClick={() => remove(removed)}>
                        Sil
                    </Button>
                </>
            }
        >
            <div className="pff-confirm">
                <p>
                    <strong className="pff-confirm-name">{removed.name}</strong> kalıcı olarak silinir; bu işlem geri alınamaz.
                </p>
                <p>Bu dosyayı kullanan sayfalar ve kayıtlar onun yerine kırık bir görsel gösterir.</p>
                {removeError ? <Notice kind="error">{removeError}</Notice> : null}
            </div>
        </Modal>
    ) : null;

    if (folders.length === 0 && files.length === 0) {
        return (
            <>
                <div className="pff-empty">
                    <p className="pff-empty-title">Dosya yok</p>
                    <p className="pff-empty-text">Yüklediğiniz görseller burada durur ve sitede kullanılabilir.</p>
                    {write ? (
                        <>
                            <p className="pff-empty-hint">{ACCEPTS}</p>
                            <div className="pff-empty-action">
                                <EmptyUploadButton />
                            </div>
                        </>
                    ) : null}
                </div>
                <Toast text={toast} />
            </>
        );
    }

    return (
        <>
            <ul className="pff-grid">
                {folders.map((folder) => (
                    <li key={folder.folder} className="pff-card">
                        <Link href={folder.href} className="pff-card-main">
                            <span className="pff-thumb pff-thumb-icon" aria-hidden="true">
                                <Icon name="folder" size={32} />
                            </span>
                            <span className="pff-card-text">
                                <span className="pff-card-name" title={folder.name}>
                                    {folder.name}
                                </span>
                                <span className="pff-card-meta">Klasör</span>
                            </span>
                        </Link>
                    </li>
                ))}
                {files.map((file) => (
                    <li key={file.path} className="pff-card">
                        {file.image ? (
                            <button type="button" className="pff-card-main" aria-label={`${file.name}, önizle`} onClick={() => setPreview(file.path)}>
                                <Thumb file={file} />
                                <CardText file={file} />
                            </button>
                        ) : (
                            <div className="pff-card-main">
                                <Thumb file={file} />
                                <CardText file={file} />
                            </div>
                        )}
                        <div className="pff-card-actions">
                            <IconButton icon="copy" label="Adresi kopyala" size="sm" tip="top" onClick={() => void copy(file, false)} />
                            <IconLink icon="external" label="Aç" size="sm" tip="top" href={file.src} target="_blank" />
                            {write ? <IconButton icon="trash" label="Sil" size="sm" tip="top" tone="danger" onClick={() => askRemove(file)} /> : null}
                        </div>
                    </li>
                ))}
            </ul>

            {previewed ? (
                <Modal
                    title={previewed.name}
                    size="medium"
                    onClose={() => setPreview(null)}
                    footer={
                        <>
                            {write ? (
                                <span className="pff-foot-start">
                                    <Button variant="danger" icon="trash" onClick={() => askRemove(previewed)}>
                                        Sil
                                    </Button>
                                </span>
                            ) : null}
                            <LinkButton variant="outline" icon="external" href={previewed.src} target="_blank">
                                Aç
                            </LinkButton>
                        </>
                    }
                >
                    <div className="pff-preview">
                        <div className="pff-preview-image">
                            {/* Küçük resimle aynı nedenle düz görsel: adres projenin depolamasıdır, görsel işleyicisinin tanıdığı bir kaynak değil */}
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={previewed.src} alt="" decoding="async" />
                        </div>
                        <dl className="pff-facts">
                            <div>
                                <dt>Boyut</dt>
                                <dd>{previewed.size}</dd>
                            </div>
                            <div>
                                <dt>Tür</dt>
                                <dd>{previewed.contentType}</dd>
                            </div>
                            <div>
                                <dt>Tarih</dt>
                                <dd>{previewed.date}</dd>
                            </div>
                            <div>
                                <dt>Adres</dt>
                                <dd>
                                    <TextBox
                                        value={previewed.address}
                                        onChange={() => undefined}
                                        label="Sitedeki adresi"
                                        size="sm"
                                        readOnly
                                        trailing={
                                            <IconButton
                                                icon={justCopied ? "check" : "copy"}
                                                label={justCopied ? "Kopyalandı" : "Adresi kopyala"}
                                                size="sm"
                                                onClick={() => void copy(previewed, true)}
                                            />
                                        }
                                    />
                                    <p className="pff-copied" role="status">
                                        {copiedHere ? (copiedHere.ok ? "Adres kopyalandı." : "Adres kopyalanamadı: kutudaki adresi seçip kopyalayın.") : null}
                                    </p>
                                </dd>
                            </div>
                        </dl>
                    </div>
                    {/* Önizlemeden açılan onay önizlemenin içinde çizilir: takım onu iç katman sayar, iki odak hapsi çekişmez */}
                    {confirm}
                </Modal>
            ) : (
                confirm
            )}

            <Toast text={toast} />
        </>
    );
}

function Thumb({ file }: { file: FileItem }) {
    if (!file.image) {
        return (
            <span className="pff-thumb pff-thumb-icon" aria-hidden="true">
                <Icon name="page" size={28} />
                <span className="pff-ext">{file.extension}</span>
            </span>
        );
    }
    return (
        <span className="pff-thumb">
            {/* Düz görsel: adres projenin depolamasıdır (her sitede başka bir alan), görsel işleyicisinin tanıdığı bir kaynak değil */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={file.src} alt="" loading="lazy" decoding="async" />
        </span>
    );
}

function CardText({ file }: { file: FileItem }) {
    return (
        <span className="pff-card-text">
            <span className="pff-card-name" title={file.name}>
                {file.name}
            </span>
            <span className="pff-card-meta">
                {file.size} · {file.date}
            </span>
        </span>
    );
}

/** Altta ortalanmış kısa bildirim. Kap her zaman yerindedir: içine giren metni ekran okuyucu okur */
function Toast({ text }: { text: string | null }) {
    return (
        <div className="pff-toast-wrap" role="status">
            {text ? <p className="pff-toast">{text}</p> : null}
        </div>
    );
}
