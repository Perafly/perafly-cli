import type { ReactNode } from "react";

/** A message for the person setting the site up: shown where content would be, while there is none */
export function Notice({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="notice">
            <h1>{title}</h1>
            <div className="notice-body">{children}</div>
        </section>
    );
}
