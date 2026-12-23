import assert from "node:assert/strict";
import { test } from "node:test";
import { parseList } from "../../lib/listState";
import {
    DELIVERY_LIST,
    EXTENSION_LIST,
    deliveriesQuery,
    extensionNav,
    byCategory,
    confirmsAction,
    fold,
    formFields,
    inView,
    infoEntries,
    isActionName,
    isExtensionSlug,
    localizedIn,
    matchesQuery,
    actionSuccessText,
    relatedTo,
    resultErrorText,
    settingDefault,
    settingsFieldMap,
    settingsFrom,
    testLimitText,
    typedSettings,
    viewCounts,
    viewOf,
    type ExtensionShape,
    type FieldShape,
} from "./catalog";

const text = (tr: string, en = tr) => ({ tr, en });

const ext = (slug: string, category: string, connected = false, extra: Partial<ExtensionShape> = {}): ExtensionShape => ({
    slug,
    name: text(slug),
    tagline: text(`${slug} kısa`, `${slug} short`),
    description: text("", ""),
    category,
    connected,
    settingsSchema: [],
    actions: [],
    ...extra,
});

const CATALOG = [
    ext("assistant", "automation", true, { name: text("Yapay zekâ asistanı", "AI assistant") }),
    ext("webhooks", "automation", false, { name: text("Olay bildirimleri", "Event hooks"), actions: [{ name: "test" }, { name: "rotate-secret" }] }),
    ext("product-feed", "marketing", true, { name: text("Ürün akışı", "Product feed"), description: text("Ürünlerinizi alışveriş sitelerine gönderin", "Send products to shopping sites") }),
    ext("order-report", "reporting", false, { name: text("Sipariş raporu", "Order report") }),
];

const form = (pairs: [string, string][]) => new URLSearchParams(pairs);

test("iki dilli metin: dilin hâli, yoksa öteki", () => {
    assert.equal(localizedIn(text("Merhaba", "Hello"), "en"), "Hello");
    assert.equal(localizedIn({ tr: "Merhaba", en: "" }, "en"), "Merhaba");
    assert.equal(localizedIn(null, "tr"), "");
});

test("adresin durumu: geçerli sekme okunur, geçersizi düşer", () => {
    assert.equal(viewOf(parseList({ view: "connected" }, EXTENSION_LIST)), "connected");
    assert.equal(viewOf(parseList({ view: "marketing" }, EXTENSION_LIST)), "marketing");
    assert.equal(viewOf(parseList({ view: "nope" }, EXTENSION_LIST)), null);
    assert.equal(viewOf(parseList({}, EXTENSION_LIST)), null);
    assert.equal(parseList({ q: "  akış  " }, EXTENSION_LIST).q, "akış");
});

test("arama: Türkçe harfler ve büyük harf katlanır, her sözcük bir yerde geçmeli", () => {
    assert.equal(fold("ÜRÜN Akışı"), "urun akisi");
    assert.equal(fold("İstanbul"), "istanbul");
    assert.ok(matchesQuery(CATALOG[2], "urun akisi"));
    assert.ok(matchesQuery(CATALOG[2], "shopping"));
    assert.ok(matchesQuery(CATALOG[2], "ALIŞVERİŞ"));
    assert.ok(!matchesQuery(CATALOG[2], "rapor"));
    assert.ok(matchesQuery(CATALOG[0], ""));
});

test("sekmeler ve sayıları", () => {
    assert.deepEqual(inView(CATALOG, "connected").map((e) => e.slug), ["assistant", "product-feed"]);
    assert.deepEqual(inView(CATALOG, "automation").map((e) => e.slug), ["assistant", "webhooks"]);
    assert.deepEqual(inView(CATALOG, null, "rapor").map((e) => e.slug), ["order-report"]);
    assert.deepEqual(viewCounts(CATALOG), { all: 4, connected: 2, sales: 0, marketing: 1, automation: 2, reporting: 1 });
    assert.deepEqual(viewCounts(CATALOG, "asistan").connected, 1);
});

test("kategorilere bölme: sırayla, boş kategori yok, tanınmayan sonda", () => {
    const groups = byCategory([...CATALOG, ext("later", "finance")]);
    assert.deepEqual(groups.map((group) => group.category), ["marketing", "automation", "reporting", "other"]);
    assert.deepEqual(relatedTo(CATALOG, CATALOG[0]).map((e) => e.slug), ["webhooks"]);
    assert.deepEqual(relatedTo(CATALOG, CATALOG[2]), []);
});

