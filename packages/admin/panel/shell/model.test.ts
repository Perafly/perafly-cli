/*
 * Panelin çerçevesinin testleri: kenar çubuğunun satırları ve rozetleri, adresten etkin satır, arama penceresinin
 * hedefleri ve eşleştirmesi (Türkçe harflerle), hesap dairesinin harfleri. Sonda iki dil: varsayılan Türkçedir,
 * İngilizce panelin adları İngilizcedir (çerçevenin ve kayıt kartlarının panelden gelen adları, ../../core/admin.ts).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { formGroups, resolveNav, type PendingCount, type ResolvedItem, type ResolvedSection } from "../../core/admin";
import { NO_STORE, storeAccessOf, type StoreAccess } from "../lib/store";
import { analyticsShortcut, currentOf, fold, initialsOf, inSidebarOrder, matchTargets, navRows, searchTargets, sectionShortcut, sectionTarget, settingsShortcut, storeItemHref, storeItems, storeSettingsPage, websiteTools, type Access } from "./model";

const item = (collection: string, label: string, single = false): ResolvedItem => ({ collection, label, single, href: `/admin/content/${collection}${single ? "/single" : ""}` });
const section = (id: string, label: string, group: "site" | "audience", items: ResolvedItem[], description = ""): ResolvedSection => ({
    id,
    label,
    group,
    description,
    href: `/admin/sections/${id}`,
    items,
});
const waiting = (collection: string, count: number, word = "yeni", capped = false): PendingCount => ({ collection, label: collection, count, capped, word, href: `/admin/content/${collection}?status=Yeni` });

const STORE = section("store", "Mağaza", "site", [item("products", "Ürünler"), item("orders", "Siparişler")]);
const INBOX = section("inbox", "Talepler", "audience", [item("requests", "Talepler")]);
const ALL: Access = { builder: true, media: true, styles: true, users: true, analytics: true, store: NO_STORE };
const NONE: Access = { builder: false, media: false, styles: false, users: false, analytics: false, store: NO_STORE };
const MANAGER: StoreAccess = storeAccessOf({ products: "write", orders: "write", customers: "read", discounts: "write", settings: false, refunds: false });
const OWNER: StoreAccess = storeAccessOf({ products: "write", orders: "write", customers: "write", discounts: "write", settings: true, refunds: true });
const keys = (list: readonly { key: string }[]): string[] => list.map((entry) => entry.key);

test("web sitesinin araçları: rolün ve düzenleyicinin izin verdiği kadarı", () => {
    assert.deepEqual(keys(websiteTools(ALL)), ["pages", "styles", "files", "seo"]);
    assert.deepEqual(keys(websiteTools({ ...ALL, styles: false })), ["pages", "files", "seo"]);
    assert.deepEqual(keys(websiteTools({ ...ALL, media: false })), ["pages", "styles", "seo"]);
    // Düzenleyici kapalı: yalnız Dosyalar; rol dosyaları da göremiyorsa hiçbiri
    assert.deepEqual(keys(websiteTools({ ...ALL, builder: false })), ["files"]);
    assert.deepEqual(keys(websiteTools(NONE)), []);
});

test("kenar çubuğu: Ana sayfa, Web sitesi ve araçları, sonra sitenin bölümleri, en sonda Ölçüm", () => {
    const rows = navRows([STORE, INBOX], [], ALL);
    assert.deepEqual(keys(rows), ["home", "website", "section:store", "section:inbox", "analytics"]);
    assert.deepEqual(keys(rows[1].items), ["pages", "styles", "files", "seo"]);
    // Çok ögeli bölüm açılış sayfasına gider ve ögelerini taşır
    assert.equal(rows[2].href, "/admin/sections/store");
    assert.deepEqual(rows[2].items.map((leaf) => [leaf.key, leaf.label, leaf.href]), [
        ["collection:products", "Ürünler", "/admin/content/products"],
        ["collection:orders", "Siparişler", "/admin/content/orders"],
    ]);
    // Tek ögeli bölüm doğrudan ögesine gider; altında açılacak bir şey yoktur
    assert.equal(rows[3].href, "/admin/content/requests");
    assert.deepEqual(rows[3].items, []);
    assert.deepEqual(rows.map((row) => row.group), ["site", "site", "site", "audience", "audience"]);
    assert.deepEqual(rows[4], { key: "analytics", label: "Ölçüm", href: "/admin/analytics", badge: null, group: "audience", items: [] });
});

test("kenar çubuğu: düzenleyici kapalıyken Web sitesi yoktur, Dosyalar tek başına bir satırdır", () => {
    assert.deepEqual(keys(navRows([INBOX], [], { ...ALL, builder: false })), ["home", "files", "section:inbox", "analytics"]);
    assert.deepEqual(keys(navRows([INBOX], [], NONE)), ["home", "section:inbox"]);
});

test("Ölçüm: yalnız rol trafik özetini okuyabiliyorsa; bölüm olmasa da en sondadır", () => {
    assert.deepEqual(keys(navRows([STORE, INBOX], [], { ...ALL, analytics: false })), ["home", "website", "section:store", "section:inbox"]);
    assert.deepEqual(keys(navRows([], [], { ...NONE, analytics: true })), ["home", "analytics"]);
    assert.equal(analyticsShortcut({ ...ALL, analytics: false }), null);
    assert.deepEqual(analyticsShortcut(ALL), {
        key: "analytics",
        label: "Ölçüm",
        href: "/admin/analytics",
        description: "Sitenizin trafiği: sayfa görüntülemeleri, ziyaretçiler, en çok bakılan sayfalar.",
        icon: "stat",
    });
});

test("rozetler: ögede kendi sayısı, bölümde toplam; 99'dan fazlası 99+, sözcükler karışıksa genel ad", () => {
    const one = navRows([STORE, INBOX], [waiting("requests", 3)], ALL);
    assert.deepEqual(one[3].badge, { text: "3", label: "3 yeni" });
    assert.equal(one[2].badge, null);
    assert.equal(one[0].badge, null);

    const capped = navRows([INBOX], [waiting("requests", 99, "yeni", true)], ALL);
    assert.deepEqual(capped[2].badge, { text: "99+", label: "99+ yeni" });

    const two = navRows([STORE], [waiting("orders", 2), waiting("products", 3)], ALL);
    assert.deepEqual(two[2].badge, { text: "5", label: "5 yeni" });
    assert.deepEqual(two[2].items.map((leaf) => leaf.badge?.text ?? null), ["3", "2"]);

    const mixed = navRows([STORE], [waiting("orders", 2, "yeni"), waiting("products", 3, "taslak")], ALL);
    assert.deepEqual(mixed[2].badge, { text: "5", label: "5 bekleyen kayıt" });

    const many = navRows([STORE], [waiting("orders", 60), waiting("products", 45)], ALL);
    assert.deepEqual(many[2].badge, { text: "99+", label: "99+ yeni" });

    const atLeast = navRows([STORE], [waiting("orders", 2), waiting("products", 3, "yeni", true)], ALL);
    assert.deepEqual(atLeast[2].badge, { text: "5+", label: "5+ yeni" });
});

test("etkin satır: adresin kenar çubuğundaki karşılığı", () => {
    const sections = [STORE, INBOX];
    const at = (path: string, access: Access = ALL) => currentOf(path, sections, access);
    assert.deepEqual(at("/admin"), { row: "home", item: null });
    assert.deepEqual(at("/admin/"), { row: "home", item: null });
    assert.deepEqual(at("/admin/website"), { row: "website", item: null });
    assert.deepEqual(at("/admin/files"), { row: "website", item: "files" });
    assert.deepEqual(at("/admin/seo"), { row: "website", item: "seo" });
    // Düzenleyici kapalıyken Dosyalar kendi satırıdır
    assert.deepEqual(at("/admin/files", { ...ALL, builder: false }), { row: "files", item: null });
    assert.deepEqual(at("/admin/sections/store"), { row: "section:store", item: null });
    // Çok ögeli bölümde koleksiyonun ögesi de etkindir: listede, kayıtta ve yeni kayıtta
    assert.deepEqual(at("/admin/content/orders"), { row: "section:store", item: "collection:orders" });
    assert.deepEqual(at("/admin/content/orders/rec_1"), { row: "section:store", item: "collection:orders" });
    // Tek ögeli bölümde alt öge yoktur
    assert.deepEqual(at("/admin/content/requests"), { row: "section:inbox", item: null });
    // Hiçbir bölümde durmayan koleksiyon ve benzer başlayan adres hiçbir satırı yakmaz
    assert.deepEqual(at("/admin/content/settings/single"), { row: null, item: null });
    assert.deepEqual(at("/admin/websitex"), { row: null, item: null });
    assert.deepEqual(at("/admin/filesystem"), { row: null, item: null });
    // Ölçüm kendi satırıdır; rol okuyamıyorsa (satır yokken) hiçbir satır yanmaz
    assert.deepEqual(at("/admin/analytics"), { row: "analytics", item: null });
    assert.deepEqual(at("/admin/analytics", { ...ALL, analytics: false }), { row: null, item: null });
    assert.deepEqual(at("/admin/analyticsx"), { row: null, item: null });
});

test("arama hedefleri: sabit ekranlar, bölümler ve koleksiyonlar, ayarlar; rolün göremediği yoktur", () => {
    const settings = [item("settings", "Site ayarları", true)];
    const all = searchTargets([INBOX, STORE], settings, ALL);
    assert.deepEqual(keys(all), [
        "home",
        "website",
        "pages",
        "styles",
        "files",
        "seo",
        // Bölümler kenar çubuğundaki sırayla: üst grup önce
        "section:store",
        "collection:products",
        "collection:orders",
        "collection:requests",
        "analytics",
        "settings",
        "settings:site",
        "settings:extensions",
        "settings:assistant",
        "collection:settings",
        "settings:users",
        "settings:roles",
        "settings:account",
    ]);
    const by = new Map(all.map((target) => [target.key, target]));
    assert.equal(by.get("collection:orders")?.where, "Mağaza");
    // Tek ögeli bölümün kendisi ayrıca listelenmez; ögesi "Bölüm" olarak görünür
    assert.equal(by.get("collection:requests")?.where, "Bölüm");
    assert.equal(by.get("pages")?.where, "Web sitesi");
    assert.equal(by.get("collection:settings")?.href, "/admin/content/settings/single");
    assert.deepEqual(by.get("analytics"), { key: "analytics", label: "Ölçüm", where: "Panel", href: "/admin/analytics", icon: "stat" });
    assert.equal(by.get("settings:store"), undefined);

    const limited = searchTargets([INBOX], settings, NONE);
    assert.deepEqual(keys(limited), ["home", "collection:requests", "settings", "settings:site", "settings:extensions", "settings:assistant", "collection:settings", "settings:account"]);
});

test("arama hedefleri: aynı adrese giden ikinci hedef atılır", () => {
    const twice = searchTargets([INBOX], [item("requests", "Talepler (ayar)")], ALL);
    assert.equal(twice.filter((target) => target.href === "/admin/content/requests").length, 1);
});

test("karşılaştırma biçimi: Türkçe harfler düz karşılıklarıyla", () => {
    assert.equal(fold("İSTANBUL"), "istanbul");
    assert.equal(fold("ISPARTA"), "isparta");
    assert.equal(fold("Çağrı Öğüt Şükrü"), "cagri ogut sukru");
    assert.equal(fold("ığdır"), "igdir");
});

test("arama: bütün sözcükler geçmeli; adı sözcükle başlayan önce, adında geçen sonra, yalnız yerinde geçen en sonda", () => {
    const targets = [
        { label: "Sayfalar", where: "Web sitesi" },
        { label: "Kullanıcılar", where: "Ayarlar" },
        { label: "Site ayarları", where: "Ayarlar" },
        { label: "Ayarlar", where: "Panel" },
    ];
    const labels = (query: string): string[] => matchTargets(targets, query).map((target) => target.label);
    assert.deepEqual(labels("ayar"), ["Ayarlar", "Site ayarları", "Kullanıcılar"]);
    assert.deepEqual(labels("site ayar"), ["Site ayarları"]);
    assert.deepEqual(labels("KULLANICI"), ["Kullanıcılar"]);
    assert.deepEqual(labels("kullanici"), ["Kullanıcılar"]);
    assert.deepEqual(labels("yok"), []);
    assert.deepEqual(labels(""), []);
    assert.deepEqual(labels("   "), []);
});

test("bölümler: kenar çubuğu sırası, hedef ve kısa yol kartı", () => {
    assert.deepEqual(inSidebarOrder([INBOX, STORE]).map((entry) => entry.id), ["store", "inbox"]);
    assert.equal(sectionTarget(STORE), "/admin/sections/store");
    assert.equal(sectionTarget(INBOX), "/admin/content/requests");
    assert.equal(sectionShortcut(STORE).description, "Ürünler, Siparişler");
    assert.equal(sectionShortcut(section("blog", "Blog", "site", [item("posts", "Yazılar")], "Yazılar ve yazarlar.")).description, "Yazılar ve yazarlar.");
});

test("hesap dairesi: adın ilk iki sözcüğünün baş harfleri; ad yoksa e-postanın ilk harfi", () => {
    assert.equal(initialsOf("Ayşe Yılmaz", "ayse@example.com"), "AY");
    assert.equal(initialsOf("  Ali   Veli  Kaya ", "ali@example.com"), "AV");
    assert.equal(initialsOf("ipek", "ipek@example.com"), "İ");
    assert.equal(initialsOf("", "zeynep@example.com"), "Z");
});

/* ─── Arayüzün dili ─── */

