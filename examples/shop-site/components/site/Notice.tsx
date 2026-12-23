import type { ReactNode } from "react";

/** A message for the person setting the shop up: shown where content would be, while there is none */
export function Notice({ title, children, as: Heading = "h1" }: { title: string; children: ReactNode; as?: "h1" | "h2" }) {
    return (
        <section className="notice">
            <Heading className="notice-title">{title}</Heading>
            <div className="notice-body">{children}</div>
        </section>
    );
}
