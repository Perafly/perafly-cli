#!/usr/bin/env node
/*
 * Fills the project with the example content in content/seed.json, so the site has something to show and to edit.
 *
 *   npm run seed            after `perafly data apply content/schema.json`
 *
 * It runs the `perafly` command you are already signed in with, so it needs no key of its own. It only adds: if the
 * project already has authors or posts it stops without changing anything.
 *
 * The commands it runs are the ones you would type:
 *
 *   perafly data add authors --file -            (one per author; the answer carries the new record's id)
 *   perafly data add posts --file - --publish    (with `author` set to that id)
 *   perafly data update settings single --file -
 *   perafly data update home single --file - --publish
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

/** `PERAFLY_BIN` runs another build of the CLI, for example "node ../../dist/cli.js" */
const [bin, ...prefix] = (process.env.PERAFLY_BIN || "perafly").split(" ");

/**
 * With `--json` the CLI answers an error as { "error": { code, message, recovery } }. This turns it into what to read
 * and what to do next; anything else is passed on as it is.
 */
const explain = (text) => {
    let problem = null;
    try {
        problem = JSON.parse(text.split("\n").pop()).error;
    } catch {
        // not JSON: the text itself is the message
    }
    if (!problem?.message) return text;
    if (problem.code === "collection_not_found") {
        return "The project has no content collections yet. Create them first: perafly data apply content/schema.json\n(on a plan without change hooks add --no-hooks), then run npm run seed again.";
    }
    return `${problem.message}${problem.recovery ? `\nNext: ${problem.recovery}` : ""}`;
};

const perafly = (args, input) => {
    try {
        const out = execFileSync(bin, [...prefix, ...args, "--json"], { input: input === undefined ? undefined : JSON.stringify(input), encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
        return JSON.parse(out).data;
    } catch (error) {
        if (error.code === "ENOENT") throw new Error("The `perafly` command was not found. Install it (npm install -g perafly) and sign in with `perafly login`.");
        // The CLI's own message says what is wrong (not signed in, no project linked, a validation error)
        throw new Error(explain(String(error.stderr || error.stdout || error.message).trim()));
    }
};

const count = (collection) => {
    const page = perafly(["data", "ls", collection, "--limit", "1"]);
    return (Array.isArray(page) ? page : page.data ?? []).length;
};

try {
    const seed = JSON.parse(readFileSync(new URL("../content/seed.json", import.meta.url), "utf8"));

    if (count("authors") > 0 || count("posts") > 0) {
        console.log("The project already has authors or posts. Nothing was changed.");
        process.exit(0);
    }

    const authors = new Map();
    for (const { key, ...author } of seed.authors) {
        authors.set(key, perafly(["data", "add", "authors", "--file", "-"], author).id);
        console.log(`Added author  ${author.name}`);
    }

    for (const { author, ...post } of seed.posts) {
        perafly(["data", "add", "posts", "--file", "-", "--publish"], { ...post, ...(authors.has(author) ? { author: authors.get(author) } : {}) });
        console.log(`Published     ${post.title}`);
    }

    perafly(["data", "update", "settings", "single", "--file", "-"], seed.settings);
    console.log("Saved         Site settings");

    perafly(["data", "update", "home", "single", "--file", "-", "--publish"], seed.home);
    console.log("Published     Home page");

    console.log("\nDone. Open Studio with `perafly studio` to edit what you see.");
} catch (error) {
    console.error(error.message);
    process.exit(1);
}
