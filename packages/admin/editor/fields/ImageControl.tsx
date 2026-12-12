"use client";

/*
 * Görsel: `{ src, alt }`. Önizleme, bilgisayardan yükleme (./upload.tsx), elle yazılan adres, alternatif metin ve
 * "Kaldır".
 *
 * Önizleme yalnız sayfanın da çizeceği adresi gösterir (../../core/url.ts `safeSrc`): önizlemede görünen görsel
 * sayfada da görünür; `data:` ya da `http:` adresli bir görsel burada görünüp sitede kaybolmaz.
 */
import { useState } from "react";
import { LIMITS, type ImageField } from "../../core/types";
import { safeSrc } from "../../core/url";
import { Icon } from "../icons";
import { Button } from "../shell/ui";
import { Box, Shell, Warning, asText, describedBy, isRecord, useQuietWarning, type ControlProps } from "./shared";
import { phaseText, useImageUpload } from "./upload";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    none: "Görsel yok",
    unusable: "Bu adres kullanılamıyor",
    broken: "Önizleme açılamadı",
    replace: "Değiştir",
    upload: "Görsel yükle",
    remove: "Kaldır",
    url: "Adres",
    urlPlaceholder: "/images/… ya da https://…",
    invalid: "Bu adresteki görsel sitede görünmez.",
    invalidHint: "Geçerli: /images/vinc.jpg gibi bir yol ya da https://…",
    alt: "Alternatif metin",
    altPlaceholder: "Görseli kısaca anlatın",
  },
  en: {
    none: "No image",
    unusable: "This URL can't be used",
    broken: "The preview couldn't be loaded",
    replace: "Replace",
    upload: "Upload image",
    remove: "Remove",
    url: "URL",
    urlPlaceholder: "/images/… or https://…",
    invalid: "An image at this URL won't show on the site.",
    invalidHint: "Valid: a path like /images/photo.jpg, or https://…",
    alt: "Alt text",
    altPlaceholder: "Briefly describe the image",
  },
});

export function ImageControl({ field, value, onChange, id }: ControlProps<ImageField>) {
  const image = isRecord(value) ? value : {};
  const src = asText(image.src);
  const alt = asText(image.alt);
  const usable = safeSrc(src);
  const warning = useQuietWarning(src.trim() !== "" && usable === "");
  /** Açılamayan önizleme adresi */
  const [broken, setBroken] = useState<string | null>(null);
  const upload = useImageUpload(src, (next) => {
    setBroken(null);
    onChange({ src: next, alt });
  });

  const shown = usable !== "" && broken !== usable;
  const empty = src.trim() === "" ? T.none : usable === "" ? T.unusable : T.broken;
  const warnId = `${id}-warn`;
  const altId = `${id}-alt`;

  return (
    <Shell id={id} field={field} group>
      <div className="pfe-preview" data-empty={!shown || undefined} aria-busy={upload.busy || undefined}>
        {shown ? (
          // Düz `<img>`: herhangi bir https adresi olabilir, Next.js'in görsel işleyicisi yalnız tanımlı kaynakları açar
          // eslint-disable-next-line @next/next/no-img-element
          <img src={usable} alt="" decoding="async" onError={() => setBroken(usable)} />
        ) : (
          <span className="pfe-preview-empty">
            <Icon name="image" size={20} />
            {empty}
          </span>
        )}
        {upload.busy ? <span className="pfe-progress" aria-hidden="true" /> : null}
      </div>
      <div className="pfe-image-actions">
        {upload.input}
        <Button variant="light" size="sm" icon="upload" onClick={upload.open} busy={upload.busy}>
          {src.trim() ? T.replace : T.upload}
        </Button>
        {src !== "" ? (
          <Button
            variant="danger"
            size="sm"
            icon="trash"
            disabled={upload.busy}
            onClick={() => {
              upload.clearError();
              onChange({ src: "", alt });
            }}
          >
            {T.remove}
          </Button>
        ) : null}
      </div>
      <span className="pfe-sr" role="status">
        {phaseText(upload.phase)}
      </span>
      {upload.error ? (
        <p className="pfe-error" role="alert">
          {upload.error}
        </p>
      ) : null}
      <div className="pfe-part">
        <label className="pfe-sublabel" htmlFor={id}>
          {T.url}
        </label>
        <Box>
          <input
            id={id}
            type="text"
            inputMode="url"
            className="pfe-input"
            value={src}
            placeholder={T.urlPlaceholder}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            onChange={(event) => {
              warning.edit();
              onChange({ src: event.target.value, alt });
            }}
            onBlur={warning.settle}
            aria-describedby={describedBy(warning.visible && warnId)}
          />
        </Box>
        {warning.visible ? <Warning id={warnId} title={T.invalid} hint={T.invalidHint} /> : null}
      </div>
      <div className="pfe-part">
        <label className="pfe-sublabel" htmlFor={altId}>
          {T.alt}
        </label>
        <Box>
          <input id={altId} type="text" className="pfe-input" value={alt} maxLength={LIMITS.line} placeholder={T.altPlaceholder} onChange={(event) => onChange({ src, alt: event.target.value })} />
        </Box>
      </div>
    </Shell>
  );
}
