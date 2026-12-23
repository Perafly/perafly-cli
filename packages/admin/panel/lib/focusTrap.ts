/*
 * Odak tuzağının saf kuralı (../components/SheetDialog.tsx): adresle açılan yan panel (`aria-modal`) açıkken Tab odağı
 * panelin içinde tutar. Tarayıcı odağı sıradaki öğeye kendisi taşır; tuzak yalnız iki uçta araya girer (sondan Tab ilk
 * öğeye, baştan Shift+Tab son öğeye döner) ve odak panelin odaklanabilir öğelerinden birinde değilse onu içeri alır.
 *
 * Saf modüldür (DOM yok); testleri ./focusTrap.test.ts'tedir.
 */

/**
 * Tab'a basılınca odaklanacak öğenin sırası; `null`: tarayıcı kendisi taşısın. `current` odaklı öğenin panelin
 * odaklanabilir öğeleri arasındaki sırası (yoksa -1), `count` onların sayısı, `back` Shift+Tab. Odaklanabilir öğe yoksa
 * -1: odak panelin kendisinde kalır.
 */
export const trapTarget = (current: number, count: number, back: boolean): number | null => {
    if (count <= 0) return -1;
    if (current < 0 || current >= count) return back ? count - 1 : 0;
    if (back && current === 0) return count - 1;
    if (!back && current === count - 1) return 0;
    return null;
};
