/*
 * A role's grants as a form, and back.
 *
 * Grants are data: per collection (or `*`, every collection without a row of its own) a set of actions, plus media
 * access and whether the role manages users. A collection's own row replaces `*` for that collection; an empty row
 * closes it. No React and no Next.js here; the form itself is components/admin/GrantsEditor.tsx.
 */
import type { ContentAction, Grants, MediaAccess } from "@perafly/site";

export const ACTIONS: readonly ContentAction[] = ["read", "create", "update", "delete", "publish"];
export const MEDIA: readonly MediaAccess[] = ["none", "read", "write"];
/** The row for every collection that has no row of its own */
export const ALL = "*";

const COLLECTION = /^[a-z][a-z0-9_-]{0,63}$/;

/** Input names of the form: `g.posts.publish` (a box), `g.posts.mode` (`own` or `inherit`) */
export const grantInput = (row: string, part: string): string => `g.${row}.${part}`;

/** The collections the form listed, from its hidden `rows` input */
export const formRows = (form: FormData): string[] =>
    String(form.get("rows") ?? "").split(",").filter((name) => COLLECTION.test(name));

/**
 * Reads the form into grants. A row of the current role that the form did not list (a collection this session cannot
 * see) is kept as it is: saving a role must not quietly drop rights the editor could not see.
 */
export const grantsFromForm = (form: FormData, current: Grants | null | undefined): Grants => {
    const rows = formRows(form);
    const checked = (row: string): ContentAction[] => ACTIONS.filter((action) => form.get(grantInput(row, action)) === "on");
    const content: Record<string, ContentAction[]> = {};
    const everywhere = checked(ALL);
    if (everywhere.length) content[ALL] = everywhere;
    for (const [name, actions] of Object.entries(current?.content ?? {})) {
        if (name !== ALL && !rows.includes(name)) content[name] = actions;
    }
    for (const row of rows) {
        if (form.get(grantInput(row, "mode")) === "own") content[row] = checked(row);
    }
    const media = String(form.get("media") ?? "");
    return { content, media: (MEDIA as readonly string[]).includes(media) ? (media as MediaAccess) : "none", users: form.get("users") === "on" };
};

/** One line per thing a role may do, for lists: "All collections: read, update", "posts: nothing", "Media: write" */
export const describeGrants = (grants: Grants): string[] => {
    const lines: string[] = [];
    const say = (actions: readonly ContentAction[]): string => (actions.length === ACTIONS.length ? "everything" : actions.length ? actions.join(", ") : "nothing");
    const content = grants.content ?? {};
    if (content[ALL]?.length) lines.push(`All collections: ${say(content[ALL])}`);
    for (const [name, actions] of Object.entries(content)) if (name !== ALL) lines.push(`${name}: ${say(actions)}`);
    if (grants.media !== "none") lines.push(`Media: ${grants.media}`);
    if (grants.users) lines.push("Manages users and roles");
    return lines.length ? lines : ["No rights"];
};
