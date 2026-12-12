"use client";

/*
 * Kaydedilmemiş değişiklikle sayfadan çıkmadan önce sorar. Değişiklik izleyen form (./ActionForm.tsx `track`) çizer;
 * değişiklik yokken hiçbir şeye karışmaz.
 *
 *   - Sayfadaki bağlantılar (kapat, kısa yollar, panelin başka bir ekranı): tıklama gezinmeden önce yakalanır, takımın
 *     onay penceresi açılır. "Çık" bağlantının kendisine yeniden basar: gezinme bağlantının olağan yoluyla sürer.
 *     Yeni sekmede açılan bağlantı, aynı sayfanın bir çapası (`#…`), telefon ve e-posta bağlantısı sayfadan çıkarmaz.
 *   - Tarayıcının geri ve ileri düğmeleri: Navigation API'si olan tarayıcıda aynı pencere sorulur. Olmayanda soru
 *     yoktur: panelin geçmişi Next.js'in yönettiği tek belgedir, tarayıcı o geçişte bir şey sormaz.
 *   - Yenileme, sekmeyi kapatma, başka bir siteye gitme: tarayıcının kendi sorusu (`beforeunload`).
 *
 * Pencere arayüz takımının küçük onay penceresidir (Dosyalar'daki silme onayıyla aynı); Escape ve örtü "düzenlemeye
 * dön" demektir.
 */
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button, Modal } from "../../editor/shell/ui";
import { texts } from "../../i18n";

const T = texts({
    tr: {
        title: "Değişiklikler kaydedilmedi",
        text: "Çıkarsanız yaptığınız değişiklikler kaybolur.",
        stay: "Düzenlemeye dön",
        leave: "Çık",
    },
    en: {
        title: "Changes not saved",
        text: "If you leave, the changes you made will be lost.",
        stay: "Keep editing",
        leave: "Leave",
    },
});

/** Navigation API'sinin burada kullanılan kadarı (TypeScript'in DOM tiplerinde henüz yok) */
interface NavigateEvent extends Event {
    readonly navigationType: string;
    readonly hashChange: boolean;
    readonly destination: { readonly url: string; readonly index: number; readonly key: string };
}

interface Navigation extends EventTarget {
    readonly currentEntry: { readonly index: number } | null;
    traverseTo: (key: string) => { committed: Promise<unknown>; finished: Promise<unknown> };
}

const navigationOf = (): Navigation | null => (window as unknown as { navigation?: Navigation }).navigation ?? null;

/** Adres bu sayfanın kendisi mi (çapası başka olabilir) */
const samePage = (url: URL): boolean => url.origin === location.origin && url.pathname === location.pathname && url.search === location.search;

export function LeaveGuard({ changed }: { changed: boolean }) {
    const router = useRouter();
    /** Açık soru: "Çık"ın yapacağı gezinme */
    const [asking, setAsking] = useState<{ leave: () => void } | null>(null);
    /** Kişi çıkmayı seçti: bundan sonraki gezinme sorulmaz */
    const leaving = useRef(false);

    const ask = (go: () => void) =>
        setAsking({
            leave: () => {
                leaving.current = true;
                go();
            },
        });

    const onClick = useEffectEvent((event: MouseEvent) => {
        if (!changed || leaving.current || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
        // Düzenlenen metnin içindeki bağlantı gezinmez
        if (!(anchor instanceof HTMLAnchorElement) || anchor.isContentEditable || anchor.hasAttribute("download")) return;
        if (anchor.target && anchor.target !== "_self") return;
        const url = new URL(anchor.href, location.href);
        if (url.protocol !== "http:" && url.protocol !== "https:") return;
        if (samePage(url) && url.hash) return;
        // Bağlantının kendi işleyicisi (Next.js'in bağlantısı) de çalışmaz: gezinme sorudan sonradır
        event.preventDefault();
        event.stopPropagation();
        ask(() => {
            if (anchor.isConnected) anchor.click();
            else if (url.origin === location.origin) router.push(`${url.pathname}${url.search}${url.hash}`);
            else location.assign(url.href);
        });
    });

    const onBeforeUnload = useEffectEvent((event: BeforeUnloadEvent) => {
        if (changed && !leaving.current) event.preventDefault();
    });

    const onNavigate = useEffectEvent((event: Event) => {
        const navigate = event as NavigateEvent;
        // Tarayıcı geri ve ileriyi yalnız belgenin içinde ve kişi sayfayla etkileşmişse durdurmaya izin verir
        if (!changed || leaving.current || navigate.navigationType !== "traverse" || !navigate.cancelable || navigate.hashChange) return;
        if (samePage(new URL(navigate.destination.url))) return;
        const { key, index } = navigate.destination;
        const from = navigationOf()?.currentEntry?.index;
        event.preventDefault();
        ask(() => {
            // Next.js geri ve ileriyi `popstate` ile izler: geçmişte aynı sayıda adım atılır
            if (from !== undefined && index !== from) {
                history.go(index - from);
                return;
            }
            const traversal = navigationOf()?.traverseTo(key);
            // Kayıt geçmişten düşmüşse (başka bir sekmede değişti) gezinme olmaz; hata sayfaya yansımaz
            traversal?.committed.catch(() => undefined);
            traversal?.finished.catch(() => undefined);
        });
    });

    useEffect(() => {
        const click = (event: MouseEvent) => onClick(event);
        const unload = (event: BeforeUnloadEvent) => onBeforeUnload(event);
        const navigate = (event: Event) => onNavigate(event);
        const navigation = navigationOf();
        // Yakalama evresinde: bağlantının ve Next.js'in işleyicilerinden önce
        document.addEventListener("click", click, true);
        window.addEventListener("beforeunload", unload);
        navigation?.addEventListener("navigate", navigate);
        return () => {
            document.removeEventListener("click", click, true);
            window.removeEventListener("beforeunload", unload);
            navigation?.removeEventListener("navigate", navigate);
        };
    }, []);

    if (!asking) return null;
    const stay = () => setAsking(null);
    return (
        <Modal
            title={T.title}
            size="small"
            onClose={stay}
            footer={
                <>
                    <Button variant="outline" onClick={stay}>
                        {T.stay}
                    </Button>
                    <Button
                        variant="danger"
                        solid
                        onClick={() => {
                            setAsking(null);
                            asking.leave();
                        }}
                    >
                        {T.leave}
                    </Button>
                </>
            }
        >
            <p>{T.text}</p>
        </Modal>
    );
}