test("dil: Türkçe varsayılandır ve açıkça istenince aynıdır", () => {
    const rows = navRows([STORE, INBOX], [waiting("orders", 2, "yeni"), waiting("products", 3, "taslak")], ALL);
    assert.deepEqual(navRows([STORE, INBOX], [waiting("orders", 2, "yeni"), waiting("products", 3, "taslak")], ALL, "tr"), rows);
    assert.deepEqual(rows.slice(0, 2).map((row) => row.label), ["Ana sayfa", "Web sitesi"]);
    assert.deepEqual(rows[1].items.map((leaf) => leaf.label), ["Sayfalar", "Stiller", "Dosyalar", "SEO"]);
    assert.deepEqual(websiteTools(ALL, "tr"), websiteTools(ALL));
    assert.deepEqual(searchTargets([INBOX, STORE], [], ALL, "tr"), searchTargets([INBOX, STORE], [], ALL));
    assert.deepEqual(settingsShortcut(), { key: "settings", label: "Ayarlar", href: "/admin/settings", description: "Site bilgileri, kullanıcılar ve hesabınız.", icon: "gear" });
    assert.equal(initialsOf("ipek", "ipek@example.com", "tr"), "İ");
});

test("dil: İngilizce panelin ekranları, rozetleri ve arama hedefleri İngilizcedir; adresler ve anahtarlar aynıdır", () => {
    const rows = navRows([STORE, INBOX], [waiting("orders", 2, "new"), waiting("products", 3, "drafts")], ALL, "en");
    assert.deepEqual(keys(rows), keys(navRows([STORE, INBOX], [], ALL)));
    assert.deepEqual(rows.slice(0, 2).map((row) => row.label), ["Home", "Website"]);
    assert.deepEqual(rows[1].items.map((leaf) => [leaf.label, leaf.href]), [
        ["Pages", "/admin/pages"],
        ["Styles", "/admin/pages/edit?path=%2F&panel=styles"],
        ["Files", "/admin/files"],
        ["SEO", "/admin/seo"],
    ]);
    // Sitenin sözcüğü sitenindir; sözcükleri ayrı kayıtlar toplanınca panelin genel adı
    assert.deepEqual(rows[2].badge, { text: "5", label: "5 pending records" });
    assert.deepEqual(rows[2].items.map((leaf) => leaf.badge?.label ?? null), ["3 drafts", "2 new"]);
    assert.deepEqual(websiteTools({ ...ALL, builder: false }, "en").map((tool) => [tool.label, tool.description]), [["Files", "Upload and organize images and documents."]]);
    assert.deepEqual(settingsShortcut("en"), { key: "settings", label: "Settings", href: "/admin/settings", description: "Site details, users and your account.", icon: "gear" });

    const all = searchTargets([INBOX, STORE], [item("settings", "Site settings", true)], ALL, "en");
    assert.deepEqual(keys(all), keys(searchTargets([INBOX, STORE], [item("settings", "Site settings", true)], ALL)));
    const by = new Map(all.map((target) => [target.key, [target.label, target.where]]));
    assert.deepEqual(by.get("home"), ["Home", "Panel"]);
    assert.deepEqual(by.get("pages"), ["Pages", "Website"]);
    assert.deepEqual(by.get("collection:requests"), ["Talepler", "Section"]);
    assert.deepEqual(by.get("settings:site"), ["Site status", "Settings"]);
    assert.deepEqual(by.get("settings:users"), ["Users", "Settings"]);
    assert.deepEqual(by.get("settings:roles"), ["Roles", "Settings"]);
    assert.deepEqual(by.get("settings:account"), ["My account", "Settings"]);
    assert.deepEqual(by.get("analytics"), ["Analytics", "Panel"]);
    assert.deepEqual(by.get("settings:extensions"), ["Extensions", "Settings"]);
    assert.deepEqual(rows[4].label, "Analytics");
    assert.equal(analyticsShortcut(ALL, "en")?.description, "Your site's traffic: page views, visitors and top pages.");
    // Düzenleyici kapalıyken Dosyalar panelin kendi yeridir
    assert.deepEqual(searchTargets([], [], { ...ALL, builder: false }, "en").find((target) => target.key === "files")?.where, "Panel");
});