const SCHEMA: FieldShape[] = [
    { name: "url", type: "url", required: true },
    { name: "events", type: "multiselect", options: [{ value: "order.paid" }, { value: "order.fulfilled" }, { value: "product.updated" }] },
    { name: "frequency", type: "select", options: [{ value: "daily" }, { value: "weekly" }] },
    { name: "includeOutOfStock", type: "checkbox" },
    { name: "bad name", type: "text" },
    { name: "later", type: "color" },
];

test("form alanları: türü tanınan ve adı güvenli olanlar", () => {
    assert.deepEqual(formFields(SCHEMA).map((field) => field.name), ["url", "events", "frequency", "includeOutOfStock"]);
});

test("ayarların okunuşu: kırpılır, seçenek sırasıyla, onay kutusu", () => {
    const parsed = settingsFrom(
        SCHEMA,
        form([
            ["setting.url", "  https://example.test/hook "],
            ["setting.events", "product.updated"],
            ["setting.events", "order.paid"],
            ["setting.events", "order.paid"],
            ["setting.frequency", "weekly"],
            ["setting.includeOutOfStock", "on"],
            ["setting.bad name", "x"],
        ])
    );
    assert.deepEqual(parsed, {
        ok: true,
        settings: { url: "https://example.test/hook", events: ["order.paid", "product.updated"], frequency: "weekly", includeOutOfStock: true },
    });
    assert.deepEqual(settingsFrom(SCHEMA, form([["setting.url", "https://x.test"]])), {
        ok: true,
        settings: { url: "https://x.test", events: [], frequency: null, includeOutOfStock: false },
    });
});

test("ayarların okunuşu: boş zorunlu alan ve listede olmayan seçenek", () => {
    assert.deepEqual(settingsFrom(SCHEMA, form([["setting.url", "   "]])), { ok: false, field: "setting.url", reason: "required" });
    assert.deepEqual(settingsFrom(SCHEMA, form([["setting.url", "https://x.test"], ["setting.frequency", "hourly"]])), { ok: false, field: "setting.frequency", reason: "invalid" });
    assert.deepEqual(settingsFrom(SCHEMA, form([["setting.url", "https://x.test"], ["setting.events", "user.deleted"]])), { ok: false, field: "setting.events", reason: "invalid" });
    assert.deepEqual(settingsFrom([{ name: "events", type: "multiselect", required: true, options: [{ value: "a" }] }], form([])), { ok: false, field: "setting.events", reason: "required" });
    assert.deepEqual(settingsFrom([], form([])), { ok: true, settings: {} });
});

test("hatadan sonra gösterilecek değerler ve alan haritası", () => {
    const typed = typedSettings(SCHEMA, form([["setting.url", "x"], ["setting.events", "order.paid"], ["setting.events", "product.updated"], ["setting.includeOutOfStock", "on"]]));
    assert.deepEqual(typed, { "setting.url": "x", "setting.events": "order.paid,product.updated", "setting.frequency": "", "setting.includeOutOfStock": "on" });
    assert.equal(settingsFieldMap(SCHEMA)["settings.url"], "setting.url");
    assert.equal(settingsFieldMap(SCHEMA).events, "setting.events");
});

test("kayıtlı ayarın başlangıç değeri", () => {
    const saved = { url: "https://x.test", events: ["order.paid", 3], includeOutOfStock: true, frequency: "daily" };
    assert.equal(settingDefault(SCHEMA[0], saved), "https://x.test");
    assert.deepEqual(settingDefault(SCHEMA[1], saved), ["order.paid"]);
    assert.equal(settingDefault(SCHEMA[3], saved), true);
    assert.equal(settingDefault(SCHEMA[3], null), false);
    assert.equal(settingDefault(SCHEMA[2], {}), "");
});

test("salt okunur bilgiler: bilinen sıra, türü, boşlar atlanır", () => {
    const entries = infoEntries({ zeta: "z", nextRunAt: "2026-12-23T06:00:00.000Z", secretLast4: "a1b2", feedUrl: "https://api.test/feed.xml", empty: "", nested: { a: 1 }, count: 3 });
    assert.deepEqual(
        entries.map((entry) => [entry.key, entry.kind]),
        [
            ["feedUrl", "url"],
            ["secretLast4", "secret"],
            ["nextRunAt", "date"],
            ["count", "text"],
            ["zeta", "text"],
        ]
    );
    assert.deepEqual(infoEntries(null), []);
});

