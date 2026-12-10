/*
 * Sayfa düzenleyicisi sitenin isteğe bağlı bir parçasıdır. İki şey onu kapatır: ortamdaki `SITE_BUILDER=off` (aynı kod,
 * ortama göre) ve sitenin `@site/config`'teki `BUILDER = false` bayrağı (düzenleyicinin rotaları hiç kurulmamış site).
 * Kapalıyken paneldeki "Web sitesi" bölümü, "Sayfalar" ekranı, düzenleyici ve tuval bulunamaz olur, sayfa eylemleri
 * reddeder. Site aynı çalışır: sayfalar koddaki hâlleriyle (ve daha önce kaydedilmiş kayıtları varsa onlarla) çizilmeye
 * devam eder.
 *
 * Düzenleyiciyi koddan tamamen çıkarmak için: README, "Sayfa düzenleyicisi".
 */
import * as config from "@site/config";
import type { SiteConfig } from "../contract";

const site: SiteConfig = config;

export const builderEnabled = (): boolean => process.env.SITE_BUILDER !== "off" && site.BUILDER !== false;
