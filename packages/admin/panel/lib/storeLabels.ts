/*
 * Mağazanın API değerlerinin ekrandaki adları (backend docs/API.md §24–§26, app/v1/openapiStore.ts): sipariş, ödeme ve
 * kargo durumları, görünürlük, ürün türü, indirim türü ve durumu, kargo seçeneği türü, sepet satırı sorunları, uzantı
 * kategorileri… ve her durumun çipteki tonu. Değerler API'nindir ve değişmez; adlar bu panelindir ve arayüzün dilindedir.
 *
 * Saf modüldür (React ve sitenin yapılandırması yok): dil parametredir. Arayüz `storeLabels(UI_LANG)` çağırır
 * (../components/StoreChip.tsx bunu kendisi yapar). Tanınmayan değer (API'nin sonradan eklediği) `labelOf` ile olduğu gibi
 * yazılır: ekran bir değer yüzünden boş kalmaz. Testleri ./storeLabels.test.ts'tedir.
 */
import { pick, type Texts, type UiLang } from "../../core/lang";

/** Çipin tonu: gri (nötr), mavi (bilgi), yeşil (tamam), sarı (dikkat), kırmızı (sorun), soluk (bitmiş) */
export type ChipTone = "neutral" | "info" | "success" | "warning" | "danger" | "muted";

/** Bir alanın değer → ad haritası; `as const` dizilerinin değerleriyle anahtarlanır */
type Names<K extends string> = Record<K, string>;

export const ORDER_STATUS_VALUES = ["pending_payment", "paid", "fulfilled", "cancelled", "expired", "refunded"] as const;
export const PAYMENT_STATUS_VALUES = ["pending", "paid", "partially_refunded", "refunded"] as const;
export const FULFILLMENT_STATUS_VALUES = ["unfulfilled", "partial", "fulfilled"] as const;
export const VISIBILITY_VALUES = ["public", "hidden", "scheduled"] as const;
export const PRODUCT_TYPE_VALUES = ["physical", "service"] as const;
export const DISCOUNT_KIND_VALUES = ["percent", "amount", "free_shipping"] as const;
export const DISCOUNT_STATUS_VALUES = ["active", "scheduled", "inactive"] as const;
export const DISCOUNT_SCOPE_VALUES = ["order", "products", "categories"] as const;
export const SHIPPING_KIND_VALUES = ["flat", "weight", "free"] as const;
export const DELIVERY_METHOD_VALUES = ["shipping", "pickup"] as const;
export const LINE_PROBLEM_VALUES = ["unavailable", "variant_required", "out_of_stock", "quantity_limit"] as const;
export const DISCOUNT_PROBLEM_VALUES = ["unknown", "inactive", "not_started", "ended", "used_up", "min_subtotal", "not_applicable", "already_used"] as const;
export const ATTENTION_VALUES = ["oversold", "payment_mismatch", "refund_failed"] as const;
export const REFUND_STATUS_VALUES = ["pending", "succeeded", "failed"] as const;
export const DELIVERY_STATUS_VALUES = ["pending", "succeeded", "failed"] as const;
export const EXTENSION_CATEGORY_VALUES = ["sales", "marketing", "automation", "reporting"] as const;
export const EXTENSION_STATUS_VALUES = ["disconnected", "connected", "error"] as const;
export const ORDER_VIEW_VALUES = ["all", "unfulfilled", "fulfilled", "cancelled", "pending", "abandoned"] as const;
export const PRODUCT_SORT_VALUES = ["-updated", "updated", "-created", "created", "stock", "-stock", "price", "-price", "name", "-name"] as const;
export const ORDER_SORT_VALUES = ["-created", "created", "-total", "total", "-number", "number"] as const;
export const CUSTOMER_SORT_VALUES = ["-lastOrder", "lastOrder", "-spent", "spent", "name", "-name"] as const;
export const STOCK_FILTER_VALUES = ["in", "low", "out"] as const;
export const CHECKLIST_VALUES = ["product", "payments", "shipping", "policies"] as const;
export const CART_CONFIRMATION_VALUES = ["mini", "button"] as const;
export const EXTRA_FIELD_TYPE_VALUES = ["text", "textarea", "checkbox", "select"] as const;
export const POLICY_VALUES = ["returns", "terms", "privacy"] as const;
export const PAYMENT_MODE_VALUES = ["test", "live"] as const;
export const BULK_ACTION_VALUES = ["delete", "set_visibility", "set_featured", "add_tags", "remove_tags", "add_categories", "remove_categories"] as const;

