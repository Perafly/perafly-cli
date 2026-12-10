"use client";

/*
 * "Çık"a kaydedilmemiş değişiklik varken basılınca düğmenin altında açılan soru: arkası örtülür, "Kaydet" kaydedip
 * çıkar (kayıt başarısızsa düzenleyicide kalınır), "Çık" değişiklikleri bırakıp çıkar. Değişiklik yoksa soru açılmaz:
 * kabuk hemen çıkar (./TopBar.tsx).
 */
import type { RefObject } from "react";
import { Button, Popover } from "./ui";
import "./shell.css";

export interface ExitPopoverProps {
  open: boolean;
  /** Sorunun altında açıldığı "Çık" düğmesi */
  anchor: RefObject<HTMLElement | null>;
  /** Kayıt sürüyor: "Kaydet" meşguldür */
  saving: boolean;
  /** Kaydet, başarılıysa çık */
  onSave: () => void;
  /** Kaydetmeden çık */
  onExit: () => void;
  onClose: () => void;
}

export function ExitPopover({ open, anchor, saving, onSave, onExit, onClose }: ExitPopoverProps) {
  return (
    <Popover open={open} onClose={onClose} anchor={anchor} label="Kaydetmeden çıkılsın mı?" dim width={300}>
      <h2 className="pfh-exit-title">Kaydetmeden çıkılsın mı?</h2>
      <p className="pfh-exit-text">Kaydedilmemiş değişiklikler silinir.</p>
      <div className="pfh-exit-actions">
        <Button busy={saving} onClick={onSave}>
          Kaydet
        </Button>
        <Button variant="danger" solid disabled={saving} onClick={onExit}>
          Çık
        </Button>
      </div>
    </Popover>
  );
}
