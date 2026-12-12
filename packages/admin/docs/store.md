# Mağaza

Bir sitenin satış yapması: ürünler, sepet, ödeme, siparişler. Platform tarafı backend `docs/API.md` §24'tedir; bu belge
sitenin ve panelin tarafını anlatır.

Ödemeyi site sahibi kendi Efespay hesabıyla alır; para Perafly'a uğramaz. Ürün, sipariş, indirim ve müşteri projenin
kendi koleksiyonlarıdır: panel onları bütün koleksiyonlar gibi aynı ekranlarla gösterir. Fiyat, indirim ve kargo
sunucuda hesaplanır; sepet tarayıcıda yalnız ürün ve adet tutar.

## 1. Kurulum (bir kez)

```bash
perafly store setup                                          # products, orders, discounts, customers
printf %s "$EFESPAY_KEY" | perafly store payments connect    # site sahibinin gizli anahtarı (stdin'den)
perafly store settings --shipping 4990 --free-above 100000 --success-path /siparis --cancel-path /sepet
```

- Anahtarı bağlamak bir kişinin işidir (ajan yapamaz). Perafly anahtarı dener, Efespay'de webhook ucunu ve sitenin
  dönüş kökenlerini kendisi kurar, anahtarı şifreli saklar. Test anahtarıyla (`efp_test_sk_…`) başlayın.
- Tutarlar kuruş cinsindendir (`4990` = 49,90 ₺). Fiyatlar vergiyi içerir.
- Ödeme sonrası müşteri `<site>/siparis?order=rec_…&token=pfv_…`'ye döner; vazgeçerse `<site>/sepet`'e.

## 2. Panelin tarifi

Koleksiyonlar şemadan çizilir; tarif onları "Mağaza" bölümünde toplar ve siparişleri gelen kutusu yapar
(`builder/config.ts`, [architecture.md](architecture.md) §4):

```ts
export const NAV: readonly NavSection[] = [
  { id: "store", label: "Mağaza", description: "Ürünler, siparişler ve indirimler.", items: [
    { collection: "products", label: "Ürünler" },
    { collection: "orders", label: "Siparişler" },
    { collection: "discounts", label: "İndirimler" },
    { collection: "customers", label: "Müşteriler" },
  ] },
];

export const VIEWS: Readonly<Record<string, CollectionView>> = {
  products: { image: "images", columns: ["title", "price", "stock", "status"], tabs: "status", createLabel: "Ürün ekle",
    groups: [{ label: "Ürün", fields: ["title", "slug", "description", "images"] }, { label: "Satış", fields: ["price", "compareAtPrice", "stock", "sku", "category", "status"] }] },
  orders: { inbox: true, tabs: "status", columns: ["number", "email", "totalMinor"],
    hidden: ["reservedUntil", "paymentId", "locale"] },
  discounts: { columns: ["code", "kind", "value", "usedCount"], createLabel: "İndirim ekle" },
  customers: { inbox: true, columns: ["email", "name", "orderCount"] },
};
```

Panel (0.3.0) mağazanın koleksiyonlarını adından ve hazır ayarın alanlarından tanır (`panel/lib/store.ts`) ve onlara
şunları ekler:

- **Sipariş sayfası**: formun üstünde salt okunur bir özet kartı: ürün satırları, ara toplam, indirim ve kodu, kargo,
  toplam (siparişin kendi para birimiyle), müşteri, teslimat adresi, durum, verildiği, ödendiği ve kargoya verildiği
  tarihler, takip bilgisi. Sistemin yazdığı alanlar (satırlar, tutarlar, ödeme kimliği, ayırma süresi…) formda
  görünmez; durum, not ve kargo bilgisi düzenlenebilir kalır.
- **"Kargoya ver"**: yalnız ödenmiş siparişte ve siparişleri güncelleyebilen rolde. Kargo şirketi, takip numarası,
  takip adresi (yalnız `http(s)://`) ve "müşteriye e-posta gönder" (varsayılan açık).
- **Ayarlar → Mağaza** (yalnız mağazası olan projede): para birimi, kargo ücreti ve ücretsiz kargo eşiği (ana birimle
  yazılır: `49,90`), sipariş bildirimi adresi, ödeme sonrası ve iptal yolları. Değiştirebilen rolü API belirler
  (kullanıcıları yönetebilen site oturumu); ötekiler alanları kapalı görür. Ödeme bağlantısının durumu (test ya da
  canlı, anahtarın son dört karakteri, bağlandığı tarih) salt okunurdur: anahtarı panel hiç görmez, takım Perafly'dan
  bağlar.
- **Para**: mağaza koleksiyonlarının listelerinde fiyat sütunları para olarak görünür; kayıt düzenleyicisinde fiyat
  kuruş cinsinden yazılır, altında para olarak önizlenir (`4990` → `₺49,90`).

