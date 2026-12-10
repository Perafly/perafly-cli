"use client";

/*
 * Dosyalar ekranının yüklemesi: başlıktaki "Yükle" düğmesi, boş durumdaki "Dosya yükle", içerik alanına bırakılan
 * dosyalar ve yüklemenin durumu. Üçü aynı sıraya girer; durum `FilesUpload`'dadır, ekranın sunucu parçaları onun
 * içinde çizilir.
 *
 * Her dosya tarayıcıda küçültülür (`shrink`) ve `uploadImage` ile tek tek gönderilir: dosyanın türünü ve boyutunu
 * bağlayıcı olarak sunucu denetler, hata iletisi olduğu gibi gösterilir. Görsel nereye yüklenir sorusunun cevabı da
 * sunucudadır (`public/uploads/<yıl>/`): ekran onu tahmin etmez, eylemin döndürdüğü adresten okur. Açık klasör başka
 * bir klasörse kişiye görsellerin gittiği yer bağlantısıyla söylenir.
 */
import { createContext, startTransition, useContext, useRef, useState, type DragEvent, type ReactNode } from "react";
import { Link } from "../../editor/shell/Link";
import { useRouter } from "next/navigation";
import { uploadImage } from "../../actions/actions";
import { Button, Notice, Tooltip } from "../../editor/shell/ui";
import { shrink } from "../components/ImageInput";
import { ACCEPTED_IMAGES, MAX_UPLOAD_BYTES } from "../lib/upload";
import { ACCEPTS, filesHref, folderOfAddress } from "./library";

interface Failure {
    name: string;
    message: string;
}

interface Outcome {
    uploaded: number;
    failures: Failure[];
    /** Görsellerin yüklendiği klasör (adresteki hâliyle) */
    folder: string | null;
}

interface Uploads {
    enabled: boolean;
    /** Açık klasör */
    folder: string;
    progress: { current: number; total: number } | null;
    outcome: Outcome | null;
    pick: () => void;
    add: (files: readonly File[]) => void;
    dismiss: () => void;
}

const UploadContext = createContext<Uploads | null>(null);

const useUploads = (): Uploads => {
    const uploads = useContext(UploadContext);
    if (!uploads) throw new Error("Yükleme bileşenleri FilesUpload'ın içinde kullanılır.");
    return uploads;
};

const megabytes = (bytes: number): string => (bytes / (1024 * 1024)).toLocaleString("tr-TR", { maximumFractionDigits: 1 });

/** Bir dosyayı gönderir; cevap ya görselin sitedeki adresidir ya da kişiye gösterilecek hata */
const send = async (file: File): Promise<{ src: string } | { error: string }> => {
    try {
        const body = await shrink(file);
        if (body.size > MAX_UPLOAD_BYTES) return { error: `Görsel en çok ${megabytes(MAX_UPLOAD_BYTES)} MB olabilir; bu dosya ${megabytes(body.size)} MB.` };
        const form = new FormData();
        form.set("file", body, file.name);
        const answer = await uploadImage(form);
        return answer.src ? { src: answer.src } : { error: answer.error ?? "Görsel yüklenemedi. Yeniden deneyin." };
    } catch {
        return { error: "Görsel yüklenemedi. Bağlantınızı denetleyip yeniden deneyin." };
    }
};

/** Yüklemenin durumu ve dosya seçici. `enabled`: rol depolamaya yazabiliyor */
export function FilesUpload({ folder, enabled, children }: { folder: string; enabled: boolean; children: ReactNode }) {
    const router = useRouter();
    const picker = useRef<HTMLInputElement>(null);
    /** Bir yükleme sürerken gelen ikinci seçim ya da bırakma yok sayılır */
    const running = useRef(false);
    const [progress, setProgress] = useState<Uploads["progress"]>(null);
    const [outcome, setOutcome] = useState<Outcome | null>(null);

    const run = async (files: readonly File[]) => {
        if (!enabled || running.current || files.length === 0) return;
        running.current = true;
        setOutcome(null);
        const failures: Failure[] = [];
        let uploaded = 0;
        let target: string | null = null;
        for (const [index, file] of files.entries()) {
            setProgress({ current: index + 1, total: files.length });
            const answer = await send(file);
            if ("src" in answer) {
                uploaded += 1;
                target = folderOfAddress(answer.src) ?? target;
            } else {
                failures.push({ name: file.name, message: answer.error });
            }
        }
        running.current = false;
        setProgress(null);
        setOutcome({ uploaded, failures, folder: target });
        if (uploaded) startTransition(() => router.refresh());
    };

    const uploads: Uploads = {
        enabled,
        folder,
        progress,
        outcome,
        pick: () => picker.current?.click(),
        add: (files) => void run(files),
        dismiss: () => setOutcome(null),
    };

    return (
        <UploadContext.Provider value={uploads}>
            {enabled ? (
                <input
                    ref={picker}
                    type="file"
                    multiple
                    accept={ACCEPTED_IMAGES.join(",")}
                    hidden
                    tabIndex={-1}
                    aria-hidden="true"
                    onChange={(event) => {
                        const files = Array.from(event.target.files ?? []);
                        // Aynı dosyalar yeniden seçilebilsin
                        event.target.value = "";
                        uploads.add(files);
                    }}
                />
            ) : null}
            {children}
        </UploadContext.Provider>
    );
}