test("dil: hesap dairesinin harfleri dilin kuralıyla büyür", () => {
    assert.equal(initialsOf("ipek ılgaz", "ipek@example.com", "en"), "II");
    assert.equal(initialsOf("ipek ılgaz", "ipek@example.com"), "İI");
    assert.equal(initialsOf("", "ivy@example.com", "en"), "I");
});

test("dil: panelin koyduğu bölüm ve kart adları (core/admin.ts)", () => {
    const collections = [{ name: "posts", label: "Posts", kind: "list" as const }];
    assert.equal(resolveNav([], collections).sections[0].label, "İçerik");
    assert.equal(resolveNav([], collections, [], "en").sections[0].label, "Content");
    // Sitenin kendi İçerik bölümü kendi adını korur
    assert.equal(resolveNav([{ id: "content", label: "Yazılar", items: [] }], collections, [], "en").sections[0].label, "Yazılar");
    const problems = resolveNav([{ id: "Bad", label: "x", items: [] }, { id: "a", label: "a", items: [{ collection: "posts" }] }, { id: "a", label: "b", items: [] }], collections, [], "en").problems;
    assert.deepEqual(problems, ['Invalid section ID: "Bad".', 'Section ID appears twice: "a".']);

    const fields = [
        { name: "title", type: "text" },
        { name: "cover", type: "image" },
        { name: "body", type: "richtext", label: "Body" },
    ];
    assert.deepEqual(formGroups(fields).map((group) => group.label), ["Ayrıntılar", "Görseller", "Body"]);
    assert.deepEqual(formGroups(fields, undefined, "en").map((group) => group.label), ["Details", "Images", "Body"]);
    assert.deepEqual(formGroups(fields, { groups: [{ label: "Main", fields: ["title"] }] }, "en").map((group) => group.label), ["Main", "Other"]);
    assert.deepEqual(formGroups(fields, { groups: [{ label: "Ana", fields: ["title"] }] }).map((group) => group.label), ["Ana", "Diğer"]);
});

