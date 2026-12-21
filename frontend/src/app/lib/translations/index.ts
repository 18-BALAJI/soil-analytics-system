import { EN_UI, type UiKey, type UiLocale } from "./en";
import { HI_UI, MR_UI, GU_UI, PA_UI, UR_UI } from "./indicNorth";
import { KN_UI, TE_UI, TA_UI, ML_UI } from "./indicSouth";
import { BN_UI, OR_UI, AS_UI } from "./indicEast";
import { ES_UI, FR_UI, AR_UI } from "./global";
import { OVERLAY_EN, type OverlayKey, type OverlayLocale } from "./overlayKeys";
import { OVERLAY_HI, OVERLAY_MR } from "./overlayHiMr";
import { OVERLAY_KN, OVERLAY_TE } from "./overlayKnTe";
import { OVERLAY_TA, OVERLAY_ML } from "./overlayTaMl";
import { OVERLAY_GU, OVERLAY_PA, OVERLAY_UR } from "./overlayGuPaUr";
import { OVERLAY_BN, OVERLAY_OR, OVERLAY_AS } from "./overlayBnOrAs";
import { OVERLAY_ES, OVERLAY_FR, OVERLAY_AR } from "./overlayEsFrAr";

export type SupportedLocaleCode =
  | "en"
  | "hi"
  | "kn"
  | "te"
  | "ta"
  | "ml"
  | "mr"
  | "gu"
  | "bn"
  | "pa"
  | "or"
  | "as"
  | "ur"
  | "es"
  | "fr"
  | "ar";

export const OVERLAY_LOCALES: Record<SupportedLocaleCode, OverlayLocale> = {
  en: OVERLAY_EN,
  hi: OVERLAY_HI,
  kn: OVERLAY_KN,
  te: OVERLAY_TE,
  ta: OVERLAY_TA,
  ml: OVERLAY_ML,
  mr: OVERLAY_MR,
  gu: OVERLAY_GU,
  bn: OVERLAY_BN,
  pa: OVERLAY_PA,
  or: OVERLAY_OR,
  as: OVERLAY_AS,
  ur: OVERLAY_UR,
  es: OVERLAY_ES,
  fr: OVERLAY_FR,
  ar: OVERLAY_AR,
};

export const UI_LOCALES: Record<SupportedLocaleCode, UiLocale> = {
  en: EN_UI,
  hi: HI_UI,
  kn: KN_UI,
  te: TE_UI,
  ta: TA_UI,
  ml: ML_UI,
  mr: MR_UI,
  gu: GU_UI,
  bn: BN_UI,
  pa: PA_UI,
  or: OR_UI,
  as: AS_UI,
  ur: UR_UI,
  es: ES_UI,
  fr: FR_UI,
  ar: AR_UI,
};

const OVERLAY_LOWER_TO_KEY: Record<string, OverlayKey> = (() => {
  const map: Record<string, OverlayKey> = {};
  (Object.keys(OVERLAY_EN) as OverlayKey[]).forEach((k) => {
    map[k.toLowerCase()] = k;
  });
  return map;
})();

const LOWER_TO_KEY: Record<string, UiKey> = (() => {
  const map: Record<string, UiKey> = {};
  (Object.keys(EN_UI) as UiKey[]).forEach((k) => {
    map[k.toLowerCase()] = k;
  });
  return map;
})();

export function lookupUiTranslation(
  lang: SupportedLocaleCode,
  text: string,
): string {
  const overlay = OVERLAY_LOCALES[lang] || OVERLAY_EN;
  if (text in overlay) {
    return overlay[text as OverlayKey];
  }
  const normalized = text.trim().toLowerCase();
  const overlayKey = OVERLAY_LOWER_TO_KEY[normalized];
  if (overlayKey) {
    return overlay[overlayKey];
  }

  const dict = UI_LOCALES[lang] || EN_UI;
  if (text in dict) {
    return dict[text as UiKey];
  }
  const matchedKey = LOWER_TO_KEY[normalized];
  if (matchedKey) {
    return dict[matchedKey];
  }
  return text;
}

export function formatUiTranslation(
  lang: SupportedLocaleCode,
  template: string,
  vars?: Record<string, string | number>,
): string {
  const localized = lookupUiTranslation(lang, template);
  if (!vars) return localized;
  return localized.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key) => {
    const val = vars[key];
    return val !== undefined ? String(val) : match;
  });
}

/**
 * Translates common backend/dynamic agronomic & ML status phrases,
 * preserving numbers or units while mapping known enum/status tokens.
 */
export function translateDynamicTerm(
  lang: SupportedLocaleCode,
  raw?: string | null,
): string {
  if (!raw) return "";
  if (lang === "en") {
    const directEn = lookupUiTranslation("en", raw.trim());
    return directEn !== raw.trim() ? directEn : raw;
  }

  const direct = lookupUiTranslation(lang, raw);
  if (direct !== raw) return direct;

  const trimmed = raw.trim();
  const trimmedMatch = lookupUiTranslation(lang, trimmed);
  if (trimmedMatch !== trimmed) return trimmedMatch;

  // Handle "pH Status" suffixes like "Optimal · 7.0" or multi-part labels
  for (const sep of [" · ", " / ", " - ", ": "]) {
    if (trimmed.includes(sep)) {
      const parts = trimmed.split(sep).map((part) => lookupUiTranslation(lang, part.trim()));
      const joined = parts.join(sep);
      if (joined !== trimmed) return joined;
    }
  }
  return raw;
}
