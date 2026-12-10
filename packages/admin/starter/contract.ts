/*
 * Bu sitenin `@site/*` modülleri yönetim paketinin sözleşmesine uyuyor mu (`@perafly/admin/contract`): derleme anında
 * denetlenir. Bir modülün dışa aktarımı eksikse ya da imzası tutmuyorsa `tsc` bu dosyada, o modülün satırında hata
 * verir. Çalışan kod yoktur; dosya yalnız tip denetimi içindir. Sözleşme: node_modules/@perafly/admin/docs/adapters.md.
 */
import type { ClientShape, Fits, SiteBlocks, SiteChrome, SiteClient, SiteConfig, SiteDataModule, SiteServer, SiteTemplates, SiteText, SourceShape } from "@perafly/admin/contract";
import type * as blocks from "./blocks";
import type * as chrome from "./chrome";
import type * as client from "./client";
import type * as config from "./config";
import type * as data from "./data";
import type * as server from "./server";
import type * as templates from "./templates";
import type * as text from "./text";

export type Contract = [
    Fits<typeof config, SiteConfig>,
    Fits<typeof data, SiteDataModule>,
    Fits<data.SiteSource, SourceShape>,
    Fits<data.ClientSiteData, ClientShape>,
    Fits<typeof server, SiteServer>,
    Fits<typeof client, SiteClient>,
    Fits<typeof chrome, SiteChrome>,
    Fits<typeof text, SiteText>,
    Fits<typeof blocks, SiteBlocks>,
    Fits<typeof templates, SiteTemplates>,
];
