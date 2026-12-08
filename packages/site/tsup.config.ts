import { readFile, writeFile } from "node:fs/promises";
import { defineConfig } from "tsup";

export default defineConfig({
    entry: { index: "src/index.ts", next: "src/next.ts", react: "src/react.ts" },
    format: ["esm"],
    target: "es2022",
    platform: "neutral",
    outDir: "dist",
    clean: true,
    dts: true,
    // One copy of the shared code (the error class keeps a single identity across entry points)
    splitting: true,
    sourcemap: false,
    external: ["react", "next", /^next\//],
    async onSuccess() {
        // Bundlers drop module directives: the React entry must stay a client module
        const file = new URL("./dist/react.js", import.meta.url);
        const code = await readFile(file, "utf8");
        if (!code.startsWith('"use client"')) await writeFile(file, `"use client";\n${code}`);
    }
});
