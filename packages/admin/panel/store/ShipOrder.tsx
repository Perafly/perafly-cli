"use client";

/*
 * Siparişin "Kargoya ver"i (./OrderSummary.tsx): ödenmiş siparişte düğme, basınca küçük bir pencere. Pencerede kargo
 * şirketi, takip numarası, takip adresi (hepsi isteğe bağlı) ve "müşteriye e-posta gönder" (işaretli başlar). Gönderim
 * bir Server Action'dır (../../actions/actions.ts `fulfillOrder`); hata pencerede, formun başında ve alanın yanında
 * görünür (409 `store_order_state` dahil).
 *
 * Başarıda pencere kapanır, sayfa siparişin yeni hâliyle yeniden çizilir (durum "Kargoya verildi", düğme kalkar) ve
 * ileti kartta kalır. Bu bileşen siparişin her durumunda kartta durur: ileti, düğme kalktıktan sonra da görünsün diye.
 *
 * Pencere bir katmandır (gövdenin sonunda): kaydın formunun içinde değildir, iki form iç içe girmez. Gönder düğmesi
 * pencerenin alt satırındadır ve forma `form` özelliğiyle bağlanır.
 */
import { useCallback, useEffect, useState } from "react";
import { fulfillOrder } from "../../actions/actions";
import { Button, Modal, Notice } from "../../editor/shell/ui";
import { texts } from "../../i18n";
import { ActionForm, Input, SubmitButton, useFormAnswer } from "../components/ActionForm";

const T = texts({
    tr: {
        ship: "Kargoya ver",
        title: "Siparişi kargoya ver",
        text: "Sipariş kargoya verildi olarak işaretlenir. Takip bilgisi isteğe bağlıdır; yazarsanız müşteriye giden e-postada da yer alır.",
        carrier: "Kargo şirketi",
        trackingNumber: "Takip numarası",
        trackingUrl: "Takip adresi",
        notify: "Müşteriye e-posta gönder",
        cancel: "Vazgeç",
    },
    en: {
        ship: "Mark as shipped",
        title: "Mark order as shipped",
        text: "The order is marked as shipped. Tracking details are optional; if you add them, they're also in the email to the customer.",
        carrier: "Carrier",
        trackingNumber: "Tracking number",
        trackingUrl: "Tracking URL",
        notify: "Email the customer",
        cancel: "Cancel",
    },
});

const FORM = "order-ship";

/** Formun başarılı cevabı: pencere kapanır, ileti dışarıya taşınır */
function Done({ onDone }: { onDone: (notice: string) => void }) {
    const answer = useFormAnswer();
    useEffect(() => {
        if (answer.notice) onDone(answer.notice);
    }, [answer, onDone]);
    return null;
}

/** "Müşteriye e-posta gönder": işaretli başlar; hatadan sonra kişinin seçtiği kalır */
function NotifyBox() {
    const answer = useFormAnswer();
    return (
        <label className="pfc-check">
            <input type="checkbox" name="notify" defaultChecked={answer.values ? answer.values.notify === "on" : true} />
            <span className="pfc-check-label">{T.notify}</span>
        </label>
    );
}

export function ShipOrder({ order, ready }: { order: string; ready: boolean }) {
    const [open, setOpen] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const done = useCallback((text: string) => {
        setOpen(false);
        setNotice(text);
    }, []);

    // Pencere açıkken kalır: başarıda sayfanın yeni hâli (sipariş artık kargoda) formun cevabıyla aynı çizimde gelir;
    // pencere o çizimde kalkarsa cevabın iletisi okunmadan kaybolur
    if (!ready && !notice && !open) return null;
    return (
        <div className="pfo-ship">
            {notice ? (
                <Notice kind="ok" onClose={() => setNotice(null)}>
                    {notice}
                </Notice>
            ) : null}
            {ready ? (
                <div className="pfo-ship-action">
                    <Button
                        upper
                        onClick={() => {
                            setNotice(null);
                            setOpen(true);
                        }}
                    >
                        {T.ship}
                    </Button>
                </div>
            ) : null}
            {open ? (
                <Modal
                    title={T.title}
                    size="small"
                    onClose={() => setOpen(false)}
                    footer={
                        <>
                            <Button variant="outline" onClick={() => setOpen(false)}>
                                {T.cancel}
                            </Button>
                            <SubmitButton form={FORM} upper={false}>
                                {T.ship}
                            </SubmitButton>
                        </>
                    }
                >
                    <ActionForm id={FORM} action={fulfillOrder} className="pfo-ship-form">
                        <Done onDone={done} />
                        <input type="hidden" name="order" value={order} />
                        <p className="pfo-ship-text">{T.text}</p>
                        <Input label={T.carrier} name="carrier" maxLength={100} autoComplete="off" />
                        <Input label={T.trackingNumber} name="trackingNumber" maxLength={100} autoComplete="off" spellCheck={false} />
                        {/* Metin girdisi: adresi tarayıcı değil işlem denetler, ileti arayüzün dilinde olsun */}
                        <Input label={T.trackingUrl} name="trackingUrl" type="text" inputMode="url" maxLength={500} placeholder="https://" autoComplete="off" spellCheck={false} />
                        <NotifyBox />
                    </ActionForm>
                </Modal>
            ) : null}
        </div>
    );
}
