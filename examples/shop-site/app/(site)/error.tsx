"use client";

/*
 * A page of the shop failed (the API did not answer, an unexpected error). The header and footer stay; this takes the
 * page's place. The words are in both languages: an error page cannot rely on the code that just failed.
 */
export default function SiteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
    const en = typeof document !== "undefined" && document.documentElement.lang === "en";
    return (
        <section className="notice">
            <h1 className="notice-title">{en ? "This page could not be loaded" : "Bu sayfa yüklenemedi"}</h1>
            <div className="notice-body">
                <p>{en ? "The shop did not answer in time. Try again in a moment." : "Mağaza zamanında yanıt vermedi. Birazdan tekrar deneyin."}</p>
                <p>
                    <button type="button" className="button button-primary" onClick={reset}>
                        {en ? "Try again" : "Tekrar dene"}
                    </button>
                </p>
            </div>
        </section>
    );
}