type V<T extends readonly string[]> = T[number];

export type StoreLabels = {
    orderStatus: Names<V<typeof ORDER_STATUS_VALUES>>;
    paymentStatus: Names<V<typeof PAYMENT_STATUS_VALUES>>;
    fulfillmentStatus: Names<V<typeof FULFILLMENT_STATUS_VALUES>>;
    visibility: Names<V<typeof VISIBILITY_VALUES>>;
    productType: Names<V<typeof PRODUCT_TYPE_VALUES>>;
    discountKind: Names<V<typeof DISCOUNT_KIND_VALUES>>;
    discountStatus: Names<V<typeof DISCOUNT_STATUS_VALUES>>;
    discountScope: Names<V<typeof DISCOUNT_SCOPE_VALUES>>;
    shippingKind: Names<V<typeof SHIPPING_KIND_VALUES>>;
    deliveryMethod: Names<V<typeof DELIVERY_METHOD_VALUES>>;
    lineProblem: Names<V<typeof LINE_PROBLEM_VALUES>>;
    discountProblem: Names<V<typeof DISCOUNT_PROBLEM_VALUES>>;
    attention: Names<V<typeof ATTENTION_VALUES>>;
    refundStatus: Names<V<typeof REFUND_STATUS_VALUES>>;
    deliveryStatus: Names<V<typeof DELIVERY_STATUS_VALUES>>;
    extensionCategory: Names<V<typeof EXTENSION_CATEGORY_VALUES>>;
    extensionStatus: Names<V<typeof EXTENSION_STATUS_VALUES>>;
    orderView: Names<V<typeof ORDER_VIEW_VALUES>>;
    productSort: Names<V<typeof PRODUCT_SORT_VALUES>>;
    orderSort: Names<V<typeof ORDER_SORT_VALUES>>;
    customerSort: Names<V<typeof CUSTOMER_SORT_VALUES>>;
    stockFilter: Names<V<typeof STOCK_FILTER_VALUES>>;
    checklist: Names<V<typeof CHECKLIST_VALUES>>;
    checklistText: Names<V<typeof CHECKLIST_VALUES>>;
    cartConfirmation: Names<V<typeof CART_CONFIRMATION_VALUES>>;
    extraFieldType: Names<V<typeof EXTRA_FIELD_TYPE_VALUES>>;
    policy: Names<V<typeof POLICY_VALUES>>;
    paymentMode: Names<V<typeof PAYMENT_MODE_VALUES>>;
    bulkAction: Names<V<typeof BULK_ACTION_VALUES>>;
    /** Stok hücresi: takip edilmeyen stok (∞) ve tükenmiş */
    stockUnlimited: string;
    outOfStock: string;
    onSale: string;
    featured: string;
    automatic: string;
};

