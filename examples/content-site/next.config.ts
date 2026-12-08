import type { NextConfig } from "next";
import { studioOrigins } from "./lib/studio";

/*
 * Two groups of pages, two framing rules:
 *
 *   - the public pages may be framed by this site itself and by Perafly Studio, which is how visual editing works;
 *   - the admin panel may be framed by nobody, sends no referrer (its set-password page carries a one-time token in
 *     the address) and stays out of search engines.
 *
 * `/_files/…` is where the site serves the project's media. Perafly routes it on the published site; in local
 * development LIVE_SITE_URL points it at the published site so images picked in Studio show up here too.
 */
const live = (process.env.LIVE_SITE_URL || "").replace(/\/+$/, "");

const config: NextConfig = {
    poweredByHeader: false,
    async headers() {
        return [
            {
                source: "/((?!admin).*)",
                headers: [{ key: "Content-Security-Policy", value: `frame-ancestors 'self' ${studioOrigins().join(" ")}` }]
            },
            {
                source: "/admin/:path*",
                headers: [
                    { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
                    { key: "X-Frame-Options", value: "DENY" },
                    { key: "Referrer-Policy", value: "no-referrer" },
                    { key: "X-Robots-Tag", value: "noindex, nofollow" }
                ]
            }
        ];
    },
    async rewrites() {
        return /^https?:\/\//.test(live) ? [{ source: "/_files/:path*", destination: `${live}/_files/:path*` }] : [];
    }
};

export default config;
