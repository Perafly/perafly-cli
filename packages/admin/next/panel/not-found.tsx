import { Icon } from "../../editor/icons";
import { LinkButton } from "../../editor/shell/ui";
import { requireSession } from "../../panel/lib/session";
import "../../panel/styles/fields.css";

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
                <h1 className="pfs-empty-title">Aradığınız sayfa bulunamadı</h1>
                <p className="pfs-empty-text">Adres yanlış yazılmış ya da sayfa kaldırılmış olabilir. Rolünüz bu içeriği görmenize izin vermiyorsa da bu sayfayı görürsünüz.</p>
                <div className="pfs-empty-action">
                    <LinkButton href="/admin" variant="dark" upper>
                        Ana sayfaya dön
                    </LinkButton>
                </div>
            </div>
        </div>
    );
}
