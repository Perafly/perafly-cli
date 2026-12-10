"use client";

/*
 * Onay isteyen gönder düğmeleri: geri alınamayan işler (silme) için. Kişi vazgeçerse form gönderilmez. Formun işlemi
 * sürerken meşgul görünürler (ActionForm.tsx `SubmitButton` gibi); formun dışında duran düğme formun `id`'sini `form`
 * ile verir. JavaScript yüklenmeden onay sorulmaz: düğme düz bir gönder düğmesidir.
 */
import type { ButtonHTMLAttributes, ComponentProps, MouseEvent } from "react";
import type { IconName } from "../../editor/icons";
import { IconButton } from "../../editor/shell/ui";
import { ButtonFace, buttonClass, useSubmitting, type ButtonLook } from "./ActionForm";

const confirmed = (message: string) => (event: MouseEvent<HTMLButtonElement>) => {
    if (!window.confirm(message)) event.preventDefault();
};

/** Yazılı düğme. Görünüş takımın kırmızı yazılı, büyük harfli düğmesidir; `variant`, `solid`… değiştirir, `className` yerine geçer */
export function ConfirmSubmit({ message, children, className, variant = "danger", upper, size, solid, ...rest }: { message: string } & ButtonLook & ComponentProps<"button">) {
    const pending = useSubmitting(rest.form);
    return (
        <button type="submit" className={className ?? buttonClass({ variant, upper, size, solid })} disabled={pending} aria-busy={pending || undefined} onClick={confirmed(message)} {...rest}>
            <ButtonFace busy={pending}>{children}</ButtonFace>
        </button>
    );
}

/** Kare simge düğmesi (kayıt düzenleyicisinin baş satırındaki "Sil"); adı `label`, ipucunda da görünür */
export function ConfirmIconSubmit({
    message,
    icon,
    label,
    tone = "danger",
    ...rest
}: { message: string; icon: IconName; label: string; tone?: "default" | "danger" } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "children" | "aria-label" | "onClick">) {
    const pending = useSubmitting(rest.form);
    return <IconButton type="submit" icon={icon} label={label} tone={tone} disabled={pending} aria-busy={pending || undefined} onClick={confirmed(message)} {...rest} />;
}
