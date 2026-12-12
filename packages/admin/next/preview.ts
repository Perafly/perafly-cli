/*
 * Panelden taslak önizleme: `/admin/preview?collection=<ad>&record=<kimlik>`.
 *
 * Oturumdaki kullanıcı için bir saatlik, yalnız okuyan bir önizleme belirteci ister ve sitenin önizleme ucuna
 * (`/api/perafly/preview`) yönlendirir; o uç belirteci doğrular, taslak modunu açar ve kaydın sayfasına gider.
 * Önizleme belirteci panel oturumu değildir: hiçbir şey yazamaz, kullanıcının okuyabildiğinden fazlasını okuyamaz.
 *
 * Bu uç `/admin` altındadır, çünkü panel çerezi yalnız bu yola gönderilir (lib/admin/session.ts).
 */
import type { Fields } from "@perafly/site";
import { isPeraflyError } from "@perafly/site";
import { texts } from "../i18n";
import { LOGIN, getSession } from "../panel/lib/session";
import { publicPath } from "@site/config";

const T = texts({
    tr: { missing: "Önizlenecek kayıt bulunamadı.", failed: "Önizleme açılamadı. Yeniden deneyin." },
    en: { missing: "No record to preview was found.", failed: "The preview couldn't be opened. Try again." },
});

const NO_STORE = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };

const to = (location: string): Response => new Response(null, { status: 307, headers: { Location: location, ...NO_STORE } });

const plain = (status: number, message: string): Response => new Response(message, { status, headers: { "Content-Type": "text/plain; charset=utf-8", ...NO_STORE } });

export async function GET(request: Request): Promise<Response> {
    const current = await getSession();
    if (!current) return to(LOGIN);
    const query = new URL(request.url).searchParams;
    const collection = query.get("collection") ?? "";
    const ref = query.get("record") ?? "";
    try {
        // Kaydı okuyamayan (ya da olmayan kaydı isteyen) için sayfa yoktur
        const record = collection && ref ? await current.perafly.collection<Fields>(collection).get(ref, { draft: true }) : null;
        const path = publicPath(collection, record) ?? "/";
        const { token } = await current.perafly.auth.preview();
        return to(`/api/perafly/preview?token=${encodeURIComponent(token)}&to=${encodeURIComponent(path)}`);
    } catch (error) {
        if (isPeraflyError(error) && (error.status === 401 || error.status === 403 || error.status === 404)) return plain(404, T.missing);
        return plain(502, T.failed);
    }
}
