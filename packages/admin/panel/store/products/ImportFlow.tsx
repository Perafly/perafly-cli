"use client";

/*
 * İçe aktarma ekranının akışı (../../../next/store/products/import.tsx): 1. dosya seçilir, 2. önizlenir (API `dryRun`:
 * hiçbir şey yazılmaz; kaç ürün ekleneceği, güncelleneceği, atlanacağı ve satır satır hatalar), 3. onaylanınca aktarılır.
 * Önizlenen dosyanın metni onay adımına gizli bir alanda taşınır (./importState.ts). Form JavaScript'siz de çalışır.
 */
import { useActionState, useId } from "react";
import { useFormStatus } from "react-dom";
import { importProducts } from "../../../actions/storeProducts";
import { Link } from "../../../editor/shell/Link";
import { Notice } from "../../../editor/shell/ui";
import { formatNumber, texts } from "../../../i18n";
import { ButtonFace, buttonClass } from "../../components/ActionForm";
import { STORE_HREF } from "../../shell/model";
import { IMPORT_START, type ImportReport, type ImportState } from "./importState";
// Kartın ve alanların görünüşü: bu sayfa onları kuran başka bir parçayı (düzenleyici penceresi) içermez
import "../../styles/record.css";
import "../../styles/fields.css";
import "./products.css";

const T = texts({
    tr: {
        steps: "Adımlar",
        upload: "Dosyayı seçin",
        preview: "Önizleyin",
        done: "Aktarın",
        file: "CSV dosyası",
        fileHelp: "En çok 1,5 MB ve 2.000 satır; her satır bir varyanttır. Sütunlar dışa aktarılan dosyanınkilerdir.",
        template: "Şablon olarak listeyi dışa aktar",
        mode: "Var olan ürünler",
        upsert: "Eşleşenleri güncelle, yenileri ekle",
        upsertHelp: "Bağlantı adı (slug) eşleşen ürün güncellenir; dosyadaki stok yalnız yeni ürünlere ve yeni varyantlara yazılır; var olan varyantın stoku değişmez.",
        create: "Yalnız yeni ürün ekle",
        createHelp: "Eşleşen satırlar atlanır.",
        check: "Dosyayı önizle",
        report: "Önizleme",
        reportDone: "Sonuç",
        rows: "Satır",
        created: "Eklenecek",
        updated: "Güncellenecek",
        skipped: "Atlanacak",
        createdDone: "Eklendi",
        updatedDone: "Güncellendi",
        skippedDone: "Atlandı",
        errors: (n: number) => `${formatNumber(n)} satırda sorun var`,
        errorsHelp: "Sorunlu satırlar aktarılmaz. Dosyayı düzeltip yeniden seçebilir ya da geri kalanını aktarabilirsiniz.",
        row: "Satır",
        field: "Sütun",
        message: "Sorun",
        more: (n: number) => `ve ${formatNumber(n)} sorun daha`,
        nothing: "Aktarılacak satır yok.",
        confirm: "Aktar",
        restart: "Başka dosya seç",
        fileName: (name: string) => `Dosya: ${name}`,
        products: "Ürünlere dön",
        finished: "Ürünler aktarıldı.",
    },
    en: {
        steps: "Steps",
        upload: "Choose a file",
        preview: "Preview",
        done: "Import",
        file: "CSV file",
        fileHelp: "At most 1.5 MB and 2,000 rows; each row is a variant. The columns are those of the exported file.",
        template: "Export the list as a template",
        mode: "Existing products",
        upsert: "Update matches, add new ones",
        upsertHelp: "A product whose URL handle (slug) matches is updated; stock in the file is written only to new products and new variants; existing variants keep their stock.",
        create: "Only add new products",
        createHelp: "Matching rows are skipped.",
        check: "Preview the file",
        report: "Preview",
        reportDone: "Result",
        rows: "Rows",
        created: "To add",
        updated: "To update",
        skipped: "To skip",
        createdDone: "Added",
        updatedDone: "Updated",
        skippedDone: "Skipped",
        errors: (n: number) => (n === 1 ? "1 row has a problem" : `${formatNumber(n)} rows have problems`),
        errorsHelp: "Rows with problems aren't imported. Fix the file and choose it again, or import the rest.",
        row: "Row",
        field: "Column",
        message: "Problem",
        more: (n: number) => `and ${formatNumber(n)} more`,
        nothing: "There are no rows to import.",
        confirm: "Import",
        restart: "Choose another file",
        fileName: (name: string) => `File: ${name}`,
        products: "Back to products",
        finished: "Products imported.",
    },
});

/** Gösterilen en çok hata satırı */
const SHOWN_ERRORS = 50;

function Submit({ name, value, outline, children }: { name: string; value: string; outline?: boolean; children: string }) {
    const { pending, data } = useFormStatus();
    const mine = pending && data?.get(name) === value;
    return (
        <button type="submit" name={name} value={value} className={buttonClass({ variant: outline ? "outline" : "dark", upper: false })} disabled={pending} aria-busy={mine || undefined}>
            <ButtonFace busy={mine}>{children}</ButtonFace>
        </button>
    );
}

