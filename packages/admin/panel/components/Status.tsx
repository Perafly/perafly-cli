import type { RecordStatus } from "@perafly/site";
import { texts } from "../../i18n";
import "../styles/fields.css";

/*
 * Bir kaydın taslak ile yayın arasındaki yeri. Listede küçük bir çiptir (renkli nokta ve kısa ad); kayıt
 * düzenleyicisinin baş satırı aynı durumu uzun adıyla yazar (`STATUS_LINE`).
 */

/** Çipteki kısa ad */
export const STATUS_LABEL: Record<RecordStatus, string> = texts<Record<RecordStatus, string>>({
    tr: { draft: "Taslak", published: "Yayında", changed: "Yayında · değişiklik var" },
    en: { draft: "Draft", published: "Published", changed: "Published · has changes" },
});

/** Baş satırdaki uzun ad */
export const STATUS_LINE: Record<RecordStatus, string> = texts<Record<RecordStatus, string>>({
    tr: { draft: "Taslak", published: "Yayında", changed: "Yayında · yayınlanmamış değişiklik var" },
    en: { draft: "Draft", published: "Published", changed: "Published · unpublished changes" },
});

/** Taslağı olmayan bir içerikte hiçbir şey çizmez */
export function Status({ status }: { status: RecordStatus | undefined }) {
    if (!status) return null;
    return <span className={`pfc-status pfc-status-${status}`}>{STATUS_LABEL[status]}</span>;
}
