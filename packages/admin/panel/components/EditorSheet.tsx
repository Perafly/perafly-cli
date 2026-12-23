/*
 * Mağazanın tam ekran düzenleyicileri (ürün, sipariş, müşteri, indirim) ve sağdan açılan yan panel.
 *
 * `EditorSheet`: kayıt düzenleyicisinin yüzeyi (../../next/panel/record.tsx ile aynı görünüş). Baş satırında solda
 * "İptal" (ya da "Kapat"), ortada başlık ve altında küçük durum satırı, sağda işlemler (`actions`: sil, çoğalt, kaydet);
 * solda isteğe bağlı çapa listesi (`aside`), ortada kartlar. Escape sayfayı kapatır; açık bir menü varsa önce onu
 * (./DropDismiss.tsx: düzenleyicinin içindeki açılır menüler dışarı tıklayınca ve Escape'le kapanır). Kaydet düğmesi
 * formun dışındaysa `form=` ile bağlanır; başlıkta ilk olarak `defaultSubmit` (gizli varsayılan düğme) verilirse Enter
 * onu gönderir.
 *
 * `EditorCard`: başlıklı kart; `id` çapa listesinin hedefidir, `action` başlığın sağındaki bağlantı ya da düğmedir.
 *
 * `SideSheet`: adresle açılan yan panel (`?edit=…`). Açık olup olmadığına sayfa karar verir: panel çizildiyse açıktır.
 * Örtü ve "Kapat" `closeHref`'e gider, Escape de (yalnız panelin kapatıcısı çalışır; altındaki düzenleyicininki değil). İçerik bir form olabilir; altlık (`footer`) düğmeleri `form=` ile bağlanır.
 * Pencerenin kendisi ./SheetDialog.tsx'tir: JavaScript'le odak panelin içinde kalır (Tab tuzağı) ve panel kapanınca onu
 * açan öğeye döner; JavaScript'siz aynı `aside` çizilir.
 */
import type { ReactNode } from "react";
import { Icon } from "../../editor/icons";
import { Link } from "../../editor/shell/Link";
import { texts } from "../../i18n";
import { Sheet } from "../shell/Sheet";
import { CloseOnEscape } from "../settings/CloseOnEscape";
import { DropDismiss } from "./DropDismiss";
import { SheetDialog } from "./SheetDialog";
import "../styles/record.css";
import "../styles/kit.css";

const T = texts({
    tr: { cancel: "İptal", close: "Kapat" },
    en: { cancel: "Cancel", close: "Close" },
});

export interface EditorSheetProps {
    /** Yüzeyin ekran okuyucu adı ("Ürün: Kupa") */
    label: string;
    title: ReactNode;
    /** Başlığın altındaki küçük satır (tür, durum, "Kaydedilmemiş değişiklikler yok") */
    subtitle?: ReactNode;
    /** Kapatınca gidilen liste */
    closeHref: string;
    /** "İptal" yerine "Kapat" (yazma yetkisi yokken) */
    readOnly?: boolean;
    /** Sağdaki işlemler */
    actions?: ReactNode;
    /** Başlıktan önce, görünmeyen varsayılan gönder düğmesi (Enter onu tetikler) */
    defaultSubmit?: ReactNode;
    /** Sol sütun: çapa listesi (`AnchorNav`) */
    aside?: ReactNode;
    children: ReactNode;
}

export function EditorSheet({ label, title, subtitle, closeHref, readOnly, actions, defaultSubmit, aside, children }: EditorSheetProps) {
    const head = (
        <div className="pfc-head">
            {defaultSubmit ?? null}
            <Link className="pfc-head-close" href={closeHref}>
                {readOnly ? T.close : T.cancel}
            </Link>
            <div className="pfc-head-titles">
                <h1 className="pfc-head-title">{title}</h1>
                {subtitle ? <p className="pfc-head-state">{subtitle}</p> : null}
            </div>
            <div className="pfc-head-actions">{actions ?? null}</div>
            <CloseOnEscape href={closeHref} />
            <DropDismiss />
        </div>
    );
    return (
        <Sheet label={label} layout="editor" head={head} aside={aside}>
            <div className="pfa-sheet-col">{children}</div>
        </Sheet>
    );
}

export function EditorCard({ id, title, action, children }: { id: string; title: string; action?: ReactNode; children: ReactNode }) {
    return (
        <section className="pfc-card" id={id} aria-labelledby={`${id}-title`}>
            <div className="pfk-card-head">
                <h2 className="pfc-card-title" id={`${id}-title`}>
                    {title}
                </h2>
                {action ? <div className="pfk-card-action">{action}</div> : null}
            </div>
            <div className="pfc-card-body">{children}</div>
        </section>
    );
}

export function SideSheet({ title, closeHref, wide, footer, children }: { title: string; closeHref: string; wide?: boolean; footer?: ReactNode; children: ReactNode }) {
    return (
        <>
            <Link className="pfk-sheet-back" href={closeHref} aria-label={T.close} tabIndex={-1} />
            <SheetDialog className={wide ? "pfk-sheet pfk-sheet-wide" : "pfk-sheet"} label={title}>
                <div className="pfk-sheet-head">
                    <h2 className="pfk-sheet-title">{title}</h2>
                    <Link className="pfs-ibtn" href={closeHref} aria-label={T.close}>
                        <Icon name="close" size={18} />
                    </Link>
                </div>
                <div className="pfk-sheet-body">{children}</div>
                {footer ? <div className="pfk-sheet-foot">{footer}</div> : null}
            </SheetDialog>
            <CloseOnEscape href={closeHref} layer />
        </>
    );
}
