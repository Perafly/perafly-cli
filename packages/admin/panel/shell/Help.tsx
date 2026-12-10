"use client";

/*
 * Kenar çubuğunun altındaki yardım düğmesi: panelin klavye kısayolları ve panelin ne olduğu, tek satırda. Panel sitenin
 * kendi parçasıdır; içerik, dosyalar ve kullanıcılar Perafly'da durur.
 */
import { useRef, useState } from "react";
import { IconButton, Kbd, Popover } from "../../editor/shell/ui";

const SHORTCUTS: readonly { keys: readonly string[]; text: string }[] = [
    { keys: ["/"], text: "Aramayı açar (bir alana yazarken değil)" },
    { keys: ["↑", "↓"], text: "Arama sonuçlarında gezinir" },
    { keys: ["Enter"], text: "Seçili sonucu açar" },
    { keys: ["Esc"], text: "Pencereyi ya da açılır kutuyu kapatır" },
];

export function Help() {
    const [open, setOpen] = useState(false);
    const anchor = useRef<HTMLButtonElement>(null);
    return (
        <>
            <IconButton ref={anchor} icon="help" label="Yardım" tip="top" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((value) => !value)} />
            <Popover open={open} onClose={() => setOpen(false)} anchor={anchor} side="top" label="Yardım" width={320}>
                <h2 className="pfa-pop-title">Klavye kısayolları</h2>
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
                <p className="pfa-help-note">Bu panel sitenizin bir parçasıdır; içerik, dosyalar ve kullanıcılar Perafly&apos;da saklanır.</p>
            </Popover>
        </>
    );
}
