/* Blok kimlikleri: belgede benzersiz, kısa, adres ve öznitelik olarak yazılabilir. */

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

/** Belgede geçerli bir kimlik (`normalizeDoc` başka biçimdekini yeniden adlandırır) */
export const ID = /^[a-z0-9][a-z0-9_-]{2,23}$/;

/** Yeni bir kimlik: `b` ve dokuz rastgele karakter. Çakışma olasılığı bir belgenin ölçeğinde yok sayılır */
export const newId = (): string => {
  const bytes = new Uint8Array(9);
  globalThis.crypto.getRandomValues(bytes);
  let id = "b";
  for (const byte of bytes) id += ALPHABET[byte % ALPHABET.length];
  return id;
};