/* ─── Mağaza ─── */

test("mağaza: rolün mağazada izni yoksa kenar çubuğunda ve aramada mağaza yoktur", () => {
    assert.equal(navRows([], [], ALL).some((row) => row.key === "store"), false);
    assert.deepEqual(storeItems(NO_STORE), []);
    assert.equal(searchTargets([], [], ALL).some((target) => target.key.startsWith("store") || target.key.startsWith("settings:store")), false);
    // Yalnız ayar ya da iade izni de mağazayı açar
    assert.equal(storeAccessOf({ products: "none", orders: "none", customers: "none", discounts: "none", settings: true, refunds: false }).any, true);
    assert.equal(storeAccessOf({ products: "none", orders: "none", customers: "none", discounts: "none", settings: false, refunds: false }).any, false);
});

test("mağaza: yerleşik bölüm Web sitesinden sonra, sitenin bölümlerinden önce; ögeler rolün okuyabildiği kadar", () => {
    const rows = navRows([STORE, INBOX], [], { ...ALL, store: MANAGER });
    assert.deepEqual(keys(rows), ["home", "website", "store", "section:store", "section:inbox", "analytics"]);
    assert.equal(rows[2].href, "/admin/store");
    assert.equal(rows[2].label, "Mağaza");
    assert.equal(rows[2].group, "site");
    assert.deepEqual(keys(rows[2].items), ["store:products", "store:orders", "store:customers", "store:discounts", "store:selling-tools"]);
    assert.deepEqual(rows[2].items.map((leaf) => leaf.href), ["/admin/store/products", "/admin/store/orders", "/admin/store/customers", "/admin/store/discounts", "/admin/store/selling-tools"]);
    const ordersOnly = storeAccessOf({ products: "none", orders: "read", customers: "none", discounts: "none", settings: false, refunds: false });
    assert.deepEqual(keys(storeItems(ordersOnly)), ["store:orders", "store:selling-tools"]);
    assert.deepEqual(storeItems(MANAGER, "en").map((leaf) => leaf.label), ["Products", "Orders", "Customers", "Discounts", "Selling tools"]);
});