/** Başlıktaki "Yükle"; ipucu kabul edilen dosyaları söyler */
export function UploadButton() {
    const uploads = useUploads();
    return (
        <Tooltip label={ACCEPTS} side="bottom">
            <Button variant="ghost" icon="upload" busy={uploads.progress !== null} onClick={uploads.pick}>
                Yükle
            </Button>
        </Tooltip>
    );
}

/** Boş durumdaki büyük harfli "Dosya yükle" */
export function EmptyUploadButton() {
    const uploads = useUploads();
    return (
        <Button variant="ghost" upper busy={uploads.progress !== null} onClick={uploads.pick}>
            Dosya yükle
        </Button>
    );
}

const hasFiles = (event: DragEvent<HTMLElement>): boolean => event.dataTransfer.types.includes("Files");

/**
 * İçerik alanı: üst satırı (`head`), yüklemenin durumu ve ızgara. Yazma izni varsa alana bırakılan dosyalar yüklenir;
 * sürüklerken alanın çevresinde kesik çizgi görünür.
 */
export function DropZone({ head, children }: { head: ReactNode; children: ReactNode }) {
    const uploads = useUploads();
    const [dragging, setDragging] = useState(false);
    /** İç ögelere girip çıkmak da `dragenter`/`dragleave` doğurur: alanın kendisinden çıkılınca sıfıra iner */
    const depth = useRef(0);

    const drop = uploads.enabled
        ? {
              onDragEnter: (event: DragEvent<HTMLElement>) => {
                  if (!hasFiles(event)) return;
                  event.preventDefault();
                  depth.current += 1;
                  setDragging(true);
              },
              onDragOver: (event: DragEvent<HTMLElement>) => {
                  if (!hasFiles(event)) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "copy";
              },
              onDragLeave: (event: DragEvent<HTMLElement>) => {
                  if (!hasFiles(event)) return;
                  depth.current = Math.max(0, depth.current - 1);
                  if (depth.current === 0) setDragging(false);
              },
              onDrop: (event: DragEvent<HTMLElement>) => {
                  if (!hasFiles(event)) return;
                  event.preventDefault();
                  depth.current = 0;
                  setDragging(false);
                  uploads.add(Array.from(event.dataTransfer.files));
              },
          }
        : {};

    return (
        <section className="pff-main" aria-label="Dosyalar" {...drop}>
            {head}
            <UploadStatus />
            {children}
            {dragging ? (
                <div className="pff-drop" aria-hidden="true">
                    <p className="pff-drop-title">Bırakın, görseller yüklensin</p>
                    <p className="pff-drop-text">{ACCEPTS}</p>
                </div>
            ) : null}
        </section>
    );
}

/** Sürüp giden yükleme ("2 / 5 yükleniyor") ya da sonucu: yüklenenler, yüklenemeyenler ve nedenleri */
function UploadStatus() {
    const { progress, outcome, folder, dismiss } = useUploads();
    if (progress) {
        return (
            <div className="pff-status">
                <Notice kind="info">
                    {progress.current} / {progress.total} yükleniyor…
                </Notice>
            </div>
        );
    }
    if (!outcome) return null;
    const elsewhere = outcome.folder !== null && outcome.folder !== folder ? outcome.folder : null;
    return (
        <div className="pff-status">
            {outcome.uploaded ? (
                <Notice kind="ok" onClose={dismiss}>
                    {outcome.uploaded === 1 ? "Görsel yüklendi." : `${outcome.uploaded} görsel yüklendi.`}
                    {elsewhere !== null ? (
                        <>
                            {" "}
                            Yüklenen görseller “{elsewhere}” klasöründe durur. <Link href={filesHref(elsewhere)}>Klasörü aç</Link>
                        </>
                    ) : null}
                </Notice>
            ) : null}
            {outcome.failures.length ? (
                <Notice kind="error" onClose={dismiss}>
                    {outcome.failures.length === 1 ? "Bir dosya yüklenemedi:" : `${outcome.failures.length} dosya yüklenemedi:`}
                    <ul className="pff-failures">
                        {outcome.failures.map((failure, index) => (
                            <li key={`${index}-${failure.name}`}>
                                <strong>{failure.name}</strong>: {failure.message}
                            </li>
                        ))}
                    </ul>
                </Notice>
            ) : null}
        </div>
    );
}
