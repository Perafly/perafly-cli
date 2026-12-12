/*
 * Yönetim panelinin oturumu.
 *
 * /admin'i kullananlar projenin site kullanıcılarıdır (Perafly hesabı gerekmez). Oturum açmak bir oturum belirteci
 * verir (`pfu_…`). Bu dosya onun nerede duracağına karar verir:
 *
 *   - `HttpOnly` bir çerezde: tarayıcıdaki hiçbir betik okuyamaz;
 *   - `/admin` yoluna bağlı: genel sayfalar ve onların API rotaları bu çerezi hiç almaz;
 *   - `SameSite=Lax`: başka bir site, bir form gönderisiyle tarayıcıya bu çerezi yollatamaz.
 *
 * Panelin yaptığı her çağrı bu belirteci taşır, başka bir şey taşımaz. Projenin gizli anahtarı burada hiç
 * kullanılmaz: kullanıcının rolünü atlardı. Belirteçle, rolün vermediğini API kendisi reddeder; sayfalardaki
 * denetimler (`can`, `covers`) yalnız neyin gösterileceğine karar verir.
 */
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient, isPeraflyError, type PeraflyClient, type Session } from "@perafly/site";
import { UI_LANG, texts } from "../../i18n";

const T = texts({
    tr: { noProject: "PERAFLY_PROJECT_ID tanımlı değil: site bir Perafly projesine bağlı olmalı (node_modules/@perafly/admin/docs/install.md, adım 5)." },
    en: { noProject: "PERAFLY_PROJECT_ID isn't set: the site must be connected to a Perafly project (node_modules/@perafly/admin/docs/install.md, step 5)." },
});

export const ADMIN = "/admin";
export const LOGIN = "/admin/login";

const COOKIE = "pf_admin";
const TOKEN = /^pfu_[0-9A-Za-z]{40}$/;

const client = (token?: string): PeraflyClient => {
    const project = process.env.PERAFLY_PROJECT_ID;
    if (!project) throw new Error(T.noProject);
    // Oturumlar, kullanıcılar ve düzenlenen içerik hiçbir zaman önbellekten gelmez. API hata açıklamalarını arayüzün
    // dilinde yazar
    return createClient({ project, baseUrl: process.env.PERAFLY_API_URL || undefined, token, init: { cache: "no-store", headers: { "Accept-Language": UI_LANG } } });
};

/** Kimlik bilgisi taşımayan istemci: yalnız oturum açma ve parola bağlantıları onunla çalışır */
export const visitor = (): PeraflyClient => client();

export interface AdminSession {
    /** API'yi oturumdaki kullanıcı olarak çağırır */
    perafly: PeraflyClient;
    session: Session;
}

/**
 * Oturumdaki kullanıcı ya da `null`. İstek başına bir kez sorulur: belirtecin hâlâ geçerli olup olmadığını bilen
 * API'dir (kullanıcı çıkış yaptığında, kapatıldığında ya da parolasını başka yerde değiştirdiğinde biter).
 */
export const getSession = cache(async (): Promise<AdminSession | null> => {
    const token = (await cookies()).get(COOKIE)?.value;
    if (!token || !TOKEN.test(token)) return null;
    const perafly = client(token);
    try {
        const session = await perafly.auth.me();
        // Stüdyo'nun takım oturumları ve salt okunur önizleme belirteçleri de aynı türdendir. İkisi de burada oturum sayılmaz
        return session.kind === "user" ? { perafly, session } : null;
    } catch (error) {
        if (isPeraflyError(error) && (error.status === 401 || error.status === 403)) return null;
        throw error;
    }
});

/** Panelin sayfaları ve eylemleri için: oturum, yoksa oturum açma sayfası */
export const requireSession = async (): Promise<AdminSession> => (await getSession()) ?? redirect(LOGIN);

const cookieOptions = async () => {
    // İstek düz http ile gelmediyse `Secure`; düz http yalnız geliştirme sunucusudur
    const protocol = (await headers()).get("x-forwarded-proto")?.split(",")[0]?.trim();
    return { httpOnly: true, secure: protocol !== "http", sameSite: "lax" as const, path: ADMIN };
};

/** Yeni açılan oturumun (giriş, parola belirleme) belirtecini saklar. Yalnız Server Action'larda */
export const startSession = async (session: { token: string; expiresAt: string }): Promise<void> => {
    (await cookies()).set(COOKIE, session.token, { ...(await cookieOptions()), expires: new Date(session.expiresAt) });
};

/** Belirteci unutur. Oturumun kendisi `auth.logout()` ile biter */
export const endSession = async (): Promise<void> => {
    (await cookies()).set(COOKIE, "", { ...(await cookieOptions()), expires: new Date(0) });
};