test("mağaza: adresten etkin satır ve öge", () => {
    const access = { ...ALL, store: MANAGER };
    const at = (path: string) => currentOf(path, [], access);
    assert.deepEqual(at("/admin/store"), { row: "store", item: null });
    assert.deepEqual(at("/admin/store/products"), { row: "store", item: "store:products" });
    assert.deepEqual(at("/admin/store/products/prd_1"), { row: "store", item: "store:products" });
    assert.deepEqual(at("/admin/store/products/import"), { row: "store", item: "store:products" });
    assert.deepEqual(at("/admin/store/categories"), { row: "store", item: "store:products" });
    assert.deepEqual(at("/admin/store/orders/ord_1"), { row: "store", item: "store:orders" });
    assert.deepEqual(at("/admin/store/customers/cus_1"), { row: "store", item: "store:customers" });
    assert.deepEqual(at("/admin/store/discounts/new"), { row: "store", item: "store:discounts" });
    assert.deepEqual(at("/admin/store/selling-tools"), { row: "store", item: "store:selling-tools" });
    // Rolün göremediği öge seçili olmaz; mağazada izni olmayana satır yoktur
    const ordersOnly = storeAccessOf({ products: "none", orders: "read", customers: "none", discounts: "none", settings: false, refunds: false });
    assert.deepEqual(currentOf("/admin/store/products", [], { ...ALL, store: ordersOnly }), { row: "store", item: null });
    assert.deepEqual(currentOf("/admin/store/products", [], ALL), { row: null, item: null });
    // Önek tam bir yol parçası olmalı
    assert.deepEqual(at("/admin/storefront"), { row: null, item: null });
});

