/*
 * `@site/client`: sitenin istemci bağlamı (tarayıcı). Sayfa düzenleyicisinin tuvali ve küçük resimleri sitenin istemci
 * bileşenlerini bu bağlamla çizer; yalnız panel olan sitede paket bunları kullanmaz.
 *
 * Başlangıç hâli içeriği olduğu gibi taşır (`useSiteContent()`), animasyon yoktur. Sitenin istemci bileşenleri içerik
 * okudukça ya da animasyon eklendikçe: node_modules/@perafly/admin/docs/adapters.md (`@site/client`).
 */
"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { HeaderSettings } from "@perafly/admin/core/header";
import type { ClientSiteData } from "./data";

const SiteContent = createContext<ClientSiteData | null>(null);

/** Sitenin istemci bileşenlerinin içeriği okuduğu bağlam */
export function SiteContentProvider({ data, children }: { data: ClientSiteData; children: ReactNode }) {
    return <SiteContent value={data}>{children}</SiteContent>;
}

/** Aynı bağlam, düzenleyicide henüz kaydedilmemiş üst bilgi ayarlarıyla */
export function SiteContentOverride({ header, children }: { header: HeaderSettings; children: ReactNode }) {
    const parent = useContext(SiteContent);
    const value = useMemo(() => ({ ...parent, header }), [parent, header]);
    return <SiteContent value={value}>{children}</SiteContent>;
}

/** İstemci bileşeninde içerik; bağlamın dışında boş */
export function useSiteContent(): ClientSiteData {
    return useContext(SiteContent) ?? {};
}

/** Sitenin giriş animasyonlarını kapatır (tuval, küçük resimler): başlangıçta animasyon yok */
export const disableMotion = (): void => {};
