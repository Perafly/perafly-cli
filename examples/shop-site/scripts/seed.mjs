#!/usr/bin/env node
/*
 * Fills the project's own collections with the sample content in content/seed.json: the site settings, the home page
 * and the shop's pages (about, contact, the policies). Products are not here: they go through the store
 * (`perafly store products import content/products.csv`).
 *
 *   npm run seed            after `perafly data apply content/schema.json`
 *
 * It runs the `perafly` command you are already signed in with, so it needs no key of its own. It only adds: if the
 * project already has pages it stops without changing anything.
 *
 * The commands it runs are the ones you would type:
 *
 *   perafly data update settings single --file -
 *   perafly data update home single --file - --publish
 *   perafly data add info_pages --file - --publish      (one per page)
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

    if (count("info_pages") > 0) {
        console.log("The project already has pages. Nothing was changed.");
        process.exit(0);
    }

    perafly(["data", "update", "settings", "single", "--file", "-"], seed.settings);
    console.log("Saved      Site settings");

    perafly(["data", "update", "home", "single", "--file", "-", "--publish"], seed.home);
    console.log("Published  Home page");

    for (const page of seed.info_pages) {
        perafly(["data", "add", "info_pages", "--file", "-", "--publish"], page);
        console.log(`Published  /${page.slug}`);
    }

    console.log("\nDone. Next: perafly store products import content/products.csv");
} catch (error) {
    console.error(error.message);
    process.exit(1);
}
