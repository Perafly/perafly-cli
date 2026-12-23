/* Shapes of the open API (docs/API.md §20, §23–§26). Field values are what the API stores, not editor state. */

export type Fields = Record<string, unknown>;

/** `image` field value */
export interface ImageValue {
    /** A path on the site (`/_files/…` for storage) or an `https://` address */
    src: string;
    alt?: string;
    width?: number;
    height?: number;
}

/** `link` field value */
export interface LinkValue {
    /** A path on the site, a fragment, or an `https:`, `http:`, `mailto:`, `tel:` address */
    href: string;
    label?: string;
    newTab?: boolean;
}

/** One entry of a `blocks` field: `type` is the block's name, the rest are its fields */
export type Block<Name extends string = string, F = Fields> = { type: Name } & F;

export type RecordStatus = "draft" | "published" | "changed";

export interface SystemFields {
    id: string;
    createdAt: string;
    updatedAt: string;
    /** Only in collections with `drafts: true` */
    _status?: RecordStatus;
    /** Only in collections with `drafts: true` */
    _publishedAt?: string | null;
}

export type ContentRecord<T = Fields> = T & SystemFields;

export interface Page<T> {
    data: T[];
    nextCursor: string | null;
}

export type FilterOperator = "eq" | "ne" | "gt" | "gte" | "lt" | "lte" | "in";
type FilterScalar = string | number | boolean;
export type Filter = FilterScalar | { [Op in FilterOperator]?: FilterScalar | FilterScalar[] };

export interface ListQuery {
    /** Indexed fields and `id`, `createdAt`, `updatedAt`. `{ slug: "hello" }` or `{ price: { gte: 10 } }` */
    filter?: Record<string, Filter>;
    /** `"-createdAt"` or up to two fields: `["-pinned", "title"]` */
    sort?: string | string[];
    /** 1–100, default 50 */
    limit?: number;
    cursor?: string;
}

/* ─── Schema ─── */

export type FieldType =
    | "text" | "number" | "boolean" | "date" | "select" | "json" | "file" | "relation"
    | "richtext" | "image" | "link" | "object" | "list" | "blocks";

export interface FieldSettings {
    maxLength?: number;
    min?: number;
    max?: number;
    integer?: boolean;
    /** `select` */
    options?: string[];
    /** `relation`: the target collection's name */
    collection?: string;
    /** `object` */
    fields?: Field[];
    /** `list` */
    item?: FieldItem;
    /** `blocks` */
    blocks?: BlockType[];
    /** `list`, `blocks` */
    maxItems?: number;
}

export interface Field extends FieldSettings {
    name: string;
    type: FieldType;
    label?: string;
    help?: string;
    required: boolean;
    indexed?: boolean;
}

export type FieldItem = FieldSettings & { type: FieldType };

export interface BlockType {
    name: string;
    label?: string;
    fields: Field[];
}

export type Rule = "public" | "secret";

export interface Collection {
    id: string;
    name: string;
    label: string | null;
    kind: "list" | "single";
    drafts: boolean;
    fields: Field[];
    /** Not returned to a site session */
    rules?: Record<"read" | "create" | "update" | "delete", Rule>;
    /** Not returned to a site session */
    hook?: { path: string; events: string[] } | null;
    recordCount: number;
    createdAt: string;
    updatedAt: string;
}

/* ─── Revisions ─── */

export interface Actor {
    kind: string;
    name: string;
}

export interface Revision {
    id: string;
    createdAt: string;
    by: Actor;
    size: number;
}

export type RevisionDetail<T = Fields> = Revision & { record: T };

/* ─── Site users and roles ─── */

export type ContentAction = "read" | "create" | "update" | "delete" | "publish";
export type MediaAccess = "none" | "read" | "write";

export interface Grants {
    /** Collection name or `*`. A collection's own row replaces `*` for that collection */
    content: Record<string, ContentAction[]>;
    media: MediaAccess;
    /** Manages site users and roles */
    users: boolean;
    /** Reads the site's traffic summary (`site.analytics`). Missing on roles saved before it existed: treat as `false` */
    analytics?: boolean;
    /** Store permissions (docs/API.md §24). Missing on roles saved before the store: everything `none` and `false` */
    store?: StoreGrants;
}

export type StoreLevel = "none" | "read" | "write";
export type StoreArea = "products" | "orders" | "customers" | "discounts";

/**
 * products: products, categories, tags, stock, import and export. orders: list and detail (read); fulfil, note, cancel
 * unpaid (write). customers: list and detail (read), edit (write). discounts: list (read), create, edit, delete (write).
 * settings: store settings and setup. refunds: refund and cancel a paid order; never given to assistant connections
 */
export type StoreGrants = Record<StoreArea, StoreLevel> & { settings: boolean; refunds: boolean };

/* ─── Store (backend docs/API.md §24) ─── */

/** One value or several; a list is sent comma-separated */
export type Many<T extends string = string> = T | T[];

