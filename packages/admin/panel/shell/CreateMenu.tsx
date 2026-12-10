"use client";

/*
 * Bölüm açılış sayfasının "Oluştur" düğmesi: bölümde rolün kayıt ekleyebildiği her liste için bir satırlık menü
 * (../../next/panel/section.tsx). Tek satır kalırsa menü yoktur: sayfa doğrudan o bağlantıyı çizer.
 */
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button, Menu, Popover } from "../../editor/shell/ui";

export function CreateMenu({ entries }: { entries: readonly { label: string; href: string }[] }) {
    const router = useRouter();
    const anchor = useRef<HTMLButtonElement>(null);
    const [open, setOpen] = useState(false);
    return (
        <>
            <Button ref={anchor} trailing="chevron-down" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
                Oluştur
            </Button>
            <Popover open={open} onClose={() => setOpen(false)} anchor={anchor} align="end" label="Oluştur">
                <Menu
                    label="Oluştur"
                    items={entries.map((entry) => ({ id: entry.href, label: entry.label, icon: "plus" }))}
                    onSelect={(href) => {
                        setOpen(false);
                        router.push(href);
                    }}
                />
            </Popover>
        </>
    );
}
