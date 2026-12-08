/** scripts/lib/example-sdk.mjs için tipler (testler TypeScript'ten çağırır) */
export declare const SDK_DIR: string;
export declare const VENDOR_DIR: string;
export declare const SOURCE_FILE: string;
export declare const ENTRIES: readonly string[];

/** `packages/site/src/**` ve derleme ayarının SHA-256 özeti */
export declare const sdkSourceHash: (root: string) => Promise<string>;