const TEXT: Texts<StoreLabels> = {
    tr: {
        orderStatus: { pending_payment: "Ödeme bekleniyor", paid: "Ödendi", fulfilled: "Gönderildi", cancelled: "İptal edildi", expired: "Süresi doldu", refunded: "İade edildi" },
        paymentStatus: { pending: "Ödeme bekleniyor", paid: "Ödendi", partially_refunded: "Kısmen iade edildi", refunded: "İade edildi" },
        fulfillmentStatus: { unfulfilled: "Gönderilmedi", partial: "Kısmen gönderildi", fulfilled: "Gönderildi" },
        visibility: { public: "Herkese açık", hidden: "Gizli", scheduled: "Zamanlandı" },
        productType: { physical: "Fiziksel ürün", service: "Hizmet" },
        discountKind: { percent: "Yüzde indirim", amount: "Tutar indirimi", free_shipping: "Ücretsiz gönderim" },
        discountStatus: { active: "Etkin", scheduled: "Zamanlandı", inactive: "Etkin değil" },
        discountScope: { order: "Bütün sipariş", products: "Seçilen ürünler", categories: "Seçilen kategoriler" },
        shippingKind: { flat: "Sabit ücret", weight: "Ağırlığa göre", free: "Ücretsiz" },
        deliveryMethod: { shipping: "Gönderim", pickup: "Gelip alma" },
        lineProblem: { unavailable: "Satışta değil", variant_required: "Seçenek seçilmeli", out_of_stock: "Stokta yok", quantity_limit: "Adet sınırının dışında" },
        discountProblem: {
            unknown: "Bu kod yok",
            inactive: "İndirim etkin değil",
            not_started: "İndirim henüz başlamadı",
            ended: "İndirimin süresi bitti",
            used_up: "İndirimin kullanım hakkı doldu",
            min_subtotal: "Sepet en düşük tutara ulaşmadı",
            not_applicable: "Sepetteki ürünlere uygulanmıyor",
            already_used: "Müşteri bu indirimi zaten kullandı",
        },
        attention: { oversold: "Stoktan fazla satıldı", payment_mismatch: "Ödenen tutar farklı", refund_failed: "İade gerçekleşmedi" },
        refundStatus: { pending: "Onay bekleniyor", succeeded: "İade edildi", failed: "Başarısız" },
        deliveryStatus: { pending: "Sırada", succeeded: "Teslim edildi", failed: "Başarısız" },
        extensionCategory: { sales: "Satış", marketing: "Pazarlama", automation: "Otomasyon", reporting: "Raporlama" },
        extensionStatus: { disconnected: "Bağlı değil", connected: "Bağlı", error: "Sorun var" },
        orderView: { all: "Tümü", unfulfilled: "Gönderilecek", fulfilled: "Gönderildi", cancelled: "İptal edildi", pending: "Ödeme bekleniyor", abandoned: "Yarım kalan" },
        productSort: {
            "-updated": "Son düzenlenen",
            updated: "En eski düzenlenen",
            "-created": "En yeni eklenen",
            created: "En eski eklenen",
            stock: "Stok: azdan çoğa",
            "-stock": "Stok: çoktan aza",
            price: "Fiyat: düşükten yükseğe",
            "-price": "Fiyat: yüksekten düşüğe",
            name: "Ad: A-Z",
            "-name": "Ad: Z-A",
        },
        orderSort: { "-created": "En yeni", created: "En eski", "-total": "En yüksek tutar", total: "En düşük tutar", "-number": "Numara: büyükten küçüğe", number: "Numara: küçükten büyüğe" },
        customerSort: { "-lastOrder": "Son sipariş: en yeni", lastOrder: "Son sipariş: en eski", "-spent": "Harcama: en çok", spent: "Harcama: en az", name: "Ad: A-Z", "-name": "Ad: Z-A" },
        stockFilter: { in: "Stokta", low: "Stoku azalan", out: "Stokta yok" },
        checklist: { product: "İlk ürününüzü ekleyin", payments: "Ödeme almayı bağlayın", shipping: "Gönderim seçeneklerini kurun", policies: "Mağaza politikalarını ekleyin" },
        checklistText: {
            product: "Ad, fiyat, görsel ve stok: mağazanız ilk ürünle açılır.",
            payments: "Müşteriler ödemeyi sitenizin kendi ödeme hesabına yapar.",
            shipping: "Ücreti, ücretsiz gönderim sınırını ve gönderdiğiniz ülkeleri belirleyin.",
            policies: "İade, kullanım şartları ve gizlilik sayfalarınızı ödeme adımına bağlayın.",
        },
        cartConfirmation: { mini: "Küçük sepeti göster", button: "Yalnız sepete git düğmesi" },
        extraFieldType: { text: "Kısa metin", textarea: "Uzun metin", checkbox: "Onay kutusu", select: "Seçim listesi" },
        policy: { returns: "İade politikası", terms: "Kullanım şartları", privacy: "Gizlilik politikası" },
        paymentMode: { test: "Test", live: "Canlı" },
        bulkAction: {
            delete: "Sil",
            set_visibility: "Görünürlüğü değiştir",
            set_featured: "Öne çıkar",
            add_tags: "Etiket ekle",
            remove_tags: "Etiket kaldır",
            add_categories: "Kategoriye ekle",
            remove_categories: "Kategoriden çıkar",
        },
        stockUnlimited: "Sınırsız",
        outOfStock: "Stokta yok",
        onSale: "İndirimde",
        featured: "Öne çıkan",
        automatic: "Otomatik",
    },
    en: {
        orderStatus: { pending_payment: "Awaiting payment", paid: "Paid", fulfilled: "Shipped", cancelled: "Cancelled", expired: "Expired", refunded: "Refunded" },
        paymentStatus: { pending: "Awaiting payment", paid: "Paid", partially_refunded: "Partially refunded", refunded: "Refunded" },
        fulfillmentStatus: { unfulfilled: "Not shipped", partial: "Partly shipped", fulfilled: "Shipped" },
        visibility: { public: "Public", hidden: "Hidden", scheduled: "Scheduled" },
        productType: { physical: "Physical product", service: "Service" },
        discountKind: { percent: "Percentage off", amount: "Amount off", free_shipping: "Free shipping" },
        discountStatus: { active: "Active", scheduled: "Scheduled", inactive: "Inactive" },
        discountScope: { order: "Entire order", products: "Selected products", categories: "Selected categories" },
        shippingKind: { flat: "Flat rate", weight: "By weight", free: "Free" },
        deliveryMethod: { shipping: "Shipping", pickup: "Pickup" },
        lineProblem: { unavailable: "Not on sale", variant_required: "Choose an option", out_of_stock: "Out of stock", quantity_limit: "Outside the quantity limit" },
        discountProblem: {
            unknown: "This code doesn't exist",
            inactive: "The discount isn't active",
            not_started: "The discount hasn't started yet",
            ended: "The discount has ended",
            used_up: "The discount has been used up",
            min_subtotal: "The cart hasn't reached the minimum amount",
            not_applicable: "It doesn't apply to the products in the cart",
            already_used: "The customer has already used this discount",
        },
        attention: { oversold: "Sold more than in stock", payment_mismatch: "Paid amount differs", refund_failed: "Refund didn't go through" },
        refundStatus: { pending: "Awaiting confirmation", succeeded: "Refunded", failed: "Failed" },
        deliveryStatus: { pending: "Queued", succeeded: "Delivered", failed: "Failed" },
        extensionCategory: { sales: "Sales", marketing: "Marketing", automation: "Automation", reporting: "Reporting" },
        extensionStatus: { disconnected: "Not connected", connected: "Connected", error: "Needs attention" },
        orderView: { all: "All", unfulfilled: "To ship", fulfilled: "Shipped", cancelled: "Cancelled", pending: "Awaiting payment", abandoned: "Abandoned" },
        productSort: {
            "-updated": "Last edited",
            updated: "Oldest edited",
            "-created": "Newest added",
            created: "Oldest added",
            stock: "Stock: low to high",
            "-stock": "Stock: high to low",
            price: "Price: low to high",
            "-price": "Price: high to low",
            name: "Name: A-Z",
            "-name": "Name: Z-A",
        },
        orderSort: { "-created": "Newest", created: "Oldest", "-total": "Highest total", total: "Lowest total", "-number": "Number: high to low", number: "Number: low to high" },
        customerSort: { "-lastOrder": "Last order: newest", lastOrder: "Last order: oldest", "-spent": "Spent: most", spent: "Spent: least", name: "Name: A-Z", "-name": "Name: Z-A" },
        stockFilter: { in: "In stock", low: "Low stock", out: "Out of stock" },
        checklist: { product: "Add your first product", payments: "Connect payments", shipping: "Set up shipping", policies: "Add store policies" },
        checklistText: {
            product: "Name, price, image and stock: your store opens with its first product.",
            payments: "Customers pay into your site's own payment account.",
            shipping: "Set the fee, the free shipping threshold and the countries you ship to.",
            policies: "Link your returns, terms and privacy pages to checkout.",
        },
        cartConfirmation: { mini: "Show the mini cart", button: "Only a button to the cart" },
        extraFieldType: { text: "Short text", textarea: "Long text", checkbox: "Checkbox", select: "Dropdown" },
        policy: { returns: "Returns policy", terms: "Terms of service", privacy: "Privacy policy" },
        paymentMode: { test: "Test", live: "Live" },
        bulkAction: {
            delete: "Delete",
            set_visibility: "Change visibility",
            set_featured: "Feature",
            add_tags: "Add tags",
            remove_tags: "Remove tags",
            add_categories: "Add to category",
            remove_categories: "Remove from category",
        },
        stockUnlimited: "Unlimited",
        outOfStock: "Out of stock",
        onSale: "On sale",
        featured: "Featured",
        automatic: "Automatic",
    },
};

