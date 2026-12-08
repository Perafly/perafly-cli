import type { EditProps } from "@perafly/site";
import { Picture } from "@/components/site/Picture";
import { PostCard } from "@/components/site/PostCard";
import { RichText } from "@/components/site/RichText";
import { SmartLink } from "@/components/site/SmartLink";
import { getAuthors, getPosts, type Section } from "@/lib/content";

/** Marks an element as a field of the record: `edit("sections", 0, "heading")` */
type Edit = (...path: (string | number)[]) => EditProps;

/*
 * The home page's `sections` field is a `blocks` field: an ordered list of typed sections that editors add, remove
 * and reorder in Studio. Each block type in content/schema.json has one component here. A type this file does not
 * know (added to the schema later) is skipped instead of breaking the page.
 */
export function Sections({ sections, edit }: { sections: Section[]; edit: Edit }) {
    return (
        <>
            {sections.map((section, i) => {
                const at: Edit = (...path) => edit("sections", i, ...path);
                switch (section.type) {
                    case "feature":
                        return (
                            <section key={i} className={`section feature${section.imageFirst ? " feature-flip" : ""}`} {...at()}>
                                <div className="feature-text">
                                    <h2 {...at("heading")}>{section.heading}</h2>
                                    <RichText className="prose" html={section.body} {...at("body")} />
                                    {section.link ? <SmartLink link={section.link} className="text-link" {...at("link")} /> : null}
                                </div>
                                {section.image ? <Picture image={section.image} className="feature-image" {...at("image")} /> : null}
                            </section>
                        );
                    case "highlights":
                        return (
                            <section key={i} className="section highlights" {...at()}>
                                {section.heading ? <h2 {...at("heading")}>{section.heading}</h2> : null}
                                <ul className="highlight-list">
                                    {(section.items ?? []).map((item, j) => (
                                        <li key={j} {...at("items", j)}>
                                            <h3 {...at("items", j, "title")}>{item.title}</h3>
                                            {item.text ? <p {...at("items", j, "text")}>{item.text}</p> : null}
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        );
                    case "quote":
                        return (
                            <section key={i} className="section quote" {...at()}>
                                <blockquote>
                                    <p {...at("text")}>{section.text}</p>
                                    {section.name ? (
                                        <footer>
                                            <cite {...at("name")}>{section.name}</cite>
                                            {section.role ? <span {...at("role")}>{section.role}</span> : null}
                                        </footer>
                                    ) : null}
                                </blockquote>
                            </section>
                        );
                    case "latestPosts":
                        return (
                            <section key={i} className="section latest" {...at()}>
                                <h2 {...at("heading")}>{section.heading || "Latest posts"}</h2>
                                <LatestPosts count={section.count ?? 3} />
                            </section>
                        );
                    case "callout":
                        return (
                            <section key={i} className="section callout" {...at()}>
                                <h2 {...at("heading")}>{section.heading}</h2>
                                {section.text ? <p {...at("text")}>{section.text}</p> : null}
                                {section.link ? <SmartLink link={section.link} className="button" {...at("link")} /> : null}
                            </section>
                        );
                    default:
                        return null;
                }
            })}
        </>
    );
}

async function LatestPosts({ count }: { count: number }) {
    const [posts, authors] = await Promise.all([getPosts(Math.min(Math.max(count, 1), 6)), getAuthors()]);
    if (!posts.length) return <p className="muted">No posts yet.</p>;
    return (
        <div className="post-grid">
            {posts.map((post) => (
                <PostCard key={post.id} post={post} author={post.author ? authors.get(post.author) : undefined} />
            ))}
        </div>
    );
}
