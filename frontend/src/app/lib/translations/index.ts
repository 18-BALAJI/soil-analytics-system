import { EN_UI, type UiKey, type UiLocale } from "./en";
import { HI_UI, MR_UI, GU_UI, PA_UI, UR_UI } from "./indicNorth";
import { KN_UI, TE_UI, TA_UI, ML_UI } from "./indicSouth";
import { BN_UI, OR_UI, AS_UI } from "./indicEast";
import { ES_UI, FR_UI, AR_UI } from "./global";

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
  const dict = UI_LOCALES[lang] || EN_UI;
  if (text in dict) {
    return dict[text as UiKey];
  }
  const normalized = text.trim().toLowerCase();
  const matchedKey = LOWER_TO_KEY[normalized];
  if (matchedKey) {
    return dict[matchedKey];
  }
  return text;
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
  if (lang === "en") return raw;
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