/** Mağazanın adları, `lang` dilinde */
export const storeLabels = (lang: UiLang = "tr"): StoreLabels => pick(TEXT, lang);

/** Haritada adı olan değerin adı; tanınmayan değer olduğu gibi, değer yoksa "" */
export const labelOf = (names: Readonly<Record<string, string>>, value: unknown): string =>
    typeof value === "string" ? (Object.prototype.hasOwnProperty.call(names, value) ? names[value] : value) : "";

/** Çipi olan alanlar: `StoreChip`'in `kind`'ı */
export type ChipKind = "orderStatus" | "paymentStatus" | "fulfillmentStatus" | "visibility" | "discountStatus" | "refundStatus" | "deliveryStatus" | "extensionStatus" | "attention";

const TONES: Record<ChipKind, Readonly<Record<string, ChipTone>>> = {
    orderStatus: { pending_payment: "warning", paid: "info", fulfilled: "success", cancelled: "muted", expired: "muted", refunded: "danger" },
    paymentStatus: { pending: "warning", paid: "success", partially_refunded: "neutral", refunded: "danger" },
    fulfillmentStatus: { unfulfilled: "warning", partial: "info", fulfilled: "success" },
    visibility: { public: "success", hidden: "neutral", scheduled: "info" },
    discountStatus: { active: "success", scheduled: "info", inactive: "muted" },
    refundStatus: { pending: "warning", succeeded: "success", failed: "danger" },
    deliveryStatus: { pending: "neutral", succeeded: "success", failed: "danger" },
    extensionStatus: { disconnected: "muted", connected: "success", error: "danger" },
    attention: { oversold: "danger", payment_mismatch: "danger", refund_failed: "danger" },
};

