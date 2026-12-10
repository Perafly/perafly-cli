/*
 * Site stillerini sayfaya basar: genel sitenin düzeni (app/(site)/layout.tsx) ve bulunamayan adreslerin sayfası
 * kullanır. Tema varsayılansa hiçbir şey basmaz.
 *
 * CSS yalnız doğrulanmış değerlerden kurulur (../core/theme.ts): içinde temaya yazılmış hiçbir metin yoktur.
 */
import { getThemeCss } from "../pages/theme";

export async function ThemeStyle() {
  const css = await getThemeCss();
  return css ? <style data-pf-site-theme="">{css}</style> : null;
}
