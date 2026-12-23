/*
 * Uzantıların iki dilli metinleri (`{ tr, en }`): arayüzün dilindeki hâli. Uzantının simgesi panelin simge setinden bir
 * addır; tanınmıyorsa genel bir simge kullanılır (kartların kendi çizimleri ./Glyph.tsx'tedir).
 */
import type { Localized } from "@perafly/site";
import type { IconName } from "../../../editor/icons";
import { PATHS } from "../../../editor/iconPaths";
import { UI_LANG } from "../../../i18n";
import { localizedIn } from "./catalog";

export const localized = (value: Localized | null | undefined): string => localizedIn(value, UI_LANG);

export const extensionIcon = (name: string): IconName => (Object.prototype.hasOwnProperty.call(PATHS, name) ? (name as IconName) : "sparkle");
