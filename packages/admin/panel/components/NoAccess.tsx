import { Icon } from "../../editor/icons";
import { LinkButton } from "../../editor/shell/ui";
import { texts } from "../../i18n";
import "../styles/fields.css";

const T = texts({
    tr: {
        title: "Rolünüz bu sayfayı kapsamıyor",
        text: (permission: string, what: string) => `Yalnız ${permission} izni olan kişiler ${what}. Bu izne ihtiyacınız varsa sitenin yöneticisine başvurun.`,
        users: "kullanıcıları ve rolleri yönetme",
        home: "Ana sayfaya dön",
    },
    en: {
        title: "Your role doesn't cover this page",
        text: (permission: string, what: string) => `Only people with permission to ${permission} can ${what}. If you need this permission, contact the site's administrator.`,
        users: "manage users and roles",
        home: "Back to home",
    },
});

/*
 * Giriş yapanın rolünün açmadığı sayfa için. API çağrıları zaten reddederdi; bu sayfa bunu nazikçe söyler. Görünüş
 * arayüz takımının boş durumudur (`Empty`); başlık, sayfanın başlığı olduğu için `h1`'dir.
 *
 * Metin: "Yalnız ‹permission› izni olan kişiler ‹what›." (İngilizcede "Only people with permission to ‹permission› can
 * ‹what›."): iki parça da arayüzün dilinde verilir. `permission` verilmezse kullanıcı ve rol yönetimidir.
 */
export function NoAccess({ what, permission = T.users }: { what: string; permission?: string }) {
    return (
        <div className="pfc-state">
            <div className="pfs-empty">
                <span className="pfs-empty-icon">
                    <Icon name="lock" size={18} />
                </span>
                <h1 className="pfs-empty-title">{T.title}</h1>
                <p className="pfs-empty-text">{T.text(permission, what)}</p>
                <div className="pfs-empty-action">
                    <LinkButton href="/admin" variant="outline" upper>
                        {T.home}
                    </LinkButton>
                </div>
            </div>
        </div>
    );
}