test("mağaza: arama hedefleri rolün izinleriyle; ayarların alt sayfaları", () => {
    const manager = searchTargets([], [], { ...ALL, store: MANAGER });
    const keysOf = keys(manager);
    for (const key of ["store", "store:products", "store:new-product", "store:import-products", "store:categories", "store:orders", "store:customers", "store:discounts", "store:new-discount", "store:selling-tools", "settings:store", "settings:store:general", "settings:store:product-fields"]) {
        assert.ok(keysOf.includes(key), key);
    }
    const reader = searchTargets([], [], { ...ALL, store: storeAccessOf({ products: "read", orders: "none", customers: "none", discounts: "read", settings: false, refunds: false }) });
    assert.equal(keys(reader).includes("store:new-product"), false);
    assert.equal(keys(reader).includes("store:new-discount"), false);
    assert.equal(keys(reader).includes("store:orders"), false);
    const by = new Map(searchTargets([], [], { ...ALL, store: OWNER }, "en").map((target) => [target.key, target]));
    assert.deepEqual(by.get("settings:store"), { key: "settings:store", label: "Store settings", where: "Settings", href: "/admin/settings/store", icon: "card" });
    assert.deepEqual(by.get("settings:store:low-stock"), { key: "settings:store:low-stock", label: "Low stock alerts", where: "Store settings", href: "/admin/settings/store/low-stock", icon: "card" });
    assert.equal(by.get("store:categories")?.where, "Products");
    assert.deepEqual(storeSettingsPage("checkout"), { key: "settings:store:checkout", label: "Ödeme adımı", href: "/admin/settings/store/checkout" });
    assert.equal(storeItemHref("order", "rec_1/x"), "/admin/store/orders/rec_1%2Fx");
    assert.equal(storeItemHref("extension", "product-feed"), "/admin/settings/extensions/product-feed");
});
