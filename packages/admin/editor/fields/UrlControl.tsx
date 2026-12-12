"use client";

/*
 * Bağlantı adresi. Yazılan olduğu gibi saklanır: yarım yazılmış bir adres silinmez ya da düzeltilmez. Sayfada
 * bağlantı olarak çizilip çizilmeyeceğine ../../core/url.ts `safeHref` karar verir; çizilmeyecekse girdinin altında
 * sessiz bir uyarı durur. Site sayfaları öneri olarak sunulur (`links`).
 */
import type { UrlField } from "../../core/types";
import { safeHref } from "../../core/url";
import { Icon } from "../icons";
import { Box, Shell, Warning, asText, describedBy, helpId, useQuietWarning, type ControlProps } from "./shared";
import { texts } from "../../i18n";

const T = texts({
  tr: { invalid: "Bu adres bağlantı olarak çizilmez.", hint: "Geçerli: /teklif-al gibi bir yol, #bolum, https://…, mailto:, tel:" },
  en: { invalid: "This URL won't work as a link.", hint: "Valid: a path like /contact, #section, https://…, mailto:, tel:" },
});

export function UrlControl({ field, value, onChange, id, links }: ControlProps<UrlField>) {
  const text = asText(value);
  const warning = useQuietWarning(text.trim() !== "" && safeHref(text) === "");
  const listId = links?.length ? `${id}-links` : undefined;
  const warnId = `${id}-warn`;
  return (
    <Shell id={id} field={field} labelFor={id}>
      <Box>
        <Icon name="link" size={16} />
        <input
          id={id}
          type="text"
          inputMode="url"
          className="pfe-input"
          value={text}
          placeholder={field.placeholder}
          list={listId}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          onChange={(event) => {
            warning.edit();
            onChange(event.target.value);
          }}
          onBlur={warning.settle}
          aria-describedby={describedBy(helpId(id, field), warning.visible && warnId)}
        />
      </Box>
      {listId ? (
        <datalist id={listId}>
          {links?.map((link, index) => (
            <option key={`${index}-${link.href}`} value={link.href} label={link.label} />
          ))}
        </datalist>
      ) : null}
      {warning.visible ? <Warning id={warnId} title={T.invalid} hint={T.hint} /> : null}
    </Shell>
  );
}
