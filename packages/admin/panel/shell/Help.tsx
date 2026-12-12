"use client";

/*
 * Kenar çubuğunun altındaki yardım düğmesi: panelin klavye kısayolları ve panelin ne olduğu, tek satırda. Panel sitenin
 * kendi parçasıdır; içerik, dosyalar ve kullanıcılar Perafly'da durur.
 */
import { useRef, useState } from "react";
import { IconButton, Kbd, Popover } from "../../editor/shell/ui";
import { texts } from "../../i18n";

const T = texts({
    tr: {
        search: "Aramayı açar (bir alana yazarken değil)",
        move: "Arama sonuçlarında gezinir",
        open: "Seçili sonucu açar",
        close: "Pencereyi ya da açılır kutuyu kapatır",
        help: "Yardım",
        title: "Klavye kısayolları",
        note: "Bu panel sitenizin bir parçasıdır; içerik, dosyalar ve kullanıcılar Perafly'da saklanır.",
    },
    en: {
        search: "Opens search (not while typing in a field)",
        move: "Moves through search results",
        open: "Opens the selected result",
        close: "Closes the dialog or popover",
        help: "Help",
        title: "Keyboard shortcuts",
        note: "This panel is part of your site; content, files and users are stored in Perafly.",
    },
});

const SHORTCUTS: readonly { keys: readonly string[]; text: string }[] = [
    { keys: ["/"], text: T.search },
    { keys: ["↑", "↓"], text: T.move },
    { keys: ["Enter"], text: T.open },
    { keys: ["Esc"], text: T.close },
];

export function Help() {
    const [open, setOpen] = useState(false);
    const anchor = useRef<HTMLButtonElement>(null);
    return (
        <>
            <IconButton ref={anchor} icon="help" label={T.help} tip="top" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((value) => !value)} />
            <Popover open={open} onClose={() => setOpen(false)} anchor={anchor} side="top" label={T.help} width={320}>
                <h2 className="pfa-pop-title">{T.title}</h2>
                <dl className="pfa-keys">
                    {SHORTCUTS.map((entry) => (
                        <div key={entry.text} className="pfa-keys-row">
                            <dt>
                                {entry.keys.map((key) => (
                                    <Kbd key={key}>{key}</Kbd>
                                ))}
                            </dt>
                            <dd>{entry.text}</dd>
                        </div>
                    ))}
                </dl>
                <p className="pfa-help-note">{T.note}</p>
            </Popover>
        </>
    );
}
