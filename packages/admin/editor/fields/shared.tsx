"use client";

/*
 * Denetimlerin ortak parçaları: alanın çerçevesi (etiket, denetim, açıklama) ve sessiz uyarı.
 *
 * Değer belgeden gelir ve güvenilmez: yanlış biçimli olabilir (metin yerine sayı, nesne yerine dizi). Denetim onu
 * gösterebildiği kadar gösterir ve hiçbir zaman değiştirmez; her düzenleme `onChange`'e yeni bir değer olarak gider.
 */
import { useState, type ReactNode } from "react";
import type { Field } from "../../core/types";
import { Icon } from "../icons";
import { cx, type Palette } from "../shell/ui";

/** Bir denetimin aldığı her şey: FieldControl'ün sözleşmesi, alan türüne daraltılmış */
export interface ControlProps<F extends Field = Field> {
  field: F;
  /** Alanın belgedeki değeri; biçimi yanlış olabilir */
  value: unknown;
  /** Alanın yeni değerinin tamamı */
  onChange: (value: unknown) => void;
  /** Etiket ve girdi kimliklerinin öneki */
  id: string;
  /** Adres alanlarında öneri olarak sunulan site sayfaları */
  links?: readonly { href: string; label: string }[];
  /** Renk alanlarında sunulan site paleti */
  palette?: Palette;
}

export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Değer metin olarak. Sayı metne çevrilir (normalize.ts de öyle yapar); başka her şey boş metindir */
export const asText = (value: unknown): string => {
  if (typeof value === "string") return value;
  return typeof value === "number" && Number.isFinite(value) ? String(value) : "";
};

/** `aria-describedby` için kimlikler; boş olanlar atlanır */
export const describedBy = (...ids: (string | false | null | undefined)[]): string | undefined => ids.filter(Boolean).join(" ") || undefined;

/** Alanın açıklamasının kimliği; açıklaması yoksa yok */
export const helpId = (id: string, field: Field): string | undefined => (field.help ? `${id}-help` : undefined);

/** "Madde" → "madde": cümle içinde ögenin adı */
export const lower = (text: string): string => text.toLocaleLowerCase("tr-TR");

interface ShellProps {
  id: string;
  field: Field;
  /** Etiketin bağlandığı girdinin kimliği. Verilmezse etiket bir başlıktır ve denetim ona `${id}-label` ile bağlanır */
  labelFor?: string;
  /** Etiket satırının sağı: sayaç, biçim düğmeleri, anahtar. Etiket satırı hep yerinde durur: burada beliren şey kaydırmaz */
  aside?: ReactNode;
  /** Bütün alan bir gruptur (görsel, liste, açıklamalı anahtar): etiketi grubun adı, açıklaması grubun açıklaması olur */
  group?: boolean;
  /** Etiket ve denetim yan yana, tek satırda (anahtar): etiket küçük büyük harf değil, satır yazısıdır */
  inline?: boolean;
  children?: ReactNode;
}

/** Bir alan: etiket, denetim, açıklama */
export function Shell({ id, field, labelFor, aside, group, inline, children }: ShellProps) {
  const labelId = `${id}-label`;
  return (
    <div
      className={cx("pfe-field", `pfe-field-${field.type}`, inline && "pfe-field-inline")}
      role={group ? "group" : undefined}
      aria-labelledby={group ? labelId : undefined}
      aria-describedby={group ? helpId(id, field) : undefined}
    >
      <div className="pfe-head">
        {labelFor ? (
          <label className="pfe-label" id={labelId} htmlFor={labelFor}>
            {field.label}
          </label>
        ) : (
          <span className="pfe-label" id={labelId}>
            {field.label}
          </span>
        )}
        {aside ? <div className="pfe-aside">{aside}</div> : null}
      </div>
      {children}
      {field.help ? (
        <p className="pfe-help" id={`${id}-help`}>
          {field.help}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Girdinin gri kutusu (arayüz takımının metin kutusunun görünüşü): içinde girdi (`.pfe-input`) ve isteğe bağlı simge.
 * Kutunun boş yerine ya da simgeye basmak girdiye odaklanır. Girdi bu dosyada değil, denetimdedir: biçim düğmeleri ve
 * kendiliğinden uzayan kutu girdinin kendisine erişir.
 */
export function Box({ children, multiline, invalid }: { children: ReactNode; multiline?: boolean; invalid?: boolean }) {
  return (
    <div
      className={cx("pfe-box", multiline && "pfe-box-multi", invalid && "is-invalid")}
      onPointerDown={(event) => {
        if (event.target instanceof Element && event.target.closest("button, a, input, textarea, select")) return;
        event.preventDefault();
        event.currentTarget.querySelector<HTMLElement>(".pfe-input")?.focus();
      }}
    >
      {children}
    </div>
  );
}

/** Girdinin altındaki sessiz uyarı: ne olduğu ve neyin geçtiği, iki kısa satır */
export function Warning({ id, title, hint }: { id: string; title: string; hint: string }) {
  return (
    <div className="pfe-warn" id={id}>
      <Icon name="warn" size={14} />
      <p>
        {title} <span className="pfe-warn-hint">{hint}</span>
      </p>
    </div>
  );
}

/**
 * Yazılan adres kullanılamıyorsa gösterilen uyarının zamanlaması. Kişi bir adresi baştan yazarken adres çoğu harfte
 * geçersizdir ("h", "ht", "https:/"): uyarı her harfte belirip kaybolup alttaki alanları oynatmasın diye yazarken
 * görünmez, girdiden çıkınca görünür. Görünürken düzeltmeye başlanırsa adres geçerli olana kadar görünür kalır.
 */
export function useQuietWarning(invalid: boolean) {
  const [held, setHeld] = useState(false);
  const visible = invalid && !held;
  return {
    visible,
    /** Kişi yazdı */
    edit: () => {
      if (!visible && !held) setHeld(true);
    },
    /** Kişi girdiden çıktı */
    settle: () => {
      if (held) setHeld(false);
    },
  };
}
