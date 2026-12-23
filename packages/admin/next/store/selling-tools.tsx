/*
 * Satış araçları (`/admin/store/selling-tools`): mağazanın satışına yardım eden araçlar tek sayfada, iki sütunlu
 * kartlarla (çizim, kalın başlık, açıklama) ve bölümlerle: başka yollarla satış (satış ve pazarlama uzantıları: ürün
 * akışı…), vitrin (indirimler, öne çıkan ürünler, düşük stok uyarıları) ve satışları izleme (raporlama uzantıları ve mağazayla çalışan otomasyonlar). Her kart
 * aracın kendi sayfasını açar; uzantılar Ayarlar → Uzantılar'da bağlanır. Altta mağaza ayarlarına götüren şerit.
 *
 * Bu sürümde karşılığı olmayan başvuru araçları (ürün değerlendirmeleri, rozetler, bekleme listeleri, satış noktası…)
 * çizilmez. Mağazada herhangi bir izni olan rol görür; bağlamaya API karar verir.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { isPeraflyError, type Extension } from "@perafly/site";
import { LinkButton } from "../../editor/shell/ui";
import { UI_LANG, texts } from "../../i18n";
import { storeAllows } from "../../panel/lib/store";
import { requireSession } from "../../panel/lib/session";
import { storeAccess } from "../../panel/lib/storeAccess";
import { STORE_HREF, storeItemHref, storeSettingsPage } from "../../panel/shell/model";
import { PageHeader } from "../../panel/shell/PageHeader";
import { DismissStrip } from "../../panel/store/extensions/DismissStrip";
import { ToolBadge, ToolCard } from "../../panel/store/extensions/parts";
import { localized } from "../../panel/store/extensions/text";
import { StoreNoAccess } from "../../panel/store/StoreStates";
import "../../panel/store/extensions/extensions.css";

const T = texts({
    tr: {
        title: "Satış araçları",
        subtitle: "Mağazanızın daha çok yerde görünmesine ve satışlarını izlemenize yardım eden araçlar.",
        sell: "Başka yollarla satın",
        storefront: "Vitrini yönetin",
        track: "Satışları izleyin",
        discounts: "İndirimler",
        discountsText: "Kodla ya da sepette kendiliğinden uygulanan indirimlerle müşterilerinizi alışverişe teşvik edin.",
        featured: "Öne çıkan ürünler",
        featuredText: "Vitrinde öne çıkardığınız ürünleri görün; ürünün düzenleyicisinden açıp kapatın.",
        lowStock: "Düşük stok uyarıları",
        lowStockText: "Bir ürünün stoku eşiğe inince ya da altına düşünce e-postayla haber alın.",
        all: "Bütün uzantılar",
        allText: "Satış, pazarlama, otomasyon ve raporlama uzantılarının hepsine göz atın.",
        strip: "Ödemeler, gönderim, vergiler ve sepet mağaza ayarlarındadır.",
        stripLabel: "Mağaza ayarları",
        settings: "Ayarlara git",
        failed: "Uzantılar şu an okunamadı. Sayfayı biraz sonra yenileyin.",
    },
    en: {
        title: "Selling tools",
        subtitle: "Tools that help your store show up in more places and keep track of its sales.",
        sell: "More ways to sell",
        storefront: "Manage your storefront",
        track: "Track your sales",
        discounts: "Discounts",
        discountsText: "Encourage customers to buy with discounts that apply with a code or automatically in the cart.",
        featured: "Featured products",
        featuredText: "See the products you feature on the storefront; turn it on or off in the product editor.",
        lowStock: "Low-stock alerts",
        lowStockText: "Get an email when a product's stock reaches or drops below the threshold.",
        all: "All extensions",
        allText: "Browse every sales, marketing, automation and reporting extension.",
        strip: "Payments, shipping, taxes and the cart are in the store settings.",
        stripLabel: "Store settings",
        settings: "Go to settings",
        failed: "Extensions couldn't be loaded right now. Reload the page in a moment.",
    },
});

export const metadata: Metadata = { title: T.title };

function ToolSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
    return (
        <section className="pfd-tools-section" aria-labelledby={id}>
            <h2 className="pfd-group-title" id={id}>
                {title}
            </h2>
            <ul className="pfd-tools">{children}</ul>
        </section>
    );
}

const extensionTool = (extension: Extension) => (
    <li key={extension.slug}>
        <ToolCard
            href={storeItemHref("extension", extension.slug)}
            icon={extension.icon}
            slug={extension.slug}
            name={localized(extension.name)}
            text={localized(extension.tagline)}
            badge={<ToolBadge extension={extension} />}
        />
    </li>
);

export default async function SellingTools() {
    const access = await storeAccess();
    if (!access.any) return <StoreNoAccess />;
    const { perafly } = await requireSession();
    let extensions: Extension[] | null;
    try {
        extensions = await perafly.extensions.list();
    } catch (error) {
        if (!isPeraflyError(error)) throw error;
        extensions = null;
    }
    const list = extensions ?? [];
    const sell = list.filter((extension) => extension.category === "sales" || extension.category === "marketing");
    const track = list.filter((extension) => extension.category === "reporting" || (extension.category === "automation" && extension.needsStore));
    const discounts = storeAllows(access, "discounts");
    const products = storeAllows(access, "products");

    return (
        <>
            <PageHeader title={T.title} subtitle={T.subtitle} />
            {extensions === null ? <p className="pfd-section-hint">{T.failed}</p> : null}
            <div className="pfd-tools-page">
                {sell.length ? (
                    <ToolSection id="pfd-tools-sell" title={T.sell}>
                        {sell.map(extensionTool)}
                    </ToolSection>
                ) : null}
                {discounts || products || access.settings ? (
                    <ToolSection id="pfd-tools-storefront" title={T.storefront}>
                        {discounts ? (
                            <li>
                                <ToolCard href={STORE_HREF.discounts} icon="star" name={T.discounts} text={T.discountsText} />
                            </li>
                        ) : null}
                        {products ? (
                            <li>
                                <ToolCard href={`${STORE_HREF.products}?featured=true`} icon="heart" name={T.featured} text={T.featuredText} />
                            </li>
                        ) : null}
                        {access.settings ? (
                            <li>
                                <ToolCard href={storeSettingsPage("low-stock", UI_LANG).href} icon="bell" name={T.lowStock} text={T.lowStockText} />
                            </li>
                        ) : null}
                    </ToolSection>
                ) : null}
                <ToolSection id="pfd-tools-track" title={T.track}>
                    {track.map(extensionTool)}
                    <li>
                        <ToolCard href={STORE_HREF.extensions} icon="extension" name={T.all} text={T.allText} />
                    </li>
                </ToolSection>
                <DismissStrip label={T.stripLabel}>
                    <p className="pfd-strip-text">{T.strip}</p>
                    <LinkButton href={STORE_HREF.settings} variant="outline" upper>
                        {T.settings}
                    </LinkButton>
                </DismissStrip>
            </div>
        </>
    );
}
