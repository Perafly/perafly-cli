/*
 * Genel sitenin bir sayfası, belgesinden çizilmiş hâliyle. Yerleşik sayfaların rota dosyaları (app/(site)/…/page.tsx)
 * ve düzenleyiciyle kurulan sayfaların ortak rotası (app/(site)/[...path]/page.tsx) bunu kullanır:
 *
 *   export const generateMetadata = () => sitePageMetadata("/hakkimizda");
 *   export default function Page() { return <SitePageView path="/hakkimizda" />; }
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd } from "@site/chrome";
import { NOT_FOUND_METADATA, getContent, pageJsonLd, pageMetadata } from "@site/server";
import { Motion } from "../react/Motion";
import { Blocks, hasMotion } from "../react/render";
import { getPage } from "./store";

export async function SitePageView({ path }: { path: string }) {
  const [page, data] = await Promise.all([getPage(path), getContent()]);
  if (!page) notFound();
  return (
    <>
      <JsonLd json={pageJsonLd(page, data)} />
      <Blocks blocks={page.doc.blocks} data={data} />
      {/* Animasyon betiği yalnız animasyonu olan sayfaya gider */}
      {hasMotion(page.doc.blocks) ? <Motion /> : null}
    </>
  );
}

export async function sitePageMetadata(path: string): Promise<Metadata> {
  const [page, data] = await Promise.all([getPage(path), getContent()]);
  return page ? pageMetadata(page, data) : NOT_FOUND_METADATA;
}
