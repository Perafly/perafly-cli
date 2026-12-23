import "server-only";

/*
 * Dışa aktarmaların indirme cevabı (../../next/store/products/export.ts, ../../next/store/orders/export.ts). API dışa
 * aktarmayı POST ile yapar ve CSV'yi JSON içinde verir (`{ filename, csv, count }`); panel onu tarayıcıya dosya olarak
 * verir. Hata olursa liste sayfasına `?error=<kod>` ile döner, liste cümleyi gösterir (./errors.ts `messageOf`).
 */
import { isPeraflyError, type StoreExport } from "@perafly/site";
import { safeFilename } from "./csv";
import { LOGIN, getSession, type AdminSession } from "./session";

const NO_STORE = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" };

const to = (location: string): Response => new Response(null, { status: 303, headers: { Location: location, ...NO_STORE } });

/**
 * Oturumla dışa aktarır ve CSV'yi indirme olarak verir. Oturum yoksa giriş sayfasına, API reddederse `back`'e
 * (`?error=<kod>`) gider. Başka bir hata yeniden fırlatılır.
 */
export const csvDownload = async (back: string, fallbackName: string, run: (session: AdminSession) => Promise<StoreExport>): Promise<Response> => {
    const session = await getSession();
    if (!session) return to(LOGIN);
    let file: StoreExport;
    try {
        file = await run(session);
    } catch (error) {
        if (isPeraflyError(error)) return to(`${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent(error.code)}`);
        throw error;
    }
    return new Response(file.csv, {
        status: 200,
        headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="${safeFilename(file.filename, fallbackName)}"`,
            ...NO_STORE,
        },
    });
};
