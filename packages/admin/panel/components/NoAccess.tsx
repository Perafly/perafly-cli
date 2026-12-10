import { Icon } from "../../editor/icons";
import { LinkButton } from "../../editor/shell/ui";
import "../styles/fields.css";

/*
 * Giriş yapanın rolünün açmadığı sayfa için. API çağrıları zaten reddederdi; bu sayfa bunu nazikçe söyler. Görünüş
 * arayüz takımının boş durumudur (`Empty`); başlık, sayfanın başlığı olduğu için `h1`'dir.
 *
 * Metin: "Yalnız ‹permission› izni olan kişiler ‹what›." `permission` verilmezse kullanıcı ve rol yönetimidir.
 */
export function NoAccess({ what, permission = "kullanıcıları ve rolleri yönetme" }: { what: string; permission?: string }) {
    return (
        <div className="pfc-state">
            <div className="pfs-empty">
                <span className="pfs-empty-icon">
                    <Icon name="lock" size={18} />
                </span>
                <h1 className="pfs-empty-title">Rolünüz bu sayfayı kapsamıyor</h1>
                <p className="pfs-empty-text">
                    Yalnız {permission} izni olan kişiler {what}. Bu izne ihtiyacınız varsa sitenin yöneticisine başvurun.
                </p>
                <div className="pfs-empty-action">
                    <LinkButton href="/admin" variant="outline" upper>
                        Ana sayfaya dön
                    </LinkButton>
                </div>
            </div>
        </div>
    );
}
