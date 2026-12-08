import type { Metadata } from "next";
import { PostCard } from "@/components/site/PostCard";
import { getAuthors, getPosts } from "@/lib/content";

export const metadata: Metadata = { title: "Journal" };

export default async function BlogPage() {
    const [posts, authors] = await Promise.all([getPosts(), getAuthors()]);
    return (
        <section className="section journal">
            <h1>Journal</h1>
            {posts.length ? (
                <div className="post-grid">
                    {posts.map((post) => (
                        <PostCard key={post.id} post={post} author={post.author ? authors.get(post.author) : undefined} />
                    ))}
                </div>
            ) : (
                <p className="muted">No posts yet.</p>
            )}
        </section>
    );
}
