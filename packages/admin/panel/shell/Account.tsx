"use client";

/*
 * Kenar çubuğunun altındaki hesap dairesi: oturumdaki kişinin baş harfleri. Açılan kutuda adı ve rolü, "Hesabım"
 * (Ayarlar'daki profil ve parola sayfası) ve "Çıkış yap" durur. Çıkış bir formdur: var olan `signOut` işlemine gider,
 * oturumu API'de de bitirir.
 */
import { Link } from "../../editor/shell/Link";
import { useRef, useState } from "react";
import { signOut } from "../../actions/actions";
import { Icon } from "../../editor/icons";
import { Popover } from "../../editor/shell/ui";
import { texts } from "../../i18n";

const T = texts({
    tr: { account: "Hesap", accountOf: (name: string) => `Hesap: ${name}`, mine: "Hesabım", signOut: "Çıkış yap" },
    en: { account: "Account", accountOf: (name: string) => `Account: ${name}`, mine: "My account", signOut: "Sign out" },
});

export interface AccountUser {
    /** Adı; yoksa e-postası */
    name: string;
    initials: string;
    /** Rolün adı; yoksa boş */
    role: string;
}

export function Account({ user, onNavigate }: { user: AccountUser; onNavigate: () => void }) {
    const [open, setOpen] = useState(false);
    const anchor = useRef<HTMLButtonElement>(null);
    return (
        <>
            {/* Takımın simge düğmesi sınıfı: odak halkası ve basılı hâli ondan gelir; daireyi ./shell.css çizer */}
            <button
                ref={anchor}
                type="button"
                className="pfs-ibtn pfa-avatar"
                aria-label={T.accountOf(user.name)}
                aria-haspopup="dialog"
                aria-expanded={open}
                onClick={() => setOpen((value) => !value)}
            >
                <span aria-hidden="true">{user.initials}</span>
            </button>
            <Popover open={open} onClose={() => setOpen(false)} anchor={anchor} side="top" label={T.account} width={260}>
                <div className="pfa-account">
                    <p className="pfa-account-name">{user.name}</p>
                    {user.role ? <p className="pfa-account-role">{user.role}</p> : null}
                </div>
                <div className="pfa-account-actions">
                    <Link
                        href="/admin/settings/account"
                        className="pfs-menu-item pfa-account-link"
                        onClick={() => {
                            setOpen(false);
                            onNavigate();
                        }}
                    >
                        <Icon name="user" size={16} />
                        <span className="pfs-menu-label">{T.mine}</span>
                    </Link>
                    <form action={signOut}>
                        <button type="submit" className="pfs-menu-item">
                            <Icon name="exit" size={16} />
                            <span className="pfs-menu-label">{T.signOut}</span>
                        </button>
                    </form>
                </div>
            </Popover>
        </>
    );
}
