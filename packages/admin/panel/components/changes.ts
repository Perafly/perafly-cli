/*
 * Formun değişiklik izlemesinin tarayıcıdaki yardımcıları (./ActionForm.tsx `track`).
 *
 * Bir formun "değişti mi" sorusu, formun kayda gidecek değerlerinin iki fotoğrafı karşılaştırılarak cevaplanır:
 * yüklendiği hâli (girdilerin varsayılanları: sunucunun çizdiği değerler) ve şimdiki hâli. Kişinin yazdığı girdi
 * `input` ve `change` olayı doğurur; değeri React durumundan gizli bir girdiye yazılan düzenleyiciler (yapılı alan,
 * liste, zengin metin, görsel, izinler) ise değer değişince `CHANGE_EVENT` yayar: programla değişen değer hiçbir olay
 * doğurmaz.
 *
 * Gizli girdi karşılaştırılacak hâlini ayrıca verebilir (`data-pfc-compare`): yapılı alanın JSON'u düzenleyicinin ara
 * hâllerini de taşır (boş bırakılan metin, yazılırken metin olan sayı), "değişti mi" sadeleştirilmiş değerlerle
 * anlaşılır (../lib/structured.ts `structuredText`, sunucunun da baktığı).
 */
import { useEffect, type RefObject } from "react";

/** Değeri programla değişen girdinin yaydığı olay; forma kadar kabarır */
export const CHANGE_EVENT = "pfc-change";

/** Girdinin karşılaştırılacak hâlini taşıyan özellik (`dataset.pfcCompare`) */
const COMPARE = "pfcCompare";

/** Formda değeri olmayan girdiler */
const VALUELESS = new Set(["submit", "button", "reset", "image", "file"]);

/**
 * `value` her değiştiğinde (ve öge ilk kurulduğunda) `ref`'teki ögeden `CHANGE_EVENT` yayar. Olay işlendiğinde yeni
 * değer sayfadadır: etki React çizimi uyguladıktan sonra çalışır.
 */
export const useSignalChange = (ref: RefObject<HTMLElement | null>, value: string): void => {
    useEffect(() => {
        ref.current?.dispatchEvent(new Event(CHANGE_EVENT, { bubbles: true }));
    }, [ref, value]);
};

/** Seçim kutusunun gönderilecek seçenekleri: şimdiki seçim ya da varsayılanı (hiçbiri işaretli değilse ilk açık seçenek) */
const chosen = (select: HTMLSelectElement, defaults: boolean): HTMLOptionElement[] => {
    const options = Array.from(select.options);
    if (!defaults) return options.filter((option) => option.selected && !option.disabled);
    const marked = options.filter((option) => option.defaultSelected);
    if (marked.length || select.multiple) return marked.filter((option) => !option.disabled);
    const first = options.find((option) => !option.disabled);
    return first ? [first] : [];
};

/**
 * Formun gönderilecek değerleri, karşılaştırılabilir tek metin olarak. `defaults`: girdilerin şimdiki değerleri yerine
 * varsayılanları (sunucunun çizdiği hâl); sayfa açılmadan yazılmaya başlanan değer de böylece değişiklik sayılır.
 * Kapalı girdiler gönderilmez, sayılmaz; React ve Next.js'in eylem alanları (`$ACTION_…`) kaydın parçası değildir.
 */
export const formSnapshot = (form: HTMLFormElement, defaults: boolean): string => {
    const entries: string[] = [];
    for (const element of Array.from(form.elements)) {
        if (!(element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement)) continue;
        const { name } = element;
        if (!name || name.startsWith("$") || element.disabled || element.matches(":disabled")) continue;
        if (element instanceof HTMLSelectElement) {
            for (const option of chosen(element, defaults)) entries.push(name, option.value);
        } else if (element instanceof HTMLTextAreaElement) {
            entries.push(name, defaults ? element.defaultValue : element.value);
        } else if (element.type === "checkbox" || element.type === "radio") {
            if (defaults ? element.defaultChecked : element.checked) entries.push(name, element.value);
        } else if (!VALUELESS.has(element.type)) {
            entries.push(name, element.dataset[COMPARE] ?? (defaults ? element.defaultValue : element.value));
        }
    }
    return JSON.stringify(entries);
};
