/*
 * Sitenin alt bilgisi: kaydedilmişse alt bilginin belgesi, sayfanın blokları gibi çizilir (./footer.ts); hiç
 * kaydedilmemişse (ya da varsayılana dönmüşse) koddaki alt bilgi (components/layout/Footer.tsx).
 */
import { CodeFooter } from "@site/chrome";
import { getSiteSource } from "@site/server";
import { siteData } from "@site/data";
import { Motion } from "../react/Motion";
import { Blocks, hasMotion } from "../react/render";
import { getSiteChrome, withFooterSource } from "./site";

export async function SiteFooter() {
  const chrome = await getSiteChrome();
  if (!chrome.footer) return <CodeFooter />;
  const data = siteData(withFooterSource(await getSiteSource(), chrome));
  return (
    <footer className="pf-site-footer">
      <Blocks blocks={chrome.footer.blocks} data={data} />
      {hasMotion(chrome.footer.blocks) ? <Motion /> : null}
    </footer>
  );
}
