"use client";

/*
 * Bir rolün izinleri: içerikler × işlemler ızgarası. Önce kendi satırı olmayan her içerik için bir satır (`*`), sonra her
 * içerik için o satıra uyan ("Tüm içeriklerle aynı") ya da kendi izinleri olan bir satır; altında medya erişimi ve
 * kullanıcıları yönetme izni, açıklamalı satırlar olarak. Kutular gerçek onay kutularıdır: form JavaScript olmadan da
 * gönderilir. Girdi adları ../lib/grants.ts'ten gelir; formu geri okuyan da odur.
 */
import { useId, useState } from "react";
import type { ContentAction, Grants, MediaAccess } from "@perafly/site";
import { Icon } from "../../editor/icons";
import { useFormAnswer } from "./ActionForm";
import { ACTIONS, ALL, MEDIA, grantInput } from "../lib/grants";
import "../styles/settings.css";

/** İzinlerin ekrandaki adları; formun değerleri (`read`, `create`…) değişmez */
const ACTION_LABEL: Record<ContentAction, string> = { read: "Oku", create: "Ekle", update: "Düzenle", delete: "Sil", publish: "Yayınla" };
const MEDIA_LABEL: Record<MediaAccess, string> = { none: "Yok", read: "Görüntüle: dosyaları görür ve indirir", write: "Yükle: dosya yükler, taşır ve siler" };

interface Props {
    grants: Grants | null;
    /** Bu oturumun görebildiği içerikler: `{ name, label }` */
    collections: { name: string; label: string }[];
    disabled: boolean;
}

export function GrantsEditor({ grants, collections, disabled }: Props) {
    const answer = useFormAnswer();
    const typed = answer.values;
    /** Bir kutu: hatadan sonra yazılan, yoksa rolün sahip olduğu */
    const has = (row: string, action: ContentAction): boolean => (typed ? typed[grantInput(row, action)] === "on" : Boolean(grants?.content?.[row]?.includes(action)));
    const ownRow = (row: string): boolean => (typed ? typed[grantInput(row, "mode")] === "own" : Boolean(grants?.content && Object.prototype.hasOwnProperty.call(grants.content, row)));
    const media = typed?.media ?? grants?.media ?? "none";
    const users = typed ? typed.users === "on" : grants?.users === true;
    const id = useId();

    return (
        <div className="pft-perms">
            <input type="hidden" name="rows" value={collections.map((collection) => collection.name).join(",")} />
            <h3 className="pft-label">İçerik izinleri</h3>
            <div className="pft-perms-scroll">
                <table className="pft-perms-table">
                    <thead>
                        <tr>
                            <th scope="col">İçerik</th>
                            <th scope="col" className="pft-perms-mode">
                                İzinler
                            </th>
                            {ACTIONS.map((action) => (
                                <th scope="col" key={action} className="pft-perms-act">
                                    {ACTION_LABEL[action]}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            <th scope="row">Tüm içerikler</th>
                            <td className="pft-perms-note">Kendi satırı olmayan her içerik</td>
                            {ACTIONS.map((action) => (
                                <td key={action} className="pft-perms-act">
                                    <label className="pft-check">
                                        <input type="checkbox" name={grantInput(ALL, action)} defaultChecked={has(ALL, action)} disabled={disabled} aria-label={`Tüm içerikler: ${ACTION_LABEL[action].toLocaleLowerCase("tr")}`} />
                                    </label>
                                </td>
                            ))}
                        </tr>
                        {collections.map((collection) => (
                            <Row key={`${collection.name}-${ownRow(collection.name)}`} collection={collection} own={ownRow(collection.name)} has={(action) => has(collection.name, action)} disabled={disabled} />
                        ))}
                    </tbody>
                </table>
            </div>
            <h3 className="pft-label">Diğer izinler</h3>
            <div className="pft-rows">
                <div className="pft-row">
                    <div className="pft-row-main">
                        <label className="pft-row-title" htmlFor={`${id}-media`}>
                            Medya
                        </label>
                        <p className="pft-row-text" id={`${id}-media-text`}>
                            Sitenin dosyaları: görseller ve belgeler.
                        </p>
                    </div>
                    <div className="pft-row-side">
                        <span className="pfs-select-wrap">
                            <select id={`${id}-media`} className="pfs-select" name="media" key={media} defaultValue={media} disabled={disabled} aria-describedby={`${id}-media-text`}>
                                {MEDIA.map((level) => (
                                    <option key={level} value={level}>
                                        {MEDIA_LABEL[level]}
                                    </option>
                                ))}
                            </select>
                            <Icon name="chevronDown" size={14} />
                        </span>
                    </div>
                </div>
                <div className="pft-row">
                    <div className="pft-row-main">
                        <label className="pft-row-title" htmlFor={`${id}-users`}>
                            Kullanıcıları ve rolleri yönetir
                        </label>
                        <p className="pft-row-text" id={`${id}-users-text`}>
                            Kişi davet eder, rollerini değiştirir, rolleri düzenler. Kimse kendi rolünden fazlasını veremez.
                        </p>
                    </div>
                    <div className="pft-row-side">
                        <label className="pft-check">
                            <input type="checkbox" id={`${id}-users`} name="users" defaultChecked={users} disabled={disabled} aria-describedby={`${id}-users-text`} />
                        </label>
                    </div>
                </div>
            </div>
        </div>
    );
}

/*
 * Seçim kutusu kendi değerini tutar (`defaultValue`); durum yalnız kutuları açıp kapamak için onu izler. React'in
 * denetlediği bir select burada yerini kaybederdi: React işlemden sonra formu sıfırlar ve sıfırlama denetimli bir
 * select'i ilk seçeneğine döndürür. Satırın anahtarı (yukarıda) `own` değişince yeni bir satır kurar.
 */
function Row({ collection, own, has, disabled }: { collection: { name: string; label: string }; own: boolean; has: (action: ContentAction) => boolean; disabled: boolean }) {
    const initial = own ? "own" : "inherit";
    const [mode, setMode] = useState(initial);
    return (
        <tr>
            <th scope="row">{collection.label}</th>
            <td className="pft-perms-mode">
                <span className="pfs-select-wrap is-block">
                    <select className="pfs-select" name={grantInput(collection.name, "mode")} defaultValue={initial} onChange={(event) => setMode(event.target.value)} disabled={disabled} aria-label={`${collection.label}: izinler`}>
                        <option value="inherit">Tüm içeriklerle aynı</option>
                        <option value="own">Kendi izinleri</option>
                    </select>
                    <Icon name="chevronDown" size={14} />
                </span>
            </td>
            {ACTIONS.map((action) => (
                <td key={action} className="pft-perms-act">
                    <label className="pft-check">
                        <input
                            type="checkbox"
                            name={grantInput(collection.name, action)}
                            defaultChecked={own && has(action)}
                            disabled={disabled || mode !== "own"}
                            aria-label={`${collection.label}: ${ACTION_LABEL[action].toLocaleLowerCase("tr")}`}
                        />
                    </label>
                </td>
            ))}
        </tr>
    );
}
