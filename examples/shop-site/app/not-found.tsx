import Link from "next/link";
import { messages, siteLocale } from "@/lib/i18n";
import "./shop.css";

export default function NotFound() {
    const t = messages(siteLocale());
    return (
        <main className="page page-alone" id="content">
            <section className="notice">
                <p className="notice-mark" aria-hidden="true">
                    404
                </p>
                <h1 className="notice-title">{t.page.notFoundTitle}</h1>
                <div className="notice-body">
                    <p>{t.page.notFoundText}</p>
                    <p>
                        <Link href="/" className="button button-primary">
                            {t.page.goHome}
                        </Link>
                    </p>
                </div>
            </section>
        </main>
    );
}