test("teslimlerin sayfası: adresteki sayfadan limit ve offset", () => {
    assert.deepEqual(deliveriesQuery(parseList({}, DELIVERY_LIST)), { limit: 25, offset: 0 });
    assert.deepEqual(deliveriesQuery(parseList({ page: "3", size: "50" }, DELIVERY_LIST)), { limit: 50, offset: 100 });
    // Geçersiz sayfa boyu varsayılana, aşırı sayfa API'nin en büyük offset'ine düşer
    assert.deepEqual(deliveriesQuery(parseList({ page: "x", size: "7" }, DELIVERY_LIST)), { limit: 25, offset: 0 });
    assert.equal(deliveriesQuery(parseList({ page: "9999", size: "100" }, DELIVERY_LIST)).offset, 5000);
});

test("işlem ve kısa ad biçimi", () => {
    assert.ok(isActionName("rotate-secret"));
    assert.ok(!isActionName("../x"));
    assert.ok(isExtensionSlug("product-feed"));
    assert.ok(!isExtensionSlug("Product Feed"));
    assert.ok(confirmsAction("rotate-secret"));
    assert.ok(!confirmsAction("test"));
});

test("sol sütunun alt gezinmesi: sekmeler ve asistan, geçerli olan adresten", () => {
    const keys = extensionNav("/admin/settings/extensions", null).map((item) => item.key);
    assert.deepEqual(keys, ["all", "connected", "sales", "marketing", "automation", "reporting", "assistant"]);
    const current = (path: string, view: string | null) => extensionNav(path, view).filter((item) => item.current).map((item) => item.key);
    assert.deepEqual(current("/admin/settings/extensions", null), ["all"]);
    assert.deepEqual(current("/admin/settings/extensions", "marketing"), ["marketing"]);
    assert.deepEqual(current("/admin/settings/extensions", "nope"), ["all"]);
    assert.deepEqual(current("/admin/settings/assistant", null), ["assistant"]);
    assert.deepEqual(current("/admin/settings/extensions/webhooks", null), []);
    assert.equal(extensionNav("/x", null)[1].href, "/admin/settings/extensions?view=connected");
});

test("bağlanmamış uzantı belgelenen varsayılanla açılır", () => {
    const box = SCHEMA[3];
    assert.equal(settingDefault(box, null, "product-feed"), true);
    assert.equal(settingDefault(box, { includeOutOfStock: false }, "product-feed"), false);
    assert.equal(settingDefault(SCHEMA[2], null, "order-report"), "daily");
    assert.equal(settingDefault(box, null, "webhooks"), false);
    assert.equal(settingDefault(box, null, "constructor"), false);
});

test("teslim ve deneme kodlarının cümleleri", () => {
    assert.equal(resultErrorText("http_500", "tr"), "Alıcı HTTP 500 ile cevap verdi.");
    assert.equal(resultErrorText("http_404", "en"), "The receiver answered HTTP 404.");
    assert.match(resultErrorText("mail_unavailable", "tr"), /Rapor şu an gönderilemedi/);
    assert.match(resultErrorText("url_not_allowed", "en"), /private or internal network/);
    for (const code of ["timeout", "network_error", "project_not_found", "extension_not_connected", "plan_feature_unavailable", "delivery_expired"]) {
        assert.notEqual(resultErrorText(code, "tr"), resultErrorText("something_else", "tr"));
        assert.ok(!resultErrorText(code, "en").includes(code));
    }
    assert.equal(resultErrorText("weird", "en"), "The delivery failed (weird).");
    assert.equal(actionSuccessText("webhooks", "test", "HTTP 204", "tr"), "Deneme teslimi gönderildi. Alıcı HTTP 204 ile cevap verdi.");
    assert.equal(actionSuccessText("order-report", "test", null, "en"), "Test report sent.");
    assert.equal(actionSuccessText("webhooks", "rotate-secret", null, "tr"), null);
});

test("deneme sınırının cümlesi: günlük hak ve kısa pencere", () => {
    assert.match(testLimitText("order-report", 50_400, "tr"), /en çok 5 deneme raporu.*yaklaşık 14 saat sonra/);
    assert.match(testLimitText("order-report", 1_800, "en"), /At most 5 test reports.*in 30 minutes/);
    assert.equal(testLimitText("order-report", 120, "en"), "Tests are limited to 10 every 10 minutes. Try again in 2 minutes.");
    assert.equal(testLimitText("webhooks", 45, "tr"), "Deneme 10 dakikada en çok 10 kez yapılabilir. 45 saniye sonra yeniden deneyin.");
    assert.equal(testLimitText("webhooks", 3_000, "en"), "Tests are limited to 10 every 10 minutes. Try again in 50 minutes.");
    assert.match(testLimitText("webhooks", undefined, "en"), /in a little while/);
});
