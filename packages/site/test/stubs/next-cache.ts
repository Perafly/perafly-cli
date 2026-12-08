/* In-memory stand-in for `next/cache`: records what was revalidated */

export const calls = { tags: [] as { tag: string; profile: unknown }[], paths: [] as string[] };

export const reset = (): void => {
    calls.tags = [];
    calls.paths = [];
};

export const revalidateTag = (tag: string, profile?: unknown): void => {
    calls.tags.push({ tag, profile });
};

export const revalidatePath = (path: string): void => {
    calls.paths.push(path);
};
