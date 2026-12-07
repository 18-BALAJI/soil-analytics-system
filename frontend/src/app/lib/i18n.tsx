"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type AppLanguage = "en" | "hi" | "kn";

export const LANGUAGE_LABELS: Record<AppLanguage, string> = {
  en: "EN",
  hi: "हिं",
  kn: "ಕ",
};

export const LANGUAGE_NAMES: Record<AppLanguage, string> = {
  en: "English",
  hi: "हिन्दी",
  kn: "ಕನ್ನಡ",
};

const DICTIONARY: Record<AppLanguage, Record<string, string>> = {
  en: {
    nav_dashboard: "Dashboard Overview",
    nav_analysis: "AI Soil Analysis",
    nav_records: "Soil Test Records",
    nav_images: "Soil Vision Gallery",
    nav_settings: "System Settings",
    nav_admin: "User Management",
    new_assessment: "New Assessment",
    dash_heading: "Soil Health Command Center",
    dash_sub: "Real-time telemetry and agronomical diagnostic benchmarks across surveyed fields.",
    degradation_title: "Long-Term Soil Degradation Trend",
    degradation_sub: "Multi-sample linear regression & Soil Degradation Risk Index",
    listen_advisory: "Listen to Advisory",
    speaking: "Speaking...",
    stop_audio: "Stop Audio",
    download_pdf: "Download PDF Report",
    sample_id: "Sample ID",
    farm_field: "Farm / Field Name",
    nitrogen: "Nitrogen (N)",
    phosphorus: "Phosphorus (P)",
    potassium: "Potassium (K)",
    soil_ph: "Soil pH (0 – 14)",
    organic_matter: "Organic Matter (%)",
    moisture: "Moisture Content (%)",
    save_assessment: "Save Soil Assessment & Generate Advisory",
    saliency_heatmap: "Texture & Humus Heatmap",
  },
  hi: {
    nav_dashboard: "डैशबोर्ड सारांश",
    nav_analysis: "एआई मिट्टी विश्लेषण",
    nav_records: "मिट्टी जांच रिकॉर्ड",
    nav_images: "मिट्टी चित्र गैलरी",
    nav_settings: "सिस्टम सेटिंग्स",
    nav_admin: "उपयोगकर्ता प्रबंधन",
    new_assessment: "नई जांच",
    dash_heading: "मृदा स्वास्थ्य नियंत्रण केंद्र",
    dash_sub: "खेतों के मिट्टी परीक्षण, पोषक तत्व और उर्वरक सलाह का लाइव विश्लेषण।",
    degradation_title: "दीर्घकालिक मृदा क्षरण प्रवृत्ति",
    degradation_sub: "बहु-नमूना प्रतिगमन विश्लेषण और मृदा क्षरण जोखिम सूचकांक",
    listen_advisory: "सलाह सुनें (हिन्दी)",
    speaking: "सुनाया जा रहा है...",
    stop_audio: "रोकें",
    download_pdf: "पीडीएफ रिपोर्ट डाउनलोड करें",
    sample_id: "नमूना आईडी",
    farm_field: "खेत / भूखंड का नाम",
    nitrogen: "नाइट्रोजन (N)",
    phosphorus: "फॉस्फोरस (P)",
    potassium: "पोटाश (K)",
    soil_ph: "मिट्टी का पीएच (0 – 14)",
    organic_matter: "जैविक पदार्थ (%)",
    moisture: "नमी की मात्रा (%)",
    save_assessment: "मिट्टी जांच सहेजें और सलाह प्राप्त करें",
    saliency_heatmap: "बनावट और ह्यूमस हीटमैप",
  },
  kn: {
    nav_dashboard: "ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ಸಾರಾಂಶ",
    nav_analysis: "ಎಐ ಮಣ್ಣು ವಿಶ್ಲೇಷಣೆ",
    nav_records: "ಮಣ್ಣು ಪರೀಕ್ಷೆ ದಾಖಲೆಗಳು",
    nav_images: "ಮಣ್ಣು ಚಿತ್ರ ಗ್ಯಾಲರಿ",
    nav_settings: "ಸಿಸ್ಟಮ್ ಸೆಟ್ಟಿಂಗ್‌ಗಳು",
    nav_admin: "ಬಳಕೆದಾರರ ನಿರ್ವಹಣೆ",
    new_assessment: "ಹೊಸ ಪರೀಕ್ಷೆ",
    dash_heading: "ಮಣ್ಣಿನ ಆರೋಗ್ಯ ನಿಯಂತ್ರಣ ಕೇಂದ್ರ",
    dash_sub: "ಕ್ಷೇತ್ರಗಳ ಮಣ್ಣಿನ ಪರೀಕ್ಷೆ, ಪೋಷಕಾಂಶಗಳು ಮತ್ತು ಬೆಳೆ ಸಲಹೆಯ ನೈಜ-ಸಮಯದ ಮಾಹಿತಿ.",
    degradation_title: "ದೀರ್ಘಕಾಲೀನ ಮಣ್ಣಿನ ಕ್ಷೀಣತೆ ಪ್ರವೃತ್ತಿ",
    degradation_sub: "ಬಹು-ಮಾದರಿ ರೇಖೀಯ ವಿಶ್ಲೇಷಣೆ ಮತ್ತು ಮಣ್ಣಿನ ಕ್ಷೀಣತೆ ಅಪಾಯ ಸೂಚ್ಯಂಕ",
    listen_advisory: "ಸಲಹೆ ಕೇಳಿ (ಕನ್ನಡ)",
    speaking: "ಓದಲಾಗುತ್ತಿದೆ...",
    stop_audio: "ನಿಲ್ಲಿಸಿ",
    download_pdf: "ಪಿಡಿಎಫ್ ವರದಿ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ",
    sample_id: "ಮಾದರಿ ಐಡಿ",
    farm_field: "ಹೊಲ / ಜಮೀನಿನ ಹೆಸರು",
    nitrogen: "ಸಾರಜನಕ (N)",
    phosphorus: "ರಂಜಕ (P)",
    potassium: "ಪೊಟ್ಯಾಶ್ (K)",
    soil_ph: "ಮಣ್ಣಿನ ಪಿಎಚ್ (0 – 14)",
    organic_matter: "ಸಾವಯವ ಪದಾರ್ಥ (%)",
    moisture: "ತೇವಾಂಶ (%)",
    save_assessment: "ಪರೀಕ್ಷೆ ಉಳಿಸಿ ಮತ್ತು ಸಲಹೆ ಪಡೆಯಿರಿ",
    saliency_heatmap: "ವಿನ್ಯಾಸ ಮತ್ತು ಹ್ಯೂಮಸ್ ಹೀಟ್‌ಮ್ಯಾಪ್",
  },
};

interface I18nContextValue {
  lang: AppLanguage;
  setLang: (lang: AppLanguage) => void;
  t: (key: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: "en",
  setLang: () => undefined,
  t: (key) => DICTIONARY.en[key] || key,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLanguage>("en");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("soil_lang");
      if (saved === "en" || saved === "hi" || saved === "kn") {
        const timer = window.setTimeout(() => setLangState(saved), 0);
        return () => window.clearTimeout(timer);
      }
    } catch {
      // Ignore storage failures
    }
  }, []);

  function setLang(next: AppLanguage) {
    setLangState(next);
    try {
      window.localStorage.setItem("soil_lang", next);
    } catch {
      // Ignore storage failures
    }
  }

  function t(key: string): string {
    return DICTIONARY[lang]?.[key] || DICTIONARY.en[key] || key;
  }

  return (
    <I18nContext.Provider value={{ lang, setLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
