/*
 * Panelin çerçevesinin testleri: kenar çubuğunun satırları ve rozetleri, adresten etkin satır, arama penceresinin
 * hedefleri ve eşleştirmesi (Türkçe harflerle), hesap dairesinin harfleri.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { PendingCount, ResolvedItem, ResolvedSection } from "../../core/admin";
import { currentOf, fold, initialsOf, inSidebarOrder, matchTargets, navRows, searchTargets, sectionShortcut, sectionTarget, websiteTools, type Access } from "./model";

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
const ALL: Access = { builder: true, media: true, styles: true, users: true };
const keys = (list: readonly { key: string }[]): string[] => list.map((entry) => entry.key);

test("web sitesinin araçları: rolün ve düzenleyicinin izin verdiği kadarı", () => {
    assert.deepEqual(keys(websiteTools(ALL)), ["pages", "styles", "files", "seo"]);
    assert.deepEqual(keys(websiteTools({ ...ALL, styles: false })), ["pages", "files", "seo"]);
    assert.deepEqual(keys(websiteTools({ ...ALL, media: false })), ["pages", "styles", "seo"]);
    // Düzenleyici kapalı: yalnız Dosyalar; rol dosyaları da göremiyorsa hiçbiri
    assert.deepEqual(keys(websiteTools({ ...ALL, builder: false })), ["files"]);
    assert.deepEqual(keys(websiteTools({ builder: false, media: false, styles: false, users: false })), []);
});

test("kenar çubuğu: Ana sayfa, Web sitesi ve araçları, sonra sitenin bölümleri", () => {
    const rows = navRows([STORE, INBOX], [], ALL);
    assert.deepEqual(keys(rows), ["home", "website", "section:store", "section:inbox"]);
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
    assert.deepEqual(rows.map((row) => row.group), ["site", "site", "site", "audience"]);
});

test("kenar çubuğu: düzenleyici kapalıyken Web sitesi yoktur, Dosyalar tek başına bir satırdır", () => {
    assert.deepEqual(keys(navRows([INBOX], [], { ...ALL, builder: false })), ["home", "files", "section:inbox"]);
    assert.deepEqual(keys(navRows([INBOX], [], { builder: false, media: false, styles: false, users: false })), ["home", "section:inbox"]);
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
        "settings",
        "settings:site",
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

    const limited = searchTargets([INBOX], settings, { builder: false, media: false, styles: false, users: false });
    assert.deepEqual(keys(limited), ["home", "collection:requests", "settings", "settings:site", "collection:settings", "settings:account"]);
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
