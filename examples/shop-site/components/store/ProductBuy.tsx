"use client";

/*
 * The top of a product page: the gallery, the name, the price, the option buttons, the quantity and "Add to cart".
 *
 * Everything here comes from the catalogue the server read (a `CatalogProduct`, plain JSON). The page passes the parts
 * that do not change with the chosen variant (the category link above the name, the details under the button) as
 * slots, so they stay server-rendered. Prices are only shown here: the cart keeps the product and variant references,
 * and checkout prices them again on the server.
 */
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CART_MAX_QUANTITY, priceRange, variantFor, type CatalogProduct, type CatalogVariant, type ImageValue } from "@perafly/site";
import { INTL_LOCALE } from "@/lib/i18n";
import { CART, CHECKOUT } from "@/lib/paths";
import { QuantityStepper } from "./QuantityStepper";
import { useShop } from "./StoreProvider";

type Choice = Record<string, string>;

/** The option values in the order the variants first use them: Krem, Lacivert, Adaçayı */
const valuesOf = (product: CatalogProduct, name: string): string[] => {
    const seen: string[] = [];
    for (const variant of product.variants) {
        const value = variant.options?.[name];
        if (value && !seen.includes(value)) seen.push(value);
    }
    return seen;
};

/** Can `value` of option `name` still be bought, given the other options already chosen */
const canPick = (product: CatalogProduct, choice: Choice, name: string, value: string): boolean =>
    product.variants.some((v) => v.available && v.options?.[name] === value && product.optionNames.every((other) => other === name || !choice[other] || v.options?.[other] === choice[other]));

/** Start from the first variant that can be bought (or the first one), so the price and the button show at once */
const firstChoice = (product: CatalogProduct): Choice => {
    const start = product.variants.find((v) => v.available) ?? product.variants[0];
    return start ? { ...start.options } : {};
};

export function ProductBuy({ product, eyebrow, children }: { product: CatalogProduct; eyebrow?: ReactNode; children?: ReactNode }) {
    const { cart, storefront, t, locale, money } = useShop();
    const router = useRouter();
    const [choice, setChoice] = useState<Choice>(() => firstChoice(product));
    const [quantity, setQuantity] = useState(1);
    const [added, setAdded] = useState<{ at: number; label: string } | null>(null);
    const [image, setImage] = useState(0);
    const statusId = useId();
    const limitId = useId();

    const hasOptions = product.optionNames.length > 0 && product.variants.length > 1;
    const variant: CatalogVariant | null = variantFor(product, choice);
    const complete = product.optionNames.every((name) => choice[name]);

    const minQuantity = Math.max(1, product.quantityLimit?.min ?? 1);
    const maxQuantity = Math.max(minQuantity, Math.min(variant?.maxQuantity || CART_MAX_QUANTITY, product.quantityLimit?.max ?? CART_MAX_QUANTITY, CART_MAX_QUANTITY));
    useEffect(() => setQuantity((q) => Math.min(Math.max(q, minQuantity), maxQuantity)), [minQuantity, maxQuantity]);

    // A variant with its own picture shows it
    const images = product.images;
    useEffect(() => {
        if (!variant?.image) return;
        const at = images.findIndex((im) => im.src === variant.image);
        if (at >= 0) setImage(at);
    }, [variant?.image, images]);

    const currency = storefront?.currency || "TRY";
    const priceText = variant ? money(variant.priceMinor) : priceRange(product, currency, INTL_LOCALE[locale]);
    const compareAt = variant ? variant.compareAtMinor : product.price.onSale ? product.price.compareAtMinor : null;

    const buyable = Boolean(variant?.available);
    const availability = !complete
        ? t.product.chooseAll
        : !variant
          ? t.product.comboUnavailable
          : !variant.available
            ? t.product.soldOut
            : product.type === "service"
              ? t.product.serviceNote
              : variant.lowStock
                ? t.product.lowStock
                : t.product.inStock;
    const tone = !complete ? "muted" : !variant || !variant.available ? "bad" : variant.lowStock ? "warn" : "good";

    const add = () => {
        if (!variant || !variant.available) return;
        if (hasOptions) cart.add({ product: product.id, variant: variant.id }, quantity);
        else cart.add(product.id, quantity);
        if (storefront?.cart.skipCart) {
            router.push(CHECKOUT);
            return;
        }
        setAdded({ at: Date.now(), label: variant.label ? `${product.name} (${variant.label})` : product.name });
    };

    return (
        <div className="product">
            <Gallery images={images} name={product.name} current={image} onSelect={setImage} />
            <div className="product-info">
                {eyebrow}
                <h1 className="product-title">{product.name}</h1>
                <p className="product-price">
                    {compareAt && compareAt > (variant?.priceMinor ?? product.price.minMinor) ? (
                        <>
                            <span className="visually-hidden">{t.product.was}: </span>
                            <s className="price-was">{money(compareAt)}</s>{" "}
                            <span className="visually-hidden">{t.product.now}: </span>
                            <span className="price-now price-sale">{priceText}</span>
                        </>
                    ) : (
                        <span className="price-now">{priceText}</span>
                    )}
                </p>
                <p className="product-tax">{storefront?.tax.included === false ? t.product.taxExcluded : t.product.taxIncluded}</p>

                <form
                    className="buy"
                    onSubmit={(event) => {
                        event.preventDefault();
                        add();
                    }}
                >
                    {hasOptions
                        ? product.optionNames.map((name) => (
                              <OptionPicker
                                  key={name}
                                  name={name}
                                  values={valuesOf(product, name)}
                                  chosen={choice[name] ?? ""}
                                  available={(value) => canPick(product, choice, name, value)}
                                  onPick={(value) => {
                                      setChoice((current) => ({ ...current, [name]: value }));
                                      setAdded(null);
                                  }}
                              />
                          ))
                        : null}

                    <p className={`availability availability-${tone}`} id={statusId} aria-live="polite">
                        <span className="availability-dot" aria-hidden="true" />
                        {availability}
                    </p>

                    <div className="buy-row">
                        <QuantityStepper
                            value={quantity}
                            min={minQuantity}
                            max={maxQuantity}
                            onChange={setQuantity}
                            label={t.product.quantity}
                            disabled={!buyable}
                            describedBy={maxQuantity < CART_MAX_QUANTITY || minQuantity > 1 ? limitId : undefined}
                        />
                        <button type="submit" className="button button-primary button-wide" disabled={!buyable} aria-describedby={statusId}>
                            {buyable ? product.buttonLabel || t.product.addToCart : variant ? t.product.soldOut : t.product.chooseAll}
                        </button>
                    </div>
                    {buyable && (maxQuantity < CART_MAX_QUANTITY || minQuantity > 1) ? (
                        <p className="buy-limit" id={limitId}>
                            {minQuantity > 1 ? t.product.minQuantity(minQuantity) : null} {maxQuantity < CART_MAX_QUANTITY ? t.product.maxQuantity(maxQuantity) : null}
                        </p>
                    ) : null}

                    {added ? <Added key={added.at} label={added.label} mini={storefront?.cart.confirmation !== "button"} onClose={() => setAdded(null)} /> : null}
                </form>
                {children}
            </div>
        </div>
    );
}

