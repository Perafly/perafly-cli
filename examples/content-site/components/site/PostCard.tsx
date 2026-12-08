import Link from "next/link";
import { editable } from "@perafly/site";
import { Picture } from "@/components/site/Picture";
import { formatDate, type AuthorRecord, type PostRecord } from "@/lib/content";

/** A post in a list. The card links to the post; its fields are marked so Studio can open the post from here */
export function PostCard({ post, author }: { post: PostRecord; author?: AuthorRecord }) {
    const edit = editable("posts", post);
    const date = formatDate(post.publishedOn);
    const href = post.slug ? `/blog/${encodeURIComponent(post.slug)}` : "/blog";
    return (
        <article className="post-card">
            {post.cover ? (
                <Link href={href} className="post-card-cover" tabIndex={-1} aria-hidden="true">
                    <Picture image={post.cover} {...edit("cover")} />
                </Link>
            ) : null}
            <div className="post-card-body">
                <p className="post-meta">
                    {date ? <time dateTime={post.publishedOn}>{date}</time> : null}
                    {author?.name ? <span>{author.name}</span> : null}
                </p>
                <h3 className="post-card-title">
                    <Link href={href} {...edit("title")}>
                        {post.title || "Untitled"}
                    </Link>
                </h3>
                {post.excerpt ? <p {...edit("excerpt")}>{post.excerpt}</p> : null}
            </div>
        </article>
    );
}
