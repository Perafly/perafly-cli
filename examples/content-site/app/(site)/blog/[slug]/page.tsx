import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { editable } from "@perafly/site";
import { Picture } from "@/components/site/Picture";
import { RichText } from "@/components/site/RichText";
import { formatDate, getAuthors, getPost, getPosts, isConfigured } from "@/lib/content";

type Props = { params: Promise<{ slug: string }> };

/*
 * The published posts are built ahead of time; a post published later is rendered on its first visit and cached like
 * the rest. The change hook expires the cache when a post is published, unpublished or deleted.
 */
export async function generateStaticParams(): Promise<{ slug: string }[]> {
    if (!isConfigured()) return [];
    const posts = await getPosts(100);
    return posts.flatMap((post) => (post.slug ? [{ slug: post.slug }] : []));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const post = await getPost((await params).slug);
    return post ? { title: post.title, description: post.excerpt } : {};
}

export default async function PostPage({ params }: Props) {
    const post = await getPost((await params).slug);
    if (!post) notFound();
    const author = post.author ? (await getAuthors()).get(post.author) : undefined;
    const edit = editable("posts", post);
    const editAuthor = editable("authors", author);
    const date = formatDate(post.publishedOn);
    return (
        <article className="post">
            <header className="post-header">
                <p className="post-meta">
                    <Link href="/blog">Journal</Link>
                    {date ? (
                        <time dateTime={post.publishedOn} {...edit("publishedOn")}>
                            {date}
                        </time>
                    ) : null}
                </p>
                <h1 {...edit("title")}>{post.title}</h1>
                {post.excerpt ? (
                    <p className="lead" {...edit("excerpt")}>
                        {post.excerpt}
                    </p>
                ) : null}
            </header>
            {post.cover ? <Picture image={post.cover} className="post-cover" priority {...edit("cover")} /> : null}
            <RichText className="prose" html={post.body} {...edit("body")} />
            {post.tags?.length ? (
                <ul className="tags">
                    {post.tags.map((tag, i) => (
                        <li key={`${tag}-${i}`} {...edit("tags", i)}>
                            {tag}
                        </li>
                    ))}
                </ul>
            ) : null}
            {author ? (
                <footer className="author">
                    {author.photo ? <Picture image={author.photo} className="author-photo" {...editAuthor("photo")} /> : null}
                    <div>
                        <p className="author-name" {...editAuthor("name")}>
                            {author.name}
                        </p>
                        {author.role ? (
                            <p className="muted" {...editAuthor("role")}>
                                {author.role}
                            </p>
                        ) : null}
                        {author.bio ? <p {...editAuthor("bio")}>{author.bio}</p> : null}
                    </div>
                </footer>
            ) : null}
        </article>
    );
}
