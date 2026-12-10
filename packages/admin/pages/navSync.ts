/*
 * Adresi değişen ya da silinen sayfanın menüdeki satırı da değişir ya da kalkar (../actions/pageActions.ts çağırır).
 * Server Action değildir: tarayıcıdan çağrılamaz.
 */
import "server-only";
import { updateTag } from "next/cache";
import { collectionTag } from "@perafly/site/next";
import type { PeraflyClient } from "@perafly/site";
import { dropPath, normalizeNav, renamePath, sameNav } from "../core/nav";
import { SETTINGS } from "./admin";

/** `from` adresindeki sayfa `to`'ya taşındı (`to` `null`: silindi). Hata sayfanın işini bozmaz: menü bir sonraki kayıtta düzelir */
export const followPath = async (perafly: PeraflyClient, from: string, to: string | null): Promise<void> => {
  if (from === to) return;
  try {
    const settings = perafly.single<{ nav?: unknown }>(SETTINGS);
    const nav = normalizeNav((await settings.get())?.nav);
    if (!nav) return;
    const next = to === null ? dropPath(nav, from) : renamePath(nav, from, to);
    if (sameNav(next, nav)) return;
    await settings.save({ nav: next });
    updateTag(collectionTag(SETTINGS));
  } catch {
    // Sitede olmayan sayfanın satırı zaten çizilmez (../core/nav.ts `resolveNav`)
  }
};