/** Çipin adı ve tonu; tanınmayan değer nötr tonla, olduğu gibi */
export const chipOf = (kind: ChipKind, value: string, lang: UiLang = "tr"): { label: string; tone: ChipTone } => {
    const names = storeLabels(lang)[kind] as Readonly<Record<string, string>>;
    const tones = TONES[kind];
    return { label: labelOf(names, value), tone: Object.prototype.hasOwnProperty.call(tones, value) ? tones[value] : "neutral" };
};

/** `StoreChips`'in aldığı çift: alan ve değeri (değer yoksa çip çizilmez) */
export type ChipPair = readonly [ChipKind, string | null | undefined];

/**
 * Siparişin çipleri: liste satırı, sipariş başlığı ve müşterinin sipariş listesi aynı kuralı kullanır.
 *
 * Kapanmış sipariş (iptal edilmiş, süresi dolmuş) önce durumunu söyler. Ödenmeden kapandıysa ödeme ve gönderim çipi
 * çizilmez: "Ödeme bekleniyor" ve "Gönderilmedi" artık beklenmeyen bir işi bekleniyor gösterir. Ödendikten sonra iptal
 * edildiyse ödeme çipi kalır (iade oradan izlenir); gönderim çipi yalnız bir şey gönderildiyse.
 *
 * Tamamı iade edilen sipariş de kapanmıştır (API onu "iptal edilenler" görünümünde sayar): durumunu ödeme çipi zaten
 * söyler ("İade edildi" iki kez yazılmaz), hiçbir şey gönderilmediyse "Gönderilmedi" çizilmez.
 */
export const orderChips = (order: { status?: string | null; paymentStatus?: string | null; fulfillmentStatus?: string | null; needsAttention?: string | null }): readonly ChipPair[] => {
    const attention: ChipPair = ["attention", order.needsAttention];
    const ended = order.status === "cancelled" || order.status === "expired";
    if (!ended && order.status !== "refunded") {
        return [["paymentStatus", order.paymentStatus], ["fulfillmentStatus", order.fulfillmentStatus], attention];
    }
    return [
        ["orderStatus", ended ? order.status : null],
        ["paymentStatus", order.paymentStatus === "pending" ? null : order.paymentStatus],
        ["fulfillmentStatus", order.fulfillmentStatus === "unfulfilled" ? null : order.fulfillmentStatus],
        attention,
    ];
};