function OptionPicker({ name, values, chosen, available, onPick }: { name: string; values: string[]; chosen: string; available: (value: string) => boolean; onPick: (value: string) => void }) {
    const { t } = useShop();
    const group = useId();
    return (
        <fieldset className="option">
            <legend className="option-legend">
                <span>{chosen ? `${name}:` : name}</span>
                {chosen ? <span className="option-chosen">{chosen}</span> : <span className="option-chosen option-missing">{t.product.choose(name)}</span>}
            </legend>
            <div className="option-values">
                {values.map((value, i) => {
                    const id = `${group}-${i}`;
                    const open = available(value);
                    return (
                        <span key={value} className="option-value">
                            <input type="radio" className="option-input" id={id} name={group} value={value} checked={chosen === value} onChange={() => onPick(value)} />
                            <label htmlFor={id} className={`option-label${open ? "" : " option-label-out"}`}>
                                {value}
                                {open ? null : <span className="visually-hidden"> ({t.product.valueSoldOut})</span>}
                            </label>
                        </span>
                    );
                })}
            </div>
        </fieldset>
    );
}

function Gallery({ images, name, current, onSelect }: { images: ImageValue[]; name: string; current: number; onSelect: (index: number) => void }) {
    const { t } = useShop();
    const shown = images[current] ?? images[0];
    if (!shown) return <div className="gallery gallery-empty" aria-hidden="true" />;
    return (
        <section className="gallery" aria-label={t.product.gallery}>
            <div className="gallery-main">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={shown.src} alt={shown.alt || name} width={shown.width ?? 1000} height={shown.height ?? 1000} fetchPriority="high" decoding="async" />
            </div>
            {images.length > 1 ? (
                <ul className="gallery-thumbs">
                    {images.map((im, i) => (
                        <li key={`${im.src}-${i}`}>
                            <button type="button" className="gallery-thumb" aria-current={i === current ? "true" : undefined} aria-label={t.product.showImage(i + 1, images.length)} onClick={() => onSelect(i)}>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={im.src} alt="" width={120} height={120} loading="lazy" decoding="async" />
                            </button>
                        </li>
                    ))}
                </ul>
            ) : null}
        </section>
    );
}

/**
 * "Added to cart". `mini`: a small panel at the top of the screen with the two ways on (the store's cart setting
 * `confirmation: "mini"`); otherwise a line under the button with a link to the cart. Focus moves to it, Escape closes it.
 */
function Added({ label, mini, onClose }: { label: string; mini: boolean; onClose: () => void }) {
    const { t } = useShop();
    const ref = useRef<HTMLDivElement>(null);
    const titleId = useId();
    useEffect(() => {
        ref.current?.focus();
        if (!mini) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [mini, onClose]);
    const links = useMemo(
        () => (
            <div className="added-actions">
                <Link href={CART} className="button button-secondary">
                    {t.product.viewCart}
                </Link>
                <Link href={CHECKOUT} className="button button-primary">
                    {t.product.toCheckout}
                </Link>
            </div>
        ),
        [t]
    );
    if (!mini) {
        return (
            <div className="added-inline" role="status" ref={ref} tabIndex={-1}>
                <p>
                    <Check /> {t.product.addedNamed(label)}
                </p>
                <Link href={CART} className="text-link">
                    {t.product.viewCart}
                </Link>
            </div>
        );
    }
    return (
        <div className="added-panel" role="dialog" aria-modal="false" aria-labelledby={titleId} ref={ref} tabIndex={-1}>
            <div className="added-head">
                <p className="added-title" id={titleId}>
                    <Check /> {t.product.added}
                </p>
                <button type="button" className="icon-button" onClick={onClose} aria-label={t.close}>
                    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                        <path d="M6 6l12 12M18 6 6 18" />
                    </svg>
                </button>
            </div>
            <p className="added-name">{label}</p>
            {links}
            <button type="button" className="text-link added-continue" onClick={onClose}>
                {t.product.keepShopping}
            </button>
        </div>
    );
}

function Check() {
    return (
        <svg className="check" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
    );
}