Siparişi panelden değiştirmek stoğu ya da ödemeyi değiştirmez: stok iadesi ve ödeme eşleşmesi Perafly'ın kendi
kaydına bakar. "Kargoya ver" yalnız ödeme sayfasından gelmiş siparişte çalışır (elle açılmış sipariş kaydının
mağazada karşılığı yoktur). Aynı iş `perafly store fulfill` ya da `@perafly/site` `store.fulfill` ile de yapılır.

Var olan bir site 0.3.0'a geçince iki yeni rota dosyası ister: `npx @perafly/admin routes` (Ölçüm ve Ayarlar →
Mağaza), ardından `npx @perafly/admin doctor`.

## 3. Sitenin tarafı

`@perafly/site` 0.2.0 sepeti, siparişi ve teşekkür sayfasını taşır. Ürünler bütün koleksiyonlar gibi okunur
(`collection("products").list({ filter: { status: "active" } })`); ürün kaydı herkese açıktır, indirim kodu değildir.

### Sepete ekle (istemci bileşeni)

```tsx
"use client";
import { createCart } from "@perafly/site";
import { useCart } from "@perafly/site/react";

export const cart = createCart(); // localStorage; yalnız ürün ve adet

export function AddToCart({ product, label = "Sepete ekle" }: { product: string; label?: string }) {
  const { add } = useCart(cart);
  return <button type="button" onClick={() => add(product)}>{label}</button>;
}
```

### Ödeme

```tsx
"use client";
import { createClient, isPeraflyError } from "@perafly/site";
import { cart } from "./AddToCart";

const perafly = createClient({ project: process.env.NEXT_PUBLIC_PERAFLY_PROJECT_ID!, key: process.env.NEXT_PUBLIC_PERAFLY_KEY });

export async function pay(form: FormData) {
  try {
    const { paymentUrl } = await perafly.store.checkout({
      lines: cart.lines(),
      email: String(form.get("email")), name: String(form.get("name")), phone: String(form.get("phone") || "") || undefined,
      shippingAddress: { line1: String(form.get("address")), city: String(form.get("city")), postalCode: String(form.get("postalCode") || "") || undefined },
      discountCode: String(form.get("code") || "") || undefined,
      locale: "tr",
    });
    location.assign(paymentUrl); // Efespay'in ödeme sayfası (çerçevede açılmaz)
  } catch (error) {
    if (isPeraflyError(error) && error.code === "store_out_of_stock") return { error: "Stok yetmiyor" };
    throw error;
  }
}
```

### Teşekkür sayfası

```tsx
"use client";
import { useEffect, useState } from "react";
import { createClient, formatMoney, orderFromReturnUrl, type StoreOrder } from "@perafly/site";
import { cart } from "./AddToCart";

export function ThankYou() {
  const [order, setOrder] = useState<StoreOrder | null>(null);
  useEffect(() => {
    const ref = orderFromReturnUrl(location.href);
    if (!ref) return;
    createClient({ project: process.env.NEXT_PUBLIC_PERAFLY_PROJECT_ID! }).store.order(ref.order, ref.token).then((o) => {
      setOrder(o);
      if (o.status === "paid") cart.clear();
    });
  }, []);
  if (!order) return null;
  return <p>Sipariş #{order.number}: {formatMoney(order.totalMinor, order.currency)} — {order.status === "paid" ? "ödendi" : "ödeme bekleniyor"}</p>;
}
```

Ödeme olayı birkaç saniye sonra gelebilir: durum `pending_payment` ise sayfa kısa aralıklarla yeniden okuyabilir.

### Ürün blokları

Bloklar sitenindir (`@site/blocks`, [blocks.md](blocks.md)): ürün ızgarası, ürün ayrıntısı ve sepet, sitenin
tasarımıyla yazılır ve yukarıdaki `AddToCart`'ı, `cart`'ı ve `pay`'i kullanır. Bölüm verisi (`data`) ürün listesini
sunucuda okur; kişinin yazdığı başlık ve metin yuvadaki ögelerdir. Fiyat her zaman kayıttan gösterilir: blok ayarına
fiyat yazılmaz.

## 4. Denetim listesi

- [ ] `perafly store settings` "Payments: Efespay, test key …" diyor; canlıya geçerken canlı anahtarla yeniden bağlayın.
- [ ] Teşekkür ve sepet sayfaları ayarlardaki yollarda (`successPath`, `cancelPath`).
- [ ] Stok tutulan ürünün `stock`'u var; tutulmayanınki boş.
- [ ] Tükenen üründe `store_out_of_stock` hatası kişiye söyleniyor (`available` kalan adettir).
- [ ] Test anahtarıyla bir sipariş verildi, ödendi, kargoya verildi; müşteri iki e-posta aldı.
