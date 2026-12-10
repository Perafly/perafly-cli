/*
 * Site stillerinin sunucudaki yüzü: kayıttaki temayı okur, doğrular ve CSS'e çevirir.
 *
 * Tema `settings` kaydının `theme` alanında durur (content/schema.json). O koleksiyonda taslak yoktur: kaydedilen
 * tema hemen yayındadır. Hiç kaydedilmemiş ya da varsayılana döndürülmüş tema hiçbir CSS üretmez.
 */
import "server-only";
import { cache } from "react";
import { getRawTheme } from "@site/server";
import { normalizeTheme, themeCss, type SiteTheme } from "../core/theme";
import { FONT_STACKS } from "../react/fonts";

/** Sitenin geçerli teması */
export const getTheme = cache(async (): Promise<SiteTheme> => normalizeTheme(await getRawTheme()));

/** Temanın CSS'i; varsayılan temada boş metin */
export const getThemeCss = cache(async (): Promise<string> => themeCss(await getTheme(), FONT_STACKS));
