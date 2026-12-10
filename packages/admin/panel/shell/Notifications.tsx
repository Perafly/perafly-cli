"use client";

/*
 * Kenar çubuğunun başındaki çan: bekleyen kayıtları (../lib/home.ts `loadPending`) çanın altında açılan bir kutuda
 * listeler, bekleyen varken çanın köşesinde küçük bir nokta durur. Okundu bilgisi tutulmaz: bir kayıt bekledikçe burada
 * görünür, durumu değişince kendiliğinden düşer. Bu yüzden "okunmamış / tümü" sekmesi ve "tümünü okundu say" yoktur.
 */
import { Link } from "../../editor/shell/Link";
import { useRef, useState } from "react";
import { Icon } from "../../editor/icons";
import { Empty, IconButton, Popover } from "../../editor/shell/ui";
import { pendingText } from "../../core/admin";
import type { Waiting } from "./model";

export function Notifications({ waiting, onNavigate }: { waiting: readonly Waiting[]; onNavigate: () => void }) {
    const [open, setOpen] = useState(false);
    const anchor = useRef<HTMLButtonElement>(null);
    const any = waiting.length > 0;
    const close = () => setOpen(false);
    return (
        <span className="pfa-bell">
            <IconButton
                ref={anchor}
                icon="bell"
                label={any ? "Bildirimler: bekleyen kayıt var" : "Bildirimler"}
                aria-haspopup="dialog"
                aria-expanded={open}
                onClick={() => setOpen((value) => !value)}
            />
            {any ? <span className="pfa-bell-dot" aria-hidden="true" /> : null}
            <Popover open={open} onClose={close} anchor={anchor} label="Bildirimler" width={370}>
                <h2 className="pfa-pop-title">Bildirimler</h2>
                {any ? (
                    <ul className="pfa-notes">
                        {waiting.map((entry) => (
                            <li key={entry.collection}>
                                <Link
                                    href={entry.href}
                                    className="pfa-note"
                                    onClick={() => {
                                        close();
                                        onNavigate();
                                    }}
                                >
                                    <span className="pfa-note-dot" aria-hidden="true" />
                                    <span className="pfa-note-text">
                                        {entry.label} · {pendingText(entry)}
                                    </span>
                                    <Icon name="chevron-right" size={16} />
                                </Link>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <div className="pfa-notes-empty">
                        <Empty icon="check" title="Yeni bir şey yok" text="Bekleyen bir kayıt olduğunda burada görünür." />
                    </div>
                )}
            </Popover>
        </span>
    );
}
