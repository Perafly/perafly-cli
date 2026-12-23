"use client";

/*
 * Satış araçlarının altındaki şerit: mağaza ayarlarına götürür, "Kapat" onu bu tarayıcıda gizler (yerel depoda bir
 * işaret). JavaScript'siz şerit görünür kalır ve "Kapat" düğmesi çizilmez: bağlantı yine çalışır.
 */
import { useEffect, useState, type ReactNode } from "react";
import { texts } from "../../../i18n";

const T = texts({
    tr: { close: "Kapat" },
    en: { close: "Close" },
});

const KEY = "perafly:admin:selling-tools-strip";

export function DismissStrip({ children, label }: { children: ReactNode; label: string }) {
    const [enhanced, setEnhanced] = useState(false);
    const [hidden, setHidden] = useState(false);
    useEffect(() => {
        setEnhanced(true);
        try {
            setHidden(window.localStorage.getItem(KEY) === "1");
        } catch {
            // Depo kapalıysa şerit görünür kalır
        }
    }, []);
    if (hidden) return null;
    return (
        <aside className="pfd-strip" aria-label={label}>
            <div className="pfd-strip-body">{children}</div>
            {enhanced ? (
                <button
                    type="button"
                    className="pfs-btn pfs-btn-ghost pfs-btn-sm pfs-btn-upper"
                    onClick={() => {
                        setHidden(true);
                        try {
                            window.localStorage.setItem(KEY, "1");
                        } catch {
                            // Yalnız bu açılışta gizlenir
                        }
                    }}
                >
                    <span className="pfs-btn-text">{T.close}</span>
                </button>
            ) : null}
        </aside>
    );
}