/** A page of an offset-paged store list (docs/API.md §24) */
export interface StoreList<T> {
    data: T[];
    /** Every match, not only this page */
    total: number;
    limit: number;
    offset: number;
}

export type StoreCurrency = "TRY" | "USD" | "EUR" | "GBP";
/** The order's overall state; `paymentStatus` and `fulfillmentStatus` say more (docs/API.md §24) */
export type OrderStatus = "pending_payment" | "paid" | "fulfilled" | "cancelled" | "expired" | "refunded";
export type PaymentStatus = "pending" | "paid" | "partially_refunded" | "refunded";
export type FulfillmentStatus = "unfulfilled" | "partial" | "fulfilled";
export type ProductType = "physical" | "service";
export type ProductVisibility = "public" | "hidden" | "scheduled";
export type DeliveryMethod = "shipping" | "pickup";

/** A delivery or billing address (docs/API.md §24). `country` is ISO 3166-1 alpha-2; default the store's own */
export interface StoreAddress {
    name?: string;
    line1: string;
    line2?: string;
    city: string;
    district?: string;
    postalCode?: string;
    country?: string;
}

export interface StoreSeo {
    title: string | null;
    description: string | null;
}

/* Settings */

/** A way to ship (docs/API.md §24). Money in minor units */
export interface StoreShippingOption {
    /** `shp_…` */
    id: string;
    name: string;
    /** `flat`: one price (plus `perItemMinor` per physical item); `weight`: by total weight; `free` */
    kind: "flat" | "weight" | "free";
    flatMinor?: number;
    perItemMinor?: number;
    /** `weight`: the last tier has `upToGrams: null` */
    weightTiers?: { upToGrams: number | null; priceMinor: number }[];
    /** Free when the subtotal after discount reaches this */
    freeAboveMinor?: number | null;
    /** ISO 3166-1 alpha-2; empty: every country */
    countries?: string[];
    enabled?: boolean;
}

/** A shipping option to save: leave `id` out for a new one */
export type StoreShippingOptionInput = Omit<StoreShippingOption, "id"> & { id?: string };

/** A custom checkout field; answers come back in the order's `extra` (docs/API.md §24) */
export interface StoreExtraField {
    name: string;
    label: string;
    type: "text" | "textarea" | "checkbox" | "select";
    required?: boolean;
    options?: string[];
}

export interface StoreCheckoutSettings {
    minSubtotalMinor: number | null;
    defaultCountry: string;
    /** Site paths or https addresses; when `terms` is set checkout needs `acceptPolicies: true` */
    policies: { returns: string | null; terms: string | null; privacy: string | null };
    extraFields: StoreExtraField[];
    newsletter: { enabled: boolean; label: string | null; checked: boolean };
}

export interface StoreCartSettings {
    /** Straight to checkout after "add to cart" */
    skipCart: boolean;
    /** What "add to cart" shows: a small cart or a button to the cart */
    confirmation: "mini" | "button";
    continuePath: string;
    /** How long checkout holds stock, 10–120 */
    reserveMinutes: number;
}

export interface StorePickup {
    enabled: boolean;
    name: string | null;
    instructions: string | null;
}

/** Where products and categories live on the site, with `{slug}`: `/urun/{slug}` */
export interface StorePaths {
    product: string;
    category: string;
}

/** A custom product field, in the data layer's field language; `public: false` keeps it out of the storefront */
export type StoreProductField = Field & { public?: boolean };

/** Store settings (docs/API.md §24): never the payment key */
export interface StoreSettings {
    currency: StoreCurrency;
    business: { name: string | null; email: string | null; phone: string | null; address: string | null; taxId: string | null };
    shippingOptions: StoreShippingOption[];
    /** @deprecated The single flat rule of the first store version; mirrors the first flat option. Use `shippingOptions` */
    shipping: { flatMinor: number; freeAboveMinor: number | null };
    pickup: StorePickup;
    /** Rates in basis points: `2000` is 20% */
    tax: { included: boolean; defaultRateBps: number; rates: { country: string; rateBps: number; name: string | null }[]; shippingTaxed: boolean };
    checkout: StoreCheckoutSettings;
    cart: StoreCartSettings;
    lowStock: { enabled: boolean; threshold: number; email: string | null };
    productFields: StoreProductField[];
    paths: StorePaths;
    orderEmail: string | null;
    successPath: string;
    cancelPath: string;
    nextOrderNumber: number;
    /** Never the key: whether payments are connected, the mode and the key's last four characters */
    payments: { provider: "efespay"; connected: boolean; mode: "test" | "live" | null; keyLast4: string | null; connectedAt: string | null };
}

