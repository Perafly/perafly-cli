import { notFound } from "next/navigation";
import { requireSession } from "../../panel/lib/session";

/*
 * Panelde karşılığı olmayan her adres. Bu sayfa olmadan öyle bir adres sitenin genel "bulunamadı" sayfasına düşerdi:
 * giriş yapmış kişi panelden çıkmış gibi olurdu. Giriş yapmamış olan giriş sayfasına gider, yapmış olan panelin kendi
 * "bulunamadı" sayfasını görür (not-found.tsx).
 */
export default async function PanelCatchAll() {
    await requireSession();
    notFound();
}