function Report({ report, done }: { report: ImportReport; done: boolean }) {
    const errors = report.errors.slice(0, SHOWN_ERRORS);
    return (
        <section className="pfp-stack" aria-labelledby="pfp-import-report">
            <h2 className="pfc-card-title" id="pfp-import-report">
                {done ? T.reportDone : T.report}
            </h2>
            <ul className="pfk-stats">
                {(
                    [
                        [T.rows, report.rows],
                        [done ? T.createdDone : T.created, report.created],
                        [done ? T.updatedDone : T.updated, report.updated],
                        [done ? T.skippedDone : T.skipped, report.skipped],
                    ] as const
                ).map(([label, value]) => (
                    <li key={label} className="pfk-stat">
                        <span className="pfk-stat-label">{label}</span>
                        <span className="pfk-stat-value">{formatNumber(value)}</span>
                    </li>
                ))}
            </ul>
            {report.errors.length ? (
                <div className="pfp-stack">
                    <p className="pfc-label">{T.errors(report.errors.length)}</p>
                    <p className="pfc-help">{T.errorsHelp}</p>
                    <div className="pfp-variants-wrap" role="region" aria-label={T.errors(report.errors.length)} tabIndex={0}>
                        <table className="pfp-errors">
                            <thead>
                                <tr>
                                    <th scope="col">{T.row}</th>
                                    <th scope="col">{T.field}</th>
                                    <th scope="col">{T.message}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {errors.map((error, index) => (
                                    <tr key={`${error.row}:${error.field}:${index}`}>
                                        <td>{formatNumber(error.row)}</td>
                                        <td>{error.field}</td>
                                        <td>{error.message}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {report.errors.length > SHOWN_ERRORS ? <p className="pfp-hint">{T.more(report.errors.length - SHOWN_ERRORS)}</p> : null}
                </div>
            ) : null}
        </section>
    );
}

export function ImportFlow() {
    const [state, action] = useActionState<ImportState, FormData>(importProducts, IMPORT_START);
    const fileId = useId();
    const step = state.step;
    const mode = state.mode ?? "upsert";
    const steps = [
        { key: "upload", label: T.upload },
        { key: "preview", label: T.preview },
        { key: "done", label: T.done },
    ] as const;
    const importable = state.report ? state.report.created + state.report.updated : 0;
    return (
        <div className="pfp-import">
            <ol className="pfp-steps" aria-label={T.steps}>
                {steps.map((item) => (
                    <li key={item.key} aria-current={item.key === step ? "step" : undefined}>
                        {item.label}
                    </li>
                ))}
            </ol>
            <div aria-live="polite">
                {state.error ? <Notice kind="error">{state.error}</Notice> : null}
                {step === "done" ? <Notice kind="ok">{T.finished}</Notice> : null}
            </div>
            <form action={action} className="pfc-card pfp-stack" encType="multipart/form-data">
                <div className="pfc-card-body pfp-stack">
                    {step === "upload" ? (
                        <>
                            <div className="pfc-field">
                                <label className="pfc-label" htmlFor={fileId}>
                                    {T.file}
                                </label>
                                <input id={fileId} className="pfp-file" type="file" name="file" accept=".csv,text/csv" required aria-describedby={`${fileId}-help`} />
                                <span className="pfc-help" id={`${fileId}-help`}>
                                    {T.fileHelp}{" "}
                                    <a className="pfs-link" href={STORE_HREF.exportProducts} download>
                                        {T.template}
                                    </a>
                                </span>
                            </div>
                            <fieldset className="pfp-stack">
                                <legend className="pfc-label">{T.mode}</legend>
                                <label className="pfk-option">
                                    <input type="radio" name="mode" value="upsert" defaultChecked={mode === "upsert"} />
                                    <span>
                                        {T.upsert}
                                        <span className="pfp-sub"> · {T.upsertHelp}</span>
                                    </span>
                                </label>
                                <label className="pfk-option">
                                    <input type="radio" name="mode" value="create" defaultChecked={mode === "create"} />
                                    <span>
                                        {T.create}
                                        <span className="pfp-sub"> · {T.createHelp}</span>
                                    </span>
                                </label>
                            </fieldset>
                            <div className="pfp-actions-row">
                                <Submit name="step" value="preview">
                                    {T.check}
                                </Submit>
                            </div>
                        </>
                    ) : (
                        <>
                            {state.fileName ? <p className="pfp-hint">{T.fileName(state.fileName)}</p> : null}
                            {state.report ? <Report report={state.report} done={step === "done"} /> : null}
                            <input type="hidden" name="mode" value={mode} />
                            {step === "preview" ? (
                                <>
                                    <input type="hidden" name="csv" value={state.csv ?? ""} />
                                    <input type="hidden" name="fileName" value={state.fileName ?? ""} />
                                    {importable ? null : <p className="pfp-hint">{T.nothing}</p>}
                                </>
                            ) : null}
                            <div className="pfp-actions-row">
                                {step === "preview" && importable ? (
                                    <Submit name="step" value="confirm">
                                        {T.confirm}
                                    </Submit>
                                ) : null}
                                <Submit name="step" value="restart" outline>
                                    {T.restart}
                                </Submit>
                                {step === "done" ? (
                                    <Link className={buttonClass({ variant: "outline", upper: false })} href={STORE_HREF.products}>
                                        {T.products}
                                    </Link>
                                ) : null}
                            </div>
                        </>
                    )}
                </div>
            </form>
        </div>
    );
}
