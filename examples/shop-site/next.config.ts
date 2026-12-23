import type { NextConfig } from "next";
import { withPeraflyAdmin } from "@perafly/admin/plugin.js";
import { studioOrigins } from "./lib/studio";

/*
 * Three groups of pages, three framing rules:
 *
 *   - the shop's pages may be framed by this site itself and by Perafly Studio, which is how visual editing works;
 *   - the cart, checkout and thank-you pages may be framed by nobody. They take a customer's details and send them on
 *     to the payment page, which refuses to open in a frame anyway;
 *   - the admin panel (`/admin`) may be framed by nobody, sends only the site's origin as the referrer and stays out of
 *     search engines. Those headers, and the rest the panel needs, come from `withPeraflyAdmin` below.
 *
 * `/_files/…` is where the site serves the project's media. Perafly routes it on the published site; in local
 * development LIVE_SITE_URL points it at the published site so images uploaded in the panel show up here too.
 */
const live = (process.env.LIVE_SITE_URL || "").replace(/\/+$/, "");

const CHECKOUT = ["/sepet", "/odeme", "/siparis"];

const config: NextConfig = {
    poweredByHeader: false,
    async headers() {
        return [
            {
                source: "/((?!admin|sepet|odeme|siparis).*)",
                headers: [{ key: "Content-Security-Policy", value: `frame-ancestors 'self' ${studioOrigins().join(" ")}` }]
            },
            ...CHECKOUT.map((source) => ({
                source,
                headers: [
                    { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
                    { key: "Referrer-Policy", value: "strict-origin" },
                    { key: "X-Robots-Tag", value: "noindex" }
                ]
            }))
        ];
    },
    async rewrites() {
        return /^https?:\/\//.test(live) ? [{ source: "/_files/:path*", destination: `${live}/_files/:path*` }] : [];
    }
};

export default withPeraflyAdmin(config);
