import type { NextConfig } from "next";
import { withPeraflyAdmin } from "@perafly/admin/plugin.js";
import { studioOrigins } from "./lib/studio";

/*
 * Two groups of pages, two framing rules:
 *
 *   - the public pages may be framed by this site itself and by Perafly Studio, which is how visual editing works;
 *   - the admin panel (`/admin`) may be framed by nobody, sends only the site's origin as the referrer (its
 *     set-password page carries a one-time token in the address) and stays out of search engines. Those headers, and
 *     the rest the panel needs (compiling the package with the site, the upload size limit), come from
 *     `withPeraflyAdmin` below.
 *
 * `/_files/…` is where the site serves the project's media. Perafly routes it on the published site; in local
 * development LIVE_SITE_URL points it at the published site so images picked in Studio or uploaded in the panel show
 * up here too.
 */
const live = (process.env.LIVE_SITE_URL || "").replace(/\/+$/, "");

const config: NextConfig = {
    poweredByHeader: false,
    async headers() {
        return [
            {
                source: "/((?!admin).*)",
                headers: [{ key: "Content-Security-Policy", value: `frame-ancestors 'self' ${studioOrigins().join(" ")}` }]
            }
        ];
    },
    async rewrites() {
        return /^https?:\/\//.test(live) ? [{ source: "/_files/:path*", destination: `${live}/_files/:path*` }] : [];
    }
};

export default withPeraflyAdmin(config);
