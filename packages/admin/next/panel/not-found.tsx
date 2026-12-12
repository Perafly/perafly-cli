import { Icon } from "../../editor/icons";
import { LinkButton } from "../../editor/shell/ui";
import { texts } from "../../i18n";
import { requireSession } from "../../panel/lib/session";
import "../../panel/styles/fields.css";

const T = texts({
    tr: {
        title: "Aradığınız sayfa bulunamadı",
        text: "Adres yanlış yazılmış ya da sayfa kaldırılmış olabilir. Rolünüz bu içeriği görmenize izin vermiyorsa da bu sayfayı görürsünüz.",
        home: "Ana sayfaya dön",
    },
    en: {
        title: "We couldn't find that page",
        text: "The address may be mistyped, or the page may have been removed. You also see this page if your role doesn't let you see this content.",
        home: "Back to home",
    },
});

/*
 * Panelin içinde `notFound()` çağrıldığında görünür: olmayan bir içerik, kayıt ya da rol. Olmayan ile rolün
 * okuyamadığını API aynı biçimde yanıtlar, bu sayfa da ikisini ayırmaz. Çerçevenin içinde, arayüz takımının boş durumu
 * biçiminde.
 */
export default async function PanelNotFound() {
    await requireSession();
    return (
        <div className="pfc-state">
            <div className="pfs-empty">
                <span className="pfs-empty-icon">
                    <Icon name="search" size={18} />
                </span>
                <h1 className="pfs-empty-title">{T.title}</h1>
                <p className="pfs-empty-text">{T.text}</p>
                <div className="pfs-empty-action">
                    <LinkButton href="/admin" variant="dark" upper>
                        {T.home}
                    </LinkButton>
                </div>
            </div>
        </div>
    );
}