/** A change to the settings (docs/API.md §24): each group that is sent replaces that group as a whole */
export interface StoreSettingsInput {
    currency?: StoreCurrency;
    business?: Partial<StoreSettings["business"]>;
    shippingOptions?: StoreShippingOptionInput[];
    /** @deprecated Kept for 0.2.0 callers: becomes one flat shipping option. Use `shippingOptions` */
    shipping?: { flatMinor?: number; freeAboveMinor?: number | null };
    pickup?: Partial<StorePickup>;
    tax?: Partial<StoreSettings["tax"]>;
    checkout?: Partial<StoreCheckoutSettings>;
    cart?: Partial<StoreCartSettings>;
    lowStock?: Partial<StoreSettings["lowStock"]>;
    productFields?: StoreProductField[];
    paths?: Partial<StorePaths>;
    orderEmail?: string | null;
    successPath?: string;
    cancelPath?: string;
    /** Can only go up */
    nextOrderNumber?: number;
}

/** What the storefront needs for cart and checkout (docs/API.md §24); safe with the publishable key */
export interface Storefront {
    /** Payments are connected: checkout works */
    ready: boolean;
    currency: string;
    business: { name: string | null };
    tax: { included: boolean };
    pickup: StorePickup;
    /** Countries the store ships to; empty: every country */
    shippingCountries: string[];
    checkout: StoreCheckoutSettings;
    cart: StoreCartSettings;
    paths: StorePaths;
    successPath: string;
    cancelPath: string;
}

/** Counts for the store home (docs/API.md §24) */
export interface StoreSummary {
    setUp: boolean;
    currency: string;
    payments: { connected: boolean; mode: string | null };
    /** `limit`: the plan's product limit; `null` unlimited */
    products: { total: number; public: number; hidden: number; lowStock: number; outOfStock: number; limit: number | null };
    orders: {
        toFulfill: number;
        pendingPayment: number;
        needsAttention: number;
        today: { count: number; totalMinor: number };
        last30Days: { count: number; totalMinor: number };
    };
    discounts: { active: number };
    customers: { total: number };
    checklist: { key: "product" | "payments" | "shipping" | "policies"; done: boolean }[];
}

/* Products */

export interface StoreDimensions {
    lengthMm: number;
    widthMm: number;
    heightMm: number;
}

/** A variant as the panel sees it (docs/API.md §24): stock included */
export interface StoreVariant {
    /** `var_…` */
    id: string;
    /** Option name → value, one per `optionNames` entry; empty on a simple product */
    options: Record<string, string>;
    /** Option values joined: `Red / M` */
    label: string | null;
    sku: string | null;
    /** Barcode: 8–14 digits */
    gtin: string | null;
    mpn: string | null;
    priceMinor: number;
    /** Sale price; under `priceMinor` */
    salePriceMinor: number | null;
    /** `null`: stock is not tracked */
    stock: number | null;
    weightGrams: number | null;
    dimensions: StoreDimensions | null;
    /** One of the product's image addresses */
    image: string | null;
}

/** A variant to save: with `id` an existing one is kept (fields not sent keep their value); without it is new */
export interface StoreVariantInput {
    id?: string;
    options?: Record<string, string>;
    sku?: string | null;
    gtin?: string | null;
    mpn?: string | null;
    priceMinor?: number;
    salePriceMinor?: number | null;
    /** Read on create only: use `adjustStock` afterwards */
    stock?: number | null;
    weightGrams?: number | null;
    dimensions?: StoreDimensions | null;
    image?: string | null;
}

export interface StoreCategoryRef {
    id: string;
    name: string;
    slug: string;
}

export interface QuantityLimit {
    min: number | null;
    max: number | null;
}

/** A product as the panel sees it (docs/API.md §24) */
export interface StoreProduct {
    /** `prd_…` */
    id: string;
    type: ProductType;
    name: string;
    slug: string;
    /** Sanitised HTML */
    description: string;
    buttonLabel: string | null;
    images: ImageValue[];
    visibility: ProductVisibility;
    publishAt: string | null;
    /** Empty on a simple product (exactly one variant) */
    optionNames: string[];
    variants: StoreVariant[];
    price: { minMinor: number; maxMinor: number; onSale: boolean };
    stockSummary: { total: number | null; unlimited: boolean };
    tags: string[];
    categories: StoreCategoryRef[];
    featured: boolean;
    quantityLimit: QuantityLimit | null;
    taxRateBps: number | null;
    seo: StoreSeo;
    relatedIds: string[];
    fields: Fields;
    /** The product's address on the site (from the `paths` setting) */
    url: string | null;
    createdAt: string;
    updatedAt: string;
}

/**
 * A product to create or change (docs/API.md §24). A simple product takes the variant's fields at the top level
 * (`priceMinor`, `stock`, `sku`…); one with options sends `optionNames` and `variants` (the whole list on update).
 * Stock is only read on create
 */
