import type { NextConfig } from "next";

type ConfigFunction = (phase: string, context: { defaultConfig: NextConfig }) => NextConfig | Promise<NextConfig>;

/**
 * Sitenin Next.js yapılandırmasını yönetim panelinin gerektirdikleriyle birleştirir: paketin derlenmesi
 * (`transpilePackages`), `/admin` güvenlik başlıkları ve görsel yüklemenin gövde sınırı. Ayrıntısı plugin.js'in başında.
 */
export function withPeraflyAdmin(config?: NextConfig): NextConfig;
export function withPeraflyAdmin(config: ConfigFunction): ConfigFunction;
