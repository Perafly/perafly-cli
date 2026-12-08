import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const stub = (name: string) => fileURLToPath(new URL(`./test/stubs/${name}.ts`, import.meta.url));

export default defineConfig({
    // `next` is a peer dependency and is not installed here: its two modules are replaced with in-memory stubs
    resolve: { alias: { "next/headers": stub("next-headers"), "next/cache": stub("next-cache"), react: stub("react") } },
    test: { include: ["test/**/*.test.ts"], environment: "node" }
});
