/* Bir formun Server Action'ının verdiği cevap. components/admin/ActionForm.tsx gösterir. */

export interface FormState {
    /** Formun üstünde ve (adı verildiyse) `field` alanının yanında gösterilir */
    error?: string;
    /** Hatanın ait olduğu form alanı */
    field?: string;
    /** Hatanın alan içindeki tam yolu (`faq[2].answer`): liste düzenleyicisi hangi satır olduğunu buradan bilir */
    path?: string;
    /** O alanın insanlar için adı: uzun formlarda mesaj hangi alan olduğunu söylesin diye */
    fieldLabel?: string;
    /** Başarı mesajı */
    notice?: string;
    /** Kişinin yazdıkları: hatadan sonra form onları yeniden gösterir. Parola ya da belirteç hiçbir zaman buraya girmez */
    values?: Record<string, string>;
    /**
     * Bir kez gösterilen sır (uzantının imza sırrı; ../../actions/storeExtensions.ts). Yalnız o cevapta durur: `values`'a,
     * adrese ya da kayda yazılmaz; bir sonraki cevapla kaybolur
     */
    secret?: string;
}

export const IDLE: FormState = {};
