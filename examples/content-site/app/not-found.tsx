import Link from "next/link";

export default function NotFound() {
    return (
        <main className="page page-alone">
            <section className="notice">
                <p className="notice-mark" aria-hidden="true">
                    404
                </p>
                <h1>Page not found</h1>
                <div className="notice-body">
                    <p>There is nothing at this address. It may have moved, or the link may have a typo in it.</p>
                    <p>
                        <Link href="/" className="button">
                            Go to the home page
                        </Link>
                    </p>
                </div>
            </section>
        </main>
    );
}
