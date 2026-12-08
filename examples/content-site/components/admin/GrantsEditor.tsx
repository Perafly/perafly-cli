"use client";

/*
 * The grants of a role as a table: one row for every collection without a row of its own (`*`), then one row per
 * collection that either follows that row or has its own set of actions. Input names come from lib/admin/grants.ts,
 * which is also what reads the form back.
 */
import { useState } from "react";
import type { ContentAction, Grants } from "@perafly/site";
import { useFormAnswer } from "@/components/admin/ActionForm";
import { ACTIONS, ALL, MEDIA, grantInput } from "@/lib/admin/grants";

interface Props {
    grants: Grants | null;
    /** The collections this session can see: `{ name, label }` */
    collections: { name: string; label: string }[];
    disabled: boolean;
}

export function GrantsEditor({ grants, collections, disabled }: Props) {
    const answer = useFormAnswer();
    const typed = answer.values;
    /** A box: what was typed after an error, otherwise what the role has */
    const has = (row: string, action: ContentAction): boolean => (typed ? typed[grantInput(row, action)] === "on" : Boolean(grants?.content?.[row]?.includes(action)));
    const ownRow = (row: string): boolean => (typed ? typed[grantInput(row, "mode")] === "own" : Boolean(grants?.content && Object.prototype.hasOwnProperty.call(grants.content, row)));
    const media = typed?.media ?? grants?.media ?? "none";
    const users = typed ? typed.users === "on" : grants?.users === true;

    return (
        <div className="grants">
            <input type="hidden" name="rows" value={collections.map((collection) => collection.name).join(",")} />
            <div className="grants-scroll">
                <table className="grants-table">
                    <thead>
                        <tr>
                            <th scope="col">Collection</th>
                            <th scope="col">Rights</th>
                            {ACTIONS.map((action) => (
                                <th scope="col" key={action}>
                                    {action}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            <th scope="row">All collections</th>
                            <td className="muted">Unless a collection has its own row</td>
                            {ACTIONS.map((action) => (
                                <td key={action}>
                                    <label className="grant-box">
                                        <input type="checkbox" name={grantInput(ALL, action)} defaultChecked={has(ALL, action)} disabled={disabled} aria-label={`All collections: ${action}`} />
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
            <div className="grants-extra">
                <label className="field">
                    <span className="field-label">Media</span>
                    <select name="media" key={media} defaultValue={media} disabled={disabled}>
                        {MEDIA.map((level) => (
                            <option key={level} value={level}>
                                {level === "none" ? "No access" : level === "read" ? "Can see and download files" : "Can upload, move and delete files"}
                            </option>
                        ))}
                    </select>
                </label>
                <label className="check">
                    <input type="checkbox" name="users" defaultChecked={users} disabled={disabled} />
                    Manages users and roles
                </label>
            </div>
        </div>
    );
}

/*
 * The select keeps its own value (`defaultValue`), and the state only follows it to open and close the boxes. A
 * select that React controls would lose its place here: React resets a form after its action, and the reset puts a
 * controlled select back on its first option. The row's key (above) makes a new row when `own` changes.
 */
function Row({ collection, own, has, disabled }: { collection: { name: string; label: string }; own: boolean; has: (action: ContentAction) => boolean; disabled: boolean }) {
    const initial = own ? "own" : "inherit";
    const [mode, setMode] = useState(initial);
    return (
        <tr>
            <th scope="row">{collection.label}</th>
            <td>
                <select name={grantInput(collection.name, "mode")} defaultValue={initial} onChange={(event) => setMode(event.target.value)} disabled={disabled} aria-label={`${collection.label}: rights`}>
                    <option value="inherit">Same as all collections</option>
                    <option value="own">Its own rights</option>
                </select>
            </td>
            {ACTIONS.map((action) => (
                <td key={action}>
                    <label className="grant-box">
                        <input
                            type="checkbox"
                            name={grantInput(collection.name, action)}
                            defaultChecked={own && has(action)}
                            disabled={disabled || mode !== "own"}
                            aria-label={`${collection.label}: ${action}`}
                        />
                    </label>
                </td>
            ))}
        </tr>
    );
}
