/*
 * Next.js eklentisi: `withPeraflyAdmin(nextConfig)`.
 *
 * Paket TypeScript kaynağı olarak dağıtılır ve sitenin modüllerini (`@site/*`) içe aktarır: onu sitenin derleyicisi
 * derler. Eklenti bunun için gerekeni ve panelin her sitede aynı olması gereken ayarlarını sitenin yapılandırmasına
 * ekler:
 *
 *   - `transpilePackages`: Next.js paketi kendi koduymuş gibi derler;
 *   - `/admin` başlıkları: paneli kimse çerçeveye alamaz, panel başvuran olarak yalnız sitenin kökünü gönderir
 *     (sayfanın adresini hiç: parola belirleme sayfasının adresinde tek kullanımlık belirteç vardır) ve arama
 *     motorlarına kapalıdır. Tek istisna sayfa düzenleyicisinin
 *     tuvalidir (`/admin/canvas`): düzenleyici onu kendi içinde bir çerçevede açar, bu yüzden yalnız sitenin kendisi
 *     çerçeveye alabilir. Aynı başlığı iki kural da veriyorsa sonraki geçerlidir: kurallar sitenin kendi
 *     kurallarının ardına, bu sırayla eklenir;
 *   - Server Action gövde sınırı: panelden görsel yükleme bir Server Action'dan geçer; varsayılan sınır 1 MB'tır.
 *     Site kendi sınırını yazdıysa o geçerlidir;
 *   - geliştirme göstergesinin yeri: Next.js'in geliştirme sunucusundaki göstergesi sol altta durur ve panelin oradaki
 *     hesap düğmesini kapatır; sağ alta alınır. Site `devIndicators`'ı kendisi yazdıysa o geçerlidir.
 *
 * Kullanımı (next.config.ts ya da next.config.mjs):
 *
 *   import { withPeraflyAdmin } from "@perafly/admin/plugin.js";
 *   export default withPeraflyAdmin(nextConfig);
 *
 * Dosya düz CommonJS'tir: next.config hangi modül biçiminde yazılırsa yazılsın yüklenir. Sitenin `tsconfig.json`'ında
 * `@site/*` yolu ayrıca tanımlı olmalıdır (tipler ve derleyici onu oradan çözer): `npx @perafly/admin doctor` denetler.
 */
"use strict";

const PACKAGE = "@perafly/admin";

/** Panelden yüklenen görselin sınırı 4 MB'tır (panel/lib/upload.ts); çok parçalı gövdenin payıyla 5 MB */
const BODY_LIMIT = "5mb";

const ADMIN_HEADERS = [
  {
    source: "/admin/:path*",
    headers: [
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
      { key: "X-Frame-Options", value: "DENY" },
      // `no-referrer` değil: tarayıcı o zaman JavaScript'siz gönderilen formda `Origin: null` yollar ve Next.js Server
      // Action'ı reddeder (sayfa yüklenmesini bitirmeden gönderilen giriş formu böyle düşer). `strict-origin` yalnız
      // kökü gönderir: adres ve sorgusu (belirteç) hiçbir isteğe, sitenin kendisine bile gitmez
      { key: "Referrer-Policy", value: "strict-origin" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
    ],
  },
  {
    source: "/admin/canvas",
    headers: [
      { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
    ],
  },
];

const merge = (config) => {
  const ownHeaders = config.headers;
  const experimental = config.experimental || {};
  return {
    ...config,
    transpilePackages: [...new Set([...(config.transpilePackages || []), PACKAGE])],
    devIndicators: config.devIndicators === undefined ? { position: "bottom-right" } : config.devIndicators,
    experimental: { ...experimental, serverActions: { bodySizeLimit: BODY_LIMIT, ...(experimental.serverActions || {}) } },
    async headers() {
      const own = typeof ownHeaders === "function" ? await ownHeaders() : [];
      return [...own, ...ADMIN_HEADERS];
    },
  };
};

/**
 * Sitenin Next.js yapılandırmasını panelin gerektirdikleriyle birleştirir. Yapılandırma nesne ya da (Next.js'in
 * desteklediği gibi) nesne dönen bir fonksiyon olabilir.
 */
exports.withPeraflyAdmin = (config = {}) => (typeof config === "function" ? async (...args) => merge(await config(...args)) : merge(config));
