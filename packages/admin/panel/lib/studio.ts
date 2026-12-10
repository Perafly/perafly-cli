/*
 * Perafly Stüdyo'nun bu proje için adresi: panel, kendisinin düzenlemediği içerik için kişiyi oraya gönderir. Site
 * kullanıcıları orada aynı e-posta ve parolayla oturum açar.
 */

/** Stüdyo'nun kendi adresi */
const STUDIO = "https://perafly.com";

/** `STUDIO_ORIGIN` (boşluk ya da virgülle ayrılmış): başka bir yerde çalışan Stüdyo. http(s) kökeni olmayan atılır */
const extraOrigins = (): string[] =>
  (process.env.STUDIO_ORIGIN || "").split(/[\s,]+/).flatMap((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" || url.protocol === "http:" ? [url.origin] : [];
    } catch {
      return [];
    }
  });

/** Stüdyo'nun bu projedeki adresi; istenirse tek bir koleksiyonda ya da kayıtta */
export const studioUrl = (projectId: string, target?: { collection: string; record?: string }): string => {
  // Ek köken "benim Stüdyo'm orada çalışıyor" demektir: Perafly'ın kendi adresinin önüne geçer
  const origin = extraOrigins().at(-1) ?? STUDIO;
  const path = target ? `/content/${encodeURIComponent(target.collection)}${target.record ? `/${encodeURIComponent(target.record)}` : ""}` : "";
  return `${origin}/studio/${encodeURIComponent(projectId)}${path}`;
};
