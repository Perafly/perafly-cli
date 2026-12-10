/*
 * Arayüzün dili. Paketin her kökü (panel, tam ekran sayfalar, giriş, düzenleyici, tuvaldeki araçlar, taşınan katmanlar)
 * bunu `lang` olarak taşır: sitenin kendi dili başka olsa da büyük harfe çevirme ("yönetim paneli" → "YÖNETİM PANELİ"),
 * satır kırma ve ekran okuyucunun seslendirmesi Türkçe kurallarla yapılır. Kökü `pfs` sınıfıyla açan her öge bu
 * özelliği taşımalıdır (bin/rules.test.mjs denetler).
 */
export const UI_LANG = "tr";