export interface StoreProductInput {
    type?: ProductType;
    name?: string;
    slug?: string;
    /** HTML; sanitised on write */
    description?: string;
    buttonLabel?: string | null;
    images?: ImageValue[];
    visibility?: ProductVisibility;
    /** Required when `visibility` is `scheduled` */
    publishAt?: string | null;
    optionNames?: string[];
    variants?: StoreVariantInput[];
    priceMinor?: number;
    salePriceMinor?: number | null;
    stock?: number | null;
    sku?: string | null;
    gtin?: string | null;
    mpn?: string | null;
    weightGrams?: number | null;
    tags?: string[];
    categoryIds?: string[];
    featured?: boolean;
    quantityLimit?: QuantityLimit | null;
    taxRateBps?: number | null;
    seo?: Partial<StoreSeo>;
    relatedIds?: string[];
    fields?: Fields;
}

/** A variant on the storefront: no stock count, only whether it can be bought */
export interface CatalogVariant {
    id: string;
    options: Record<string, string>;
    label: string | null;
    sku: string | null;
    gtin: string | null;
    mpn: string | null;
    /** What the customer pays */
    priceMinor: number;
    /** Crossed-out price when on sale */
    compareAtMinor: number | null;
    available: boolean;
    lowStock: boolean;
    /** The most one order can take */
    maxQuantity: number;
    image: string | null;
}

/** A product on sale, as the storefront sees it (docs/API.md §24) */
export interface CatalogProduct {
    id: string;
    type: ProductType;
    name: string;
    slug: string;
    description: string;
    buttonLabel: string | null;
    images: ImageValue[];
    optionNames: string[];
    variants: CatalogVariant[];
    price: { minMinor: number; maxMinor: number; compareAtMinor: number | null; onSale: boolean };
    available: boolean;
    tags: string[];
    categories: StoreCategoryRef[];
    featured: boolean;
    quantityLimit: QuantityLimit | null;
    seo: StoreSeo;
    relatedIds: string[];
    /** Public custom fields */
    fields: Fields;
    url: string | null;
    createdAt: string;
    updatedAt: string;
}

export type CatalogSort = "updated" | "-updated" | "created" | "-created" | "name" | "-name" | "price" | "-price";
export type StoreProductSort = CatalogSort | "stock" | "-stock";

/** Storefront product list (docs/API.md §24) */
export interface CatalogProductQuery {
    /** Name, SKU, tags and category names */
    q?: string;
    /** Category id or slug; includes its subcategories */
    category?: string;
    tag?: string;
    featured?: boolean;
    onSale?: boolean;
    /** Product ids or slugs, at most 50; other filters still apply */
    ids?: Many;
    /** Default `-created` */
    sort?: CatalogSort;
    /** 1–100, default 24 */
    limit?: number;
    offset?: number;
}

/** Panel product list (docs/API.md §24) */
export interface StoreProductQuery {
    q?: string;
    visibility?: Many<ProductVisibility>;
    type?: Many<ProductType>;
    category?: Many;
    tag?: Many;
    /** `low`: at or under the low-stock threshold; `out`: nothing left */
    stock?: "in" | "low" | "out";
    onSale?: boolean;
    featured?: boolean;
    /** At most 100 */
    ids?: Many;
    /** Default `-updated` */
    sort?: StoreProductSort;
    /** 1–100, default 50 */
    limit?: number;
    offset?: number;
}

/** Change a variant's stock (docs/API.md §24): `delta` adds or removes; `set` writes a value (`null` stops tracking) */
export type StoreStockInput =
    | { variant?: string; delta: number; reason?: string }
    | { variant?: string; set: number | null; expected?: number | null; reason?: string };

export interface StoreBulkInput {
    action: "delete" | "set_visibility" | "set_featured" | "add_tags" | "remove_tags" | "add_categories" | "remove_categories";
    /** 1–100 product ids */
    ids: string[];
    visibility?: "public" | "hidden";
    featured?: boolean;
    tags?: string[];
    categoryIds?: string[];
}

export interface StoreBulkResult {
    updated: number;
    results: { id: string; ok: boolean; code?: string }[];
}

export interface StoreImportInput {
    /** One row per variant; rows with the same slug are one product; at most 2,000 rows */
    csv: string;
    dryRun?: boolean;
    mode?: "upsert" | "create";
}

export interface StoreImportResult {
    dryRun: boolean;
    rows: number;
    created: number;
    updated: number;
    skipped: number;
    errors: { row: number; field: string; message: string }[];
}

/** An export (docs/API.md §24): the CSV comes back as text, for a download or a file */
export interface StoreExport {
    filename: string;
    /** UTF-8 with a header row */
    csv: string;
    count: number;
}

export interface StoreProductExportInput {
    ids?: string[];
    q?: string;
    visibility?: string;
    type?: string;
    category?: string;
    tag?: string;
    stock?: string;
}

/* Categories and tags */

