"use client";

/* Shown when a page of the panel could not load (the API was unreachable, for example). */
export default function PanelError({ reset }: { error: Error; reset: () => void }) {
    return (
        <section className="notice">
            <h1>This page could not be loaded</h1>
            <div className="notice-body">
                <p>The content service did not answer. Nothing was changed.</p>
                <button type="button" className="button" onClick={reset}>
                    Try again
                </button>
            </div>
        </section>
    );
}
