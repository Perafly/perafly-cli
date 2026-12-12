import Image from "next/image";
import type { AdminImage } from "../../contract";
import { upper } from "../../i18n";

/*
 * Sitenin kare işareti: kenar çubuğunun başında ve dar ekranın üst çubuğunda. Site işaret vermediyse (`ADMIN.mark`)
 * adının baş harfini taşıyan koyu bir kare çizilir (arayüzün dilinin büyük harf kuralıyla). Süstür: adı yanındaki
 * metin ya da bağlantının etiketi söyler.
 */
export function SiteMark({ name, mark, size }: { name: string; mark?: AdminImage; size: number }) {
    if (mark) return <Image src={mark.src} alt="" width={size} height={size} />;
    const letter = upper(Array.from(name.trim())[0] ?? "•");
    return (
        <span className="pfa-mark-letter" style={{ width: size, height: size }} aria-hidden="true">
            {letter}
        </span>
    );
}
