import NextLink from "next/link";
import type { ComponentProps } from "react";

/*
 * Paketin içindeki her bağlantı: Next.js'in bağlantısı, ön yüklemesi kapalı.
 *
 * Next.js üretimde görünen her bağlantıyı önceden yükler. Panelin ve düzenleyicinin sayfaları oturuma bağlıdır ve istek
 * anında çizilir: her ön yükleme sunucuda oturumu ve sayfanın verisini yeniden okutur. Kenar çubuğu, kartlar ve liste
 * satırlarıyla tek bir sayfa görüntülemesi onlarca içerik isteğine döner; proje aylık istek hakkını ve hız sınırını
 * boşuna tüketir. Bağlantı bu yüzden yalnız tıklanınca yüklenir. Paketin kodu `next/link`'i doğrudan içe aktarmaz
 * (bin/rules.test.mjs denetler).
 */
export function Link({ prefetch = false, ...rest }: ComponentProps<typeof NextLink>) {
    return <NextLink prefetch={prefetch} {...rest} />;
}
