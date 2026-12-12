/*
 * Sayfalar ekranının sunucu işlemlerini çağırma biçimi. İşlemler hata fırlatmaz, cevapları düz nesnedir
 * (../../actions/pageActions.ts); ağ kopması ya da beklenmeyen bir cevap da aynı biçimde bir hata cevabına çevrilir ki
 * pencere onu gösterebilsin.
 *
 * Next'in kendi hataları yeniden fırlatılır: oturum düşmüşse işlem giriş sayfasına yönlendirir ve bu tarayıcıya bir
 * hata olarak gelir. Bu yüzden işlemler bir geçişin (`startTransition`) içinde çağrılır: geçişten çıkan hatayı Next'in
 * yönlendirme sınırı yakalar ve giriş sayfasına gider.
 */
import { unstable_rethrow } from "next/navigation";
import { texts } from "../../i18n";

const T = texts({
  tr: { unreachable: "Sunucuya ulaşılamadı. Bağlantınızı denetleyip yeniden deneyin." },
  en: { unreachable: "Couldn't reach the server. Check your connection and try again." },
});

export interface Failure {
  ok: false;
  error: string;
  field?: string;
}

const UNREACHABLE = T.unreachable;

export async function call<T extends { ok: boolean }>(action: () => Promise<T>): Promise<T | Failure> {
  try {
    const answer = await action();
    if (typeof answer === "object" && answer !== null && typeof answer.ok === "boolean") return answer;
  } catch (error) {
    unstable_rethrow(error);
  }
  return { ok: false, error: UNREACHABLE };
}

/** Cevaptaki hatalı alanın adı (`title`, `path`…); her hata cevabında bulunmaz */
export const fieldOf = (answer: object): string | undefined => ("field" in answer && typeof answer.field === "string" ? answer.field : undefined);
