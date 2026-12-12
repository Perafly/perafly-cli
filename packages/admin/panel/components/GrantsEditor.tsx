"use client";

/*
 * Bir rolün izinleri: içerikler × işlemler ızgarası. Önce kendi satırı olmayan her içerik için bir satır (`*`), sonra her
 * içerik için o satıra uyan ("Tüm içeriklerle aynı") ya da kendi izinleri olan bir satır; altında medya erişimi,
 * kullanıcıları yönetme ve ölçümü görme izni, açıklamalı satırlar olarak. Kutular gerçek onay kutularıdır: form JavaScript olmadan da
 * gönderilir. Girdi adları ../lib/grants.ts'ten gelir; formu geri okuyan da odur.
 */
import { useId, useRef, useState } from "react";
import type { ContentAction, Grants, MediaAccess } from "@perafly/site";
import { Icon } from "../../editor/icons";
import { lower, texts } from "../../i18n";
import { useFormAnswer } from "./ActionForm";
import { useSignalChange } from "./changes";
import { ACTIONS, ALL, MEDIA, grantInput } from "../lib/grants";
import "../styles/settings.css";

const T = texts({
    tr: {
        /** İzinlerin ekrandaki adları; formun değerleri (`read`, `create`…) değişmez */
        actions: { read: "Oku", create: "Ekle", update: "Düzenle", delete: "Sil", publish: "Yayınla" } as Record<ContentAction, string>,
        media: { none: "Yok", read: "Görüntüle: dosyaları görür ve indirir", write: "Yükle: dosya yükler, taşır ve siler" } as Record<MediaAccess, string>,
        contentTitle: "İçerik izinleri",
        content: "İçerik",
        permissions: "İzinler",
        all: "Tüm içerikler",
        allNote: "Kendi satırı olmayan her içerik",
        otherTitle: "Diğer izinler",
        mediaTitle: "Medya",
        mediaText: "Sitenin dosyaları: görseller ve belgeler.",
        usersTitle: "Kullanıcıları ve rolleri yönetir",
        usersText: "Kişi davet eder, rollerini değiştirir, rolleri düzenler. Kimse kendi rolünden fazlasını veremez.",
        analyticsTitle: "Ölçümü görür",
        analyticsText: "Sitenin trafik özetini okur: sayfa görüntülemeleri, ziyaretçiler, en çok bakılan sayfalar.",
        rowPermissions: (label: string) => `${label}: izinler`,
        inherit: "Tüm içeriklerle aynı",
        own: "Kendi izinleri",
    },
    en: {
        actions: { read: "Read", create: "Create", update: "Edit", delete: "Delete", publish: "Publish" },
        media: { none: "None", read: "View: sees and downloads files", write: "Upload: uploads, moves and deletes files" },
        contentTitle: "Content permissions",
        content: "Content",
        permissions: "Permissions",
        all: "All content",
        allNote: "Any content without its own row",
        otherTitle: "Other permissions",
        mediaTitle: "Media",
        mediaText: "The site's files: images and documents.",
        usersTitle: "Manages users and roles",
        usersText: "Invites people, changes their roles and edits roles. No one can grant more than their own role has.",
        analyticsTitle: "Views analytics",
        analyticsText: "Reads the site's traffic summary: page views, visitors and top pages.",
        rowPermissions: (label: string) => `${label}: permissions`,
        inherit: "Same as all content",
        own: "Its own permissions",
    },
});

const ACTION_LABEL = T.actions;
const MEDIA_LABEL = T.media;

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
    // Bu izinden önce kaydedilmiş rolde alan yoktur: kapalı sayılır
    const analytics = typed ? typed.analytics === "on" : grants?.analytics === true;
    const id = useId();

    return (
        <div className="pft-perms">
            <input type="hidden" name="rows" value={collections.map((collection) => collection.name).join(",")} />
            <h3 className="pft-label">{T.contentTitle}</h3>
            <div className="pft-perms-scroll">
                <table className="pft-perms-table">
                    <thead>
                        <tr>
                            <th scope="col">{T.content}</th>
                            <th scope="col" className="pft-perms-mode">
                                {T.permissions}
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
                            <th scope="row">{T.all}</th>
                            <td className="pft-perms-note">{T.allNote}</td>
                            {ACTIONS.map((action) => (
                                <td key={action} className="pft-perms-act">
                                    <label className="pft-check">
                                        <input type="checkbox" name={grantInput(ALL, action)} defaultChecked={has(ALL, action)} disabled={disabled} aria-label={`${T.all}: ${lower(ACTION_LABEL[action])}`} />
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
            <h3 className="pft-label">{T.otherTitle}</h3>
            <div className="pft-rows">
                <div className="pft-row">
                    <div className="pft-row-main">
                        <label className="pft-row-title" htmlFor={`${id}-media`}>
                            {T.mediaTitle}
                        </label>
                        <p className="pft-row-text" id={`${id}-media-text`}>
                            {T.mediaText}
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
                            {T.usersTitle}
                        </label>
                        <p className="pft-row-text" id={`${id}-users-text`}>
                            {T.usersText}
                        </p>
                    </div>
                    <div className="pft-row-side">
                        <label className="pft-check">
                            <input type="checkbox" id={`${id}-users`} name="users" defaultChecked={users} disabled={disabled} aria-describedby={`${id}-users-text`} />
                        </label>
                    </div>
                </div>
                <div className="pft-row">
                    <div className="pft-row-main">
                        <label className="pft-row-title" htmlFor={`${id}-analytics`}>
                            {T.analyticsTitle}
                        </label>
                        <p className="pft-row-text" id={`${id}-analytics-text`}>
                            {T.analyticsText}
                        </p>
                    </div>
                    <div className="pft-row-side">
                        <label className="pft-check">
                            <input type="checkbox" id={`${id}-analytics`} name="analytics" defaultChecked={analytics} disabled={disabled} aria-describedby={`${id}-analytics-text`} />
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
    const select = useRef<HTMLSelectElement>(null);
    // Kutular durumla açılıp kapanır: kapanan kutu gönderilmez, formun değişiklik izlemesi bunu çizimden sonra öğrenir
    useSignalChange(select, mode);
    return (
        <tr>
            <th scope="row">{collection.label}</th>
            <td className="pft-perms-mode">
                <span className="pfs-select-wrap is-block">
                    <select ref={select} className="pfs-select" name={grantInput(collection.name, "mode")} defaultValue={initial} onChange={(event) => setMode(event.target.value)} disabled={disabled} aria-label={T.rowPermissions(collection.label)}>
                        <option value="inherit">{T.inherit}</option>
                        <option value="own">{T.own}</option>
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
                            aria-label={`${collection.label}: ${lower(ACTION_LABEL[action])}`}
                        />
                    </label>
                </td>
            ))}
        </tr>
    );
}