export interface StoreCategory {
    /** `cat_…` */
    id: string;
    name: string;
    slug: string;
    parentId: string | null;
    position: number;
    description: string | null;
    image: ImageValue | null;
    seo: StoreSeo;
    /** Products in it (on the storefront: products on sale) */
    productCount: number;
    url: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface StoreCategoryInput {
    name?: string;
    slug?: string;
    parentId?: string | null;
    position?: number;
    description?: string | null;
    image?: ImageValue | null;
    seo?: Partial<StoreSeo>;
}

export interface StoreTag {
    tag: string;
    count: number;
}

/* Discounts */

export interface StoreDiscountScope {
    type: "order" | "products" | "categories";
    productIds?: string[];
    categoryIds?: string[];
}

/** A discount to create or change (docs/API.md §24); only the fields sent change */
export interface StoreDiscountInput {
    name?: string;
    /** What the customer types (case is ignored); `null` for an automatic discount */
    code?: string | null;
    automatic?: boolean;
    kind?: "percent" | "amount" | "free_shipping";
    /** percent: 1–100; amount: minor units; free_shipping: 0 */
    value?: number;
    scope?: StoreDiscountScope;
    minSubtotalMinor?: number | null;
    usageLimit?: number | null;
    oncePerCustomer?: boolean;
    startsAt?: string | null;
    endsAt?: string | null;
    enabled?: boolean;
}

export interface StoreDiscount {
    /** `dsc_…` */
    id: string;
    name: string;
    code: string | null;
    automatic: boolean;
    kind: "percent" | "amount" | "free_shipping";
    value: number;
    scope: StoreDiscountScope;
    minSubtotalMinor: number | null;
    usageLimit: number | null;
    oncePerCustomer: boolean;
    startsAt: string | null;
    endsAt: string | null;
    enabled: boolean;
    usedCount: number;
    status: "active" | "scheduled" | "inactive";
    createdAt: string;
    updatedAt: string;
}

export interface StoreDiscountQuery {
    q?: string;
    status?: "active" | "scheduled" | "inactive";
    automatic?: boolean;
    limit?: number;
    offset?: number;
}

/* Customers */

/** Someone who placed a paid order (docs/API.md §24); not a site user */
export interface StoreCustomer {
    /** `cus_…` */
    id: string;
    email: string;
    name: string;
    phone: string | null;
    orderCount: number;
    totalSpentMinor: number;
    lastOrderAt: string | null;
    acceptsMarketing: boolean;
    note: string | null;
    tags: string[];
    createdAt: string;
    updatedAt: string;
}

/** Order count and spend are read-only */
export interface StoreCustomerInput {
    name?: string;
    phone?: string | null;
    note?: string | null;
    tags?: string[];
    acceptsMarketing?: boolean;
}

export interface StoreCustomerQuery {
    q?: string;
    marketing?: boolean;
    sort?: "-lastOrder" | "lastOrder" | "-spent" | "spent" | "name" | "-name";
    limit?: number;
    offset?: number;
}

/* Cart, quote and checkout */

/** One line of a cart: a product id or slug, the variant when the product has more than one, 1–99 */
export interface StoreCartLine {
    product: string;
    variant?: string;
    quantity: number;
}

/** Why a cart line cannot be bought (docs/API.md §24) */
export interface StoreLineProblem {
    /** Position in the request's lines */
    index: number;
    product: string;
    variant: string | null;
    code: "unavailable" | "variant_required" | "out_of_stock" | "quantity_limit";
    available?: number;
    min?: number | null;
    max?: number | null;
}

export type DiscountProblem = "unknown" | "inactive" | "not_started" | "ended" | "used_up" | "min_subtotal" | "not_applicable" | "already_used";

/** Price a cart without placing an order (docs/API.md §24) */
export interface StoreQuoteRequest {
    lines: StoreCartLine[];
    discountCode?: string;
    /** Delivery country (ISO 3166-1 alpha-2) for shipping options and tax */
    country?: string;
    /** `shp_…` or `pickup` */
    shippingOption?: string;
    /** For once-per-customer discounts */
    email?: string;
}

export interface StoreShippingChoice {
    id: string;
    name: string;
    priceMinor: number;
    method: DeliveryMethod;
}

/** A priced cart (docs/API.md §24): today's prices, nothing reserved */
export interface StoreQuote {
    currency: string;
    lines: { product: string; variant: string; title: string; variantLabel: string | null; sku: string | null; image: string | null; priceMinor: number; compareAtMinor: number | null; quantity: number; totalMinor: number }[];
    problems: StoreLineProblem[];
    subtotalMinor: number;
    discount: { code: string | null; name: string; kind: string; amountMinor: number; freeShipping: boolean; automatic: boolean } | null;
    /** Why the typed code does not apply */
    discountProblem: DiscountProblem | null;
    needsShipping: boolean;
    shippingOptions: StoreShippingChoice[];
    shippingOption: string | null;
    shippingMinor: number;
    taxMinor: number;
    taxIncluded: boolean;
    totalMinor: number;
    minSubtotalMinor: number | null;
    /** No line problems, the minimum is met and (when needed) a shipping option exists */
    canCheckout: boolean;
}

/** Place an order (docs/API.md §24). The 0.2.0 body (`lines`, `email`, `name`, `shippingAddress`…) still works */
export interface CheckoutInput {
    /** Product id (`prd_…`), slug or an imported `rec_…` id; `variant` when the product has more than one. At most 50 lines */
    lines: StoreCartLine[];
    email: string;
    name: string;
    phone?: string;
    /** Required when the cart has a physical product and the order is not picked up */
    shippingAddress?: StoreAddress;
    /** Default: the shipping address */
    billingAddress?: StoreAddress;
    /** `shp_…` or `pickup`; default: the cheapest option for the address */
    shippingOption?: string;
    discountCode?: string;
    note?: string;
    /** Answers to the store's extra checkout fields, by field name */
    extra?: Record<string, unknown>;
    acceptsMarketing?: boolean;
    /** Must be `true` when the store has terms */
    acceptPolicies?: boolean;
    locale?: "tr" | "en";
    /** The total the customer saw; when the server's differs the order is not placed (`store_price_changed`) */
    expectedTotalMinor?: number;
}

export interface CheckoutResult {
    /** `token` (`pfv_…`) shows the order on the thank-you page; it is also in the return address */
    order: { id: string; number: number; status: OrderStatus; totalMinor: number; currency: string; token: string };
    /** Efespay's hosted payment page: open it in the same or a new tab, not in a frame */
    paymentUrl: string;
    /** Until when the stock is held and the payment page works */
    expiresAt: string;
}

/* Orders */

/** A line id and a quantity within an order */
export interface StoreLineQuantity {
    line: string;
    quantity: number;
}

export interface StoreFulfillment {
    /** `ful_…` */
    id: string;
    at: string;
    lines: StoreLineQuantity[];
    carrier: string | null;
    trackingNumber: string | null;
    trackingUrl: string | null;
}

/** An order as the thank-you page sees it (docs/API.md §24): no customer details. This was `StoreOrder` in 0.2.0 */
export interface StoreOrderView {
    id: string;
    number: number;
    status: OrderStatus;
    paymentStatus: PaymentStatus;
    fulfillmentStatus: FulfillmentStatus;
    lines: { product: string; variant: string | null; title: string; variantLabel: string | null; sku: string | null; image: string | null; priceMinor: number; quantity: number; totalMinor: number }[];
    subtotalMinor: number;
    discountMinor: number;
    shippingMinor: number;
    taxMinor: number;
    taxIncluded: boolean;
    totalMinor: number;
    refundedMinor: number;
    currency: string;
    discount: { code: string | null; name: string } | null;
    shipping: { name: string; method: DeliveryMethod; instructions: string | null } | null;
    fulfillments: StoreFulfillment[];
    createdAt: string;
    paidAt: string | null;
    fulfilledAt: string | null;
    carrier: string | null;
    trackingNumber: string | null;
    trackingUrl: string | null;
}

export interface StoreOrderLine {
    /** Line id within the order */
    id: string;
    product: string;
    variant: string | null;
    title: string;
    variantLabel: string | null;
    sku: string | null;
    type: ProductType;
    image: string | null;
    priceMinor: number;
    quantity: number;
    totalMinor: number;
    fulfilledQuantity: number;
    cancelledQuantity: number;
    restockedQuantity: number;
    discountMinor: number;
    taxRateBps: number;
    taxMinor: number;
}

export interface StoreRefund {
    /** `rfn_…` */
    id: string;
    at: string;
    amountMinor: number;
    reason: string | null;
    /** `pending` until Efespay confirms it */
    status: "pending" | "succeeded" | "failed";
    restock: StoreLineQuantity[];
    by: Actor | null;
}

/**
 * What an order's timeline can hold. `created` the order was placed; `paid` the payment arrived (`data.amountMinor`,
 * `data.late` after the hold ended, `data.expectedMinor` when the amount differs from the total); `payment_failed` an
 * attempt failed (`data.reason`); `oversold` a late payment found less stock than the order needs; `fulfilled` items were
 * shipped (`data.fulfillment`, `data.lines`, `data.carrier`, `data.trackingNumber`); `note` an internal note
 * (`data.text`); `refund_requested`, `refunded` (`data.external` when made in the provider's panel) and `refund_failed`
 * (`data.refund`, `data.amountMinor`, `data.reason`); `cancelled` (`data.reason`); `expired` the payment hold ended unpaid
 */
export type StoreOrderEventType =
    | "created" | "paid" | "payment_failed" | "oversold" | "fulfilled" | "note" | "refund_requested" | "refunded" | "refund_failed" | "cancelled" | "expired";

export interface StoreOrderEvent {
    at: string;
    /** One of `StoreOrderEventType`; a newer API may send a type this version does not know */
    type: StoreOrderEventType | (string & {});
    /** Who did it; `null` when the system or the payment provider did */
    by: Actor | null;
    data: Record<string, unknown>;
}

/** The whole order for the panel (docs/API.md §24): customer, addresses, fulfilments, refunds and the timeline */
export interface StoreOrder {
    /** `ord_…` (an imported order keeps its `rec_…` id) */
    id: string;
    number: number;
    status: OrderStatus;
    paymentStatus: PaymentStatus;
    fulfillmentStatus: FulfillmentStatus;
    /** `oversold`, `payment_mismatch`, `refund_failed` */
    needsAttention: string | null;
    currency: string;
    locale: "tr" | "en";
    customer: { id: string | null; email: string; name: string; phone: string | null };
    shippingAddress: StoreAddress | null;
    billingAddress: StoreAddress | null;
    note: string | null;
    extra: Record<string, unknown>;
    acceptsMarketing: boolean;
    lines: StoreOrderLine[];
    subtotalMinor: number;
    discountMinor: number;
    shippingMinor: number;
    taxMinor: number;
    taxIncluded: boolean;
    /**
     * Country the tax was computed for: the shipping address's country for a shipped order, the store's country for
     * pickup and for carts that need no shipping. `null` on orders placed before this field existed
     */
    taxCountry: string | null;
    totalMinor: number;
    paidMinor: number;
    refundedMinor: number;
    pendingRefundMinor: number;
    refundableMinor: number;
    discount: { id: string; code: string | null; name: string; kind: string; amountMinor: number; freeShipping: boolean } | null;
    shipping: { option: string; name: string; method: DeliveryMethod } | null;
    fulfillments: StoreFulfillment[];
    refunds: StoreRefund[];
    /** Timeline, oldest first (the last 200) */
    events: StoreOrderEvent[];
    payment: { provider: "efespay"; mode: string | null; paymentId: string | null } | null;
    carrier: string | null;
    trackingNumber: string | null;
    trackingUrl: string | null;
    paidAt: string | null;
    fulfilledAt: string | null;
    cancelledAt: string | null;
    expiresAt: string | null;
    createdAt: string;
    updatedAt: string;
}

export type StoreOrderTab = "all" | "unfulfilled" | "fulfilled" | "cancelled" | "pending" | "abandoned";
export type StoreOrderSort = "created" | "-created" | "total" | "-total" | "number" | "-number";

/** Panel order list (docs/API.md §24). Without `view` or `status` only paid orders are listed */
export interface StoreOrderQuery {
    /** Order number, customer name or email */
    q?: string;
    view?: StoreOrderTab;
    status?: Many<OrderStatus>;
    paymentStatus?: Many<PaymentStatus>;
    fulfillmentStatus?: Many<FulfillmentStatus>;
    method?: DeliveryMethod;
    /** `prd_…` */
    product?: string;
    /** `cus_…` or an email */
    customer?: string;
    /** ISO 8601, inclusive */
    from?: string;
    /** ISO 8601, exclusive */
    to?: string;
    attention?: boolean;
    sort?: StoreOrderSort;
    limit?: number;
    offset?: number;
}

export interface StoreFulfillInput {
    /** Without lines everything that is left ships */
    lines?: StoreLineQuantity[];
    carrier?: string;
    trackingNumber?: string;
    trackingUrl?: string;
    /** Email the customer; default `true` */
    notify?: boolean;
}

export interface StoreCancelInput {
    reason?: string;
    /** Default `true` */
    restock?: boolean;
    /** Default `true` */
    notify?: boolean;
}

export interface StoreRefundInput {
    /** Default: everything that is left to refund */
    amountMinor?: number;
    reason?: string;
    /** Lines to put back in stock */
    restock?: StoreLineQuantity[];
    /** Default `true` */
    notify?: boolean;
}

export interface StoreOrderExportInput {
    ids?: string[];
    view?: StoreOrderTab;
    from?: string;
    to?: string;
}

/** What `setupStore` did: the parts it made and the ones that were already there */
export interface StoreSetupResult {
    created: string[];
    existing: string[];
    settings: StoreSettings;
}

/* ─── Extensions (backend docs/API.md §25) ─── */

export interface Localized {
    tr: string;
    en: string;
}

/** One field of an extension's settings form; the panel renders it generically */
export interface ExtensionField {
    name: string;
    label: Localized;
    help?: Localized;
    type: "text" | "url" | "email" | "select" | "multiselect" | "checkbox";
    required?: boolean;
    options?: { value: string; label: Localized }[];
}

/** A first-party extension the project can connect (docs/API.md §25) */
export interface Extension {
    slug: string;
    name: Localized;
    tagline: Localized;
    description: Localized;
    category: "sales" | "marketing" | "automation" | "reporting";
    /** Icon name from the panel's set */
    icon: string;
    features: Localized[];
    /** `plan`: needs the plan feature `feature` */
    pricing: { kind: "free" | "plan"; feature: string | null };
    docsUrl: string | null;
    needsStore: boolean;
    /** `false`: the plan does not include it */
    available: boolean;
    /**
     * The caller may connect it, change it, disconnect it, run its actions and read its deliveries. A site user needs
     * the `users` permission and the store permissions of the data the extension sends out (docs/API.md §25.6).
     * When `false`, `settings` and `lastError` are `null` and `info` carries only the public addresses
     */
    manageable: boolean;
    connected: boolean;
    status: "disconnected" | "connected" | "error";
    connectedAt: string | null;
    lastError: string | null;
    settingsSchema: ExtensionField[];
    settings: Record<string, unknown> | null;
    /** Read-only values of a connected extension: feed address, MCP address, last four of the secret… */
    info: Record<string, unknown>;
    actions: { name: string; label: Localized }[];
    /** Connecting it returns a signing secret once (`secret`); afterwards only `info.secretLast4` */
    hasSecret: boolean;
    /** It sends events to an address: `extensions.deliveries` lists them */
    hasDeliveries: boolean;
}

/** `connect` answer: `secret` (`pfw_…`) only when one was created; it cannot be read again */
export type ConnectedExtension = Extension & { secret?: string };

export interface ExtensionActionResult {
    ok: boolean;
    message: string | null;
    /** `rotate-secret`: the new secret, shown once */
    secret?: string;
}

export interface ExtensionDelivery {
    id: string;
    event: string;
    status: "pending" | "succeeded" | "failed";
    attempts: number;
    responseStatus: number | null;
    error: string | null;
    createdAt: string;
    deliveredAt: string | null;
}

/* ─── Site assistant (backend docs/API.md §26) ─── */

/** An AI assistant connected to the site over MCP; it acts as the site user who approved it */
export interface AssistantConnection {
    /** `sac_…` */
    id: string;
    client: { name: string; host: string | null };
    user: { id: string; email: string; name: string };
    /** Approved by the session's own user */
    mine: boolean;
    createdAt: string;
    lastUsedAt: string | null;
}

export interface AssistantConnections {
    /** The site's MCP address to paste into the assistant */
    url: string;
    /** The `assistant` extension is connected */
    enabled: boolean;
    data: AssistantConnection[];
}

export type AnalyticsRange = "7d" | "30d" | "90d";

/** The site's traffic summary (backend docs/API.md §23.10) */
export interface Analytics {
    range: AnalyticsRange;
    from: string;
    to: string;
    bucket: string;
    /** `false`: the host's traffic is not collected; numbers are `null` and lists empty */
    measured: boolean;
    pageViews: number | null;
    /** Daily unique visitors summed over the range */
    visitors: number | null;
    /** The same length just before the range; `null` when it falls outside the 90-day retention */
    previous: { pageViews: number; visitors: number } | null;
    series: { at: string; pageViews: number; visitors: number }[];
    topPages: { path: string; pageViews: number }[];
    topReferrers: { host: string; pageViews: number }[];
}

export interface RoleRef {
    id: string;
    name: string;
    label: string;
}

export interface Role extends RoleRef {
    /** The built-in `admin` role: cannot be changed or deleted */
    system: boolean;
    grants: Grants;
    userCount: number;
    createdAt: string;
    updatedAt: string;
}

export interface SiteUser {
    id: string;
    email: string;
    name: string;
    /** Every user has a role: one that people still have cannot be deleted (`role_in_use`). `null` is for the case that it is gone all the same */
    role: RoleRef | null;
    status: "invited" | "active" | "disabled";
    lastLoginAt: string | null;
    createdAt: string;
}

export interface Session {
    /** Only in the answer that opens the session (login, set password) */
    token?: string;
    expiresAt: string;
    /** `user`: a site user. `team`: a Perafly team member in Studio. `preview`: read-only draft preview */
    kind: "user" | "team" | "preview";
    /** `null` in a preview session. A team member has no user id */
    user: { id: string | null; email: string; name: string } | null;
    /** The site user's role; `null` for a team member (the grants come from the team role) and in a preview session */
    role: RoleRef | null;
    grants: Grants;
    project: { id: string; name: string; url: string; previewPath: string | null };
}

export interface Invitation {
    user: SiteUser;
    /** Returned once, when the user was created without a password */
    setPasswordUrl?: string;
    expiresAt?: string;
}

/* ─── Storage ─── */

export interface StorageObject {
    /** Starts with `public/` or `private/` */
    path: string;
    size: number;
    contentType: string;
    /** Public address; `null` under `private/` */
    url: string | null;
    updatedAt: string;
    updatedBy: Actor | null;
}

export interface StoragePage {
    data: StorageObject[];
    /** One level of folders under the prefix */
    folders: string[];
    nextCursor: string | null;
    usage: { bytes: number; limit: number | null };
}

/* ─── Change hook ─── */

export type HookEventType = "record.created" | "record.updated" | "record.deleted" | "record.published" | "record.unpublished";

/** Body of the change hook Perafly sends to the site (docs/API.md §20.4) */
export interface HookEvent<T = Fields> {
    id: string;
    type: HookEventType;
    createdAt: string;
    project: { id: string; name: string };
    collection: string;
    /** Only `{ id }` on `record.deleted` and `record.unpublished` */
    record: { id: string } & Partial<T> & Partial<SystemFields>;
}
