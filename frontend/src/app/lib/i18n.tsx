"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import {
  formatUiTranslation,
  lookupUiTranslation,
  translateDynamicTerm,
} from "./translations";

export type AppLanguage =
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

export interface LanguageOption {
  code: AppLanguage;
  shortLabel: string;
  nativeName: string;
  englishName: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: "en", shortLabel: "EN", nativeName: "English", englishName: "English" },
  { code: "hi", shortLabel: "हिं", nativeName: "हिन्दी", englishName: "Hindi" },
  { code: "kn", shortLabel: "ಕ", nativeName: "ಕನ್ನಡ", englishName: "Kannada" },
  { code: "te", shortLabel: "తె", nativeName: "తెలుగు", englishName: "Telugu" },
  { code: "ta", shortLabel: "த", nativeName: "தமிழ்", englishName: "Tamil" },
  { code: "ml", shortLabel: "മ", nativeName: "മലയാളം", englishName: "Malayalam" },
  { code: "mr", shortLabel: "म", nativeName: "मराठी", englishName: "Marathi" },
  { code: "gu", shortLabel: "ગુ", nativeName: "ગુજરાતી", englishName: "Gujarati" },
  { code: "bn", shortLabel: "বা", nativeName: "বাংলা", englishName: "Bengali" },
  { code: "pa", shortLabel: "ਪੰ", nativeName: "ਪੰਜਾਬੀ", englishName: "Punjabi" },
  { code: "or", shortLabel: "ଓ", nativeName: "ଓଡ଼ିଆ", englishName: "Odia" },
  { code: "as", shortLabel: "অ", nativeName: "অসমীয়া", englishName: "Assamese" },
  { code: "ur", shortLabel: "ار", nativeName: "اردو", englishName: "Urdu" },
  { code: "es", shortLabel: "ES", nativeName: "Español", englishName: "Spanish" },
  { code: "fr", shortLabel: "FR", nativeName: "Français", englishName: "French" },
  { code: "ar", shortLabel: "عر", nativeName: "العربية", englishName: "Arabic" },
];

export const LANGUAGE_LABELS: Record<AppLanguage, string> = Object.fromEntries(
  SUPPORTED_LANGUAGES.map((l) => [l.code, l.shortLabel]),
) as Record<AppLanguage, string>;

export const LANGUAGE_NAMES: Record<AppLanguage, string> = Object.fromEntries(
  SUPPORTED_LANGUAGES.map((l) => [l.code, l.nativeName]),
) as Record<AppLanguage, string>;

const DICTIONARY: Record<AppLanguage, Record<string, string>> = {
  en: {
    nav_menu: "Menu",
    nav_dashboard: "Dashboard",
    nav_analysis: "Soil Check",
    nav_records: "Past Reports",
    nav_images: "Photo Gallery",
    nav_settings: "Profile & Settings",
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
  te: {
    nav_dashboard: "డ్యాష్‌బోర్డ్ సారాంశం",
    nav_analysis: "AI నేల విశ్లేషణ",
    nav_records: "నేల పరీక్ష రికార్డులు",
    nav_images: "నేల చిత్ర గ్యాలరీ",
    nav_settings: "సిస్టమ్ సెట్టింగులు",
    nav_admin: "వినియోగదారుల నిర్వహణ",
    new_assessment: "కొత్త పరీక్ష",
    dash_heading: "నేల ఆరోగ్య నియంత్రణ కేంద్రం",
    dash_sub: "పొలాల నేల పరీక్షలు, పోషకాలు మరియు పంట సలహా సమాచారం.",
    degradation_title: "దీర్ఘకాలిక నేల క్షీణత ధోరణి",
    degradation_sub: "బహుళ-నమూనా రిగ్రెషన్ & నేల క్షీణత ప్రమాద సూచిక",
    listen_advisory: "సలహా వినండి (తెలుగు)",
    speaking: "వినిపిస్తోంది...",
    stop_audio: "ఆపండి",
    download_pdf: "PDF నివేదిక డౌన్‌లోడ్ చేయండి",
    sample_id: "నమూనా ID",
    farm_field: "పొలం / భూమి పేరు",
    nitrogen: "నత్రజని (N)",
    phosphorus: "ఫాస్పరస్ (P)",
    potassium: "పొటాషియం (K)",
    soil_ph: "నేల pH (0 – 14)",
    organic_matter: "సేంద్రియ పదార్థం (%)",
    moisture: "తేమ శాతం (%)",
    save_assessment: "నేల పరీక్ష సేవ్ చేసి సలహా పొందండి",
    saliency_heatmap: "నేల ఆకృతి & హ్యూమస్ హీట్‌మ్యాప్",
  },
  ta: {
    nav_dashboard: "முகப்பு சுருக்கம்",
    nav_analysis: "AI மண் பகுப்பாய்வு",
    nav_records: "மண் பரிசோதனை பதிவுகள்",
    nav_images: "மண் பட தொகுப்பு",
    nav_settings: "கணினி அமைப்புகள்",
    nav_admin: "பயனர் மேலாண்மை",
    new_assessment: "புதிய பரிசோதனை",
    dash_heading: "மண் ஆரோக்கிய கட்டுப்பாட்டு மையம்",
    dash_sub: "வயல்களின் மண் பரிசோதனை, ஊட்டச்சத்து மற்றும் பயிர் ஆலோசனை.",
    degradation_title: "நீண்ட கால மண் தரக்குறைவு போக்கு",
    degradation_sub: "பல-மாதிரி பின்னடைவு & மண் அபாய குறியீடு",
    listen_advisory: "ஆலோசனையை கேளுங்கள் (தமிழ்)",
    speaking: "படிக்கப்படுகிறது...",
    stop_audio: "நிறுத்து",
    download_pdf: "PDF அறிக்கையை பதிவிறக்கவும்",
    sample_id: "மாதிரி எண்",
    farm_field: "வயல் / நிலம் பெயர்",
    nitrogen: "நைட்ரஜன் (N)",
    phosphorus: "பாஸ்பரஸ் (P)",
    potassium: "பொட்டாசியம் (K)",
    soil_ph: "மண் pH (0 – 14)",
    organic_matter: "கரிமப் பொருள் (%)",
    moisture: "ஈரப்பதம் (%)",
    save_assessment: "மண் பரிசோதனையை சேமித்து ஆலோசனை பெறுக",
    saliency_heatmap: "மண் அமைப்பு & ஹியூமஸ் வரைபடம்",
  },
  ml: {
    nav_dashboard: "ഡാഷ്ബോർഡ് സംഗ്രഹം",
    nav_analysis: "AI മണ്ണ് വിശകലനം",
    nav_records: "മണ്ണ് പരിശോധന രേഖകൾ",
    nav_images: "മണ്ണ് ചിത്ര ഗാലറി",
    nav_settings: "സിസ്റ്റം ക്രമീകരണങ്ങൾ",
    nav_admin: "ഉപയോക്തൃ മാനേജ്‌മെന്റ്",
    new_assessment: "പുതിയ പരിശോധന",
    dash_heading: "മണ്ണിന്റെ ആരോഗ്യ നിയന്ത്രണ കേന്ദ്രം",
    dash_sub: "കൃഷിയിടങ്ങളിലെ മണ്ണ് പരിശോധനയും വിള ഉപദേശവും.",
    degradation_title: "ദീർഘകാല മണ്ണ് ശോഷണ പ്രവണത",
    degradation_sub: "ലീനിയർ റിഗ്രഷൻ & മണ്ണ് അപകട സൂചിക",
    listen_advisory: "ഉപദേശം കേൾക്കുക (മലയാളം)",
    speaking: "വായിക്കുന്നു...",
    stop_audio: "നിർത്തുക",
    download_pdf: "PDF റിപ്പോർട്ട് ഡൗൺലോഡ് ചെയ്യുക",
    sample_id: "സാമ്പിൾ ഐഡി",
    farm_field: "കൃഷിയിടത്തിന്റെ പേര്",
    nitrogen: "നൈട്രജൻ (N)",
    phosphorus: "ഫോസ്ഫറസ് (P)",
    potassium: "പൊട്ടാസ്യം (K)",
    soil_ph: "മണ്ണിന്റെ pH (0 – 14)",
    organic_matter: "ജൈവാംശം (%)",
    moisture: "ഈർപ്പം (%)",
    save_assessment: "പരിശോധന സേവ് ചെയ്ത് ഉപദേശം നേടുക",
    saliency_heatmap: "മണ്ണിന്റെ ഘടനയും ഹ്യൂമസ് ഹീറ്റ്‌മാപ്പും",
  },
  mr: {
    nav_dashboard: "डॅशबोर्ड सारांश",
    nav_analysis: "AI माती विश्लेषण",
    nav_records: "माती तपासणी नोंदी",
    nav_images: "माती छायाचित्र गॅलरी",
    nav_settings: "सिस्टम सेटिंग्ज",
    nav_admin: "वापरकर्ता व्यवस्थापन",
    new_assessment: "नवीन तपासणी",
    dash_heading: "मृदा आरोग्य नियंत्रण केंद्र",
    dash_sub: "शेतातील माती परीक्षण, पोषक घटक व पीक सल्ला.",
    degradation_title: "दीर्घकालीन मृदा ऱ्हास कल",
    degradation_sub: "बहु-नमुना रेखीय विश्लेषण आणि मृदा जोखीम निर्देशांक",
    listen_advisory: "सल्ला ऐका (मराठी)",
    speaking: "ऐकवले जात आहे...",
    stop_audio: "थांबवा",
    download_pdf: "PDF अहवाल डाउनलोड करा",
    sample_id: "नमुना आयडी",
    farm_field: "शेत / गटाचे नाव",
    nitrogen: "नायट्रोजन (N)",
    phosphorus: "स्फुरद (P)",
    potassium: "पालाश (K)",
    soil_ph: "मातीचा सामू pH (0 – 14)",
    organic_matter: "सेंद्रिय कर्ब / पदार्थ (%)",
    moisture: "ओलावा (%)",
    save_assessment: "तपासणी जतन करा व सल्ला मिळवा",
    saliency_heatmap: "मातीचा पोत व ह्यूमस हीटमॅप",
  },
  gu: {
    nav_dashboard: "ડેશબોર્ડ સારાંશ",
    nav_analysis: "AI જમીન વિશ્લેષણ",
    nav_records: "જમીન પરીક્ષણ નોંધો",
    nav_images: "જમીન ચિત્ર ગેલેરી",
    nav_settings: "સિસ્ટમ સેટિંગ્સ",
    nav_admin: "વપરાશકર્તા સંચાલન",
    new_assessment: "નવું પરીક્ષણ",
    dash_heading: "જમીન આરોગ્ય નિયંત્રણ કેન્દ્ર",
    dash_sub: "ખેતરોની જમીન તપાસ, પોષક તત્વો અને પાક સલાહ.",
    degradation_title: "લાંબા ગાળાના જમીન ધોવાણ વલણ",
    degradation_sub: "બહુ-નમૂના રેખીય વિશ્લેષણ અને જોખમ સૂચકાંક",
    listen_advisory: "સલાહ સાંભળો (ગુજરાતી)",
    speaking: "વાંચવામાં આવે છે...",
    stop_audio: "રોકો",
    download_pdf: "PDF રિપોર્ટ ડાઉનલોડ કરો",
    sample_id: "નમૂના ID",
    farm_field: "ખેતરનું નામ",
    nitrogen: "નાઇટ્રોજન (N)",
    phosphorus: "ફોસ્ફરસ (P)",
    potassium: "પોટાશ (K)",
    soil_ph: "જમીનનો pH (0 – 14)",
    organic_matter: "સેન્દ્રિય તત્વ (%)",
    moisture: "ભેજ (%)",
    save_assessment: "પરીક્ષણ સાચવો અને સલાહ મેળવો",
    saliency_heatmap: "જમીનનું બંધારણ અને હ્યુમસ હીટમેપ",
  },
  bn: {
    nav_dashboard: "ড্যাশবোর্ড সারসংক্ষেপ",
    nav_analysis: "AI মাটি বিশ্লেষণ",
    nav_records: "মাটি পরীক্ষার রেকর্ড",
    nav_images: "মাটি ছবির গ্যালারি",
    nav_settings: "সিস্টেম সেটিংস",
    nav_admin: "ব্যবহারকারী পরিচালনা",
    new_assessment: "নতুন পরীক্ষা",
    dash_heading: "মৃত্তিকা স্বাস্থ্য নিয়ন্ত্রণ কেন্দ্র",
    dash_sub: "জমির মাটি পরীক্ষা, পুষ্টি ও ফসল পরামর্শের সরাসরি বিশ্লেষণ।",
    degradation_title: "দীর্ঘমেয়াদী মাটি ক্ষয় প্রবণতা",
    degradation_sub: "লিনিয়ার রিগ্রেশন এবং মাটির ঝুঁকি সূচক",
    listen_advisory: "পরামর্শ শুনুন (বাংলা)",
    speaking: "শোনানো হচ্ছে...",
    stop_audio: "থামান",
    download_pdf: "PDF রিপোর্ট ডাউনলোড করুন",
    sample_id: "নমুনা আইডি",
    farm_field: "জমির নাম",
    nitrogen: "নাইট্রোজেন (N)",
    phosphorus: "ফসফরাস (P)",
    potassium: "পটাশিয়াম (K)",
    soil_ph: "মাটির pH (0 – 14)",
    organic_matter: "জৈব পদার্থ (%)",
    moisture: "আর্দ্রতা (%)",
    save_assessment: "পরীক্ষা সংরক্ষণ করুন ও পরামর্শ পান",
    saliency_heatmap: "গঠন এবং হিউমাস হিটম্যাপ",
  },
  pa: {
    nav_dashboard: "ਡੈਸ਼ਬੋਰਡ ਸੰਖੇਪ",
    nav_analysis: "AI ਮਿੱਟੀ ਵਿਸ਼ਲੇਸ਼ਣ",
    nav_records: "ਮਿੱਟੀ ਜਾਂਚ ਰਿਕਾਰਡ",
    nav_images: "ਮਿੱਟੀ ਤਸਵੀਰ ਗੈਲਰੀ",
    nav_settings: "ਸਿਸਟਮ ਸੈਟਿੰਗਾਂ",
    nav_admin: "ਵਰਤੋਂਕਾਰ ਪ੍ਰਬੰਧਨ",
    new_assessment: "ਨਵੀਂ ਜਾਂਚ",
    dash_heading: "ਮਿੱਟੀ ਸਿਹਤ ਕੰਟਰੋਲ ਕੇਂਦਰ",
    dash_sub: "ਖੇਤਾਂ ਦੀ ਮਿੱਟੀ ਪਰਖ, ਤੱਤ ਅਤੇ ਫ਼ਸਲ ਸਲਾਹ।",
    degradation_title: "ਲੰਬੇ ਸਮੇਂ ਦੀ ਮਿੱਟੀ ਗਿਰਾਵਟ ਰੁਝਾਨ",
    degradation_sub: "ਲੀਨੀਅਰ ਰਿਗ੍ਰੈਸ਼ਨ ਅਤੇ ਮਿੱਟੀ ਜੋਖਮ ਸੂਚਕਾਂਕ",
    listen_advisory: "ਸਲਾਹ ਸੁਣੋ (ਪੰਜਾਬੀ)",
    speaking: "ਸੁਣਾਇਆ ਜਾ ਰਿਹਾ ਹੈ...",
    stop_audio: "ਰੋਕੋ",
    download_pdf: "PDF ਰਿਪੋਰਟ ਡਾਊਨਲੋਡ ਕਰੋ",
    sample_id: "ਨਮੂਨਾ ID",
    farm_field: "ਖੇਤ ਦਾ ਨਾਮ",
    nitrogen: "ਨਾਈਟ੍ਰੋਜਨ (N)",
    phosphorus: "ਫਾਸਫੋਰਸ (P)",
    potassium: "ਪੋਟਾਸ਼ੀਅਮ (K)",
    soil_ph: "ਮਿੱਟੀ ਦਾ pH (0 – 14)",
    organic_matter: "ਜੈਵਿਕ ਮਾਦਾ (%)",
    moisture: "ਨਮੀ (%)",
    save_assessment: "ਮਿੱਟੀ ਜਾਂਚ ਸੇਵ ਕਰੋ ਅਤੇ ਸਲਾਹ ਲਓ",
    saliency_heatmap: "ਬਣਾਵਟ ਅਤੇ ਹਿਊਮਸ ਹੀਟਮੈਪ",
  },
  or: {
    nav_dashboard: "ଡ୍ୟାସବୋର୍ଡ ସାରାଂଶ",
    nav_analysis: "AI ମୃତ୍ତିକା ବିଶ୍ଳେଷଣ",
    nav_records: "ମୃତ୍ତିକା ପରୀକ୍ଷା ରେକର୍ଡ",
    nav_images: "ମୃତ୍ତିକା ଛବି ଗ୍ୟାଲେରୀ",
    nav_settings: "ସିଷ୍ଟମ୍ ସେଟିଂସ୍",
    nav_admin: "ବ୍ୟବହାରକାରୀ ପରିଚାଳନା",
    new_assessment: "ନୂଆ ପରୀକ୍ଷା",
    dash_heading: "ମୃତ୍ତିକା ସ୍ୱାସ୍ଥ୍ୟ ନିୟନ୍ତ୍ରଣ କେନ୍ଦ୍ର",
    dash_sub: "ଜମିର ମାଟି ପରୀକ୍ଷା, ପୋଷକ ତତ୍ତ୍ୱ ଏବଂ ଫସଲ ପରାମର୍ଶ।",
    degradation_title: "ଦୀର୍ଘକାଳୀନ ମୃତ୍ତିକା କ୍ଷୟ ଧାରା",
    degradation_sub: "ମଲ୍ଟି-ସାମ୍ପଲ୍ ରିଗ୍ରେସନ୍ ଏବଂ ବିପଦ ସୂଚକାଙ୍କ",
    listen_advisory: "ପରାମର୍ଶ ଶୁଣନ୍ତୁ (ଓଡ଼ିଆ)",
    speaking: "ଶୁଣାଯାଉଛି...",
    stop_audio: "ବନ୍ଦ କରନ୍ତୁ",
    download_pdf: "PDF ରିପୋର୍ଟ ଡାଉନଲୋଡ୍ କରନ୍ତୁ",
    sample_id: "ନମୁନା ID",
    farm_field: "ଜମିର ନାମ",
    nitrogen: "ଯବକ୍ଷାରଜାନ (N)",
    phosphorus: "ଫସଫରସ୍ (P)",
    potassium: "ପଟାସିୟମ୍ (K)",
    soil_ph: "ମାଟିର pH (0 – 14)",
    organic_matter: "ଜୈବିକ ଅଂଶ (%)",
    moisture: "ଆର୍ଦ୍ରତା (%)",
    save_assessment: "ପରୀକ୍ଷା ସେଭ୍ କରନ୍ତୁ ଓ ପରାମର୍ଶ ପାଆନ୍ତୁ",
    saliency_heatmap: "ଗଠନ ଏବଂ ହ୍ୟୁମସ୍ ହିଟମ୍ୟାପ୍",
  },
  as: {
    nav_dashboard: "ডেছব'ৰ্ড সাৰাংশ",
    nav_analysis: "AI মাটি বিশ্লেষণ",
    nav_records: "মাটি পৰীক্ষাৰ তথ্য",
    nav_images: "মাটি ছবি গেলাৰী",
    nav_settings: "ছিষ্টেম ছেটিংছ",
    nav_admin: "ব্যৱহাৰকাৰী ব্যৱস্থাপনা",
    new_assessment: "নতুন পৰীক্ষা",
    dash_heading: "মৃত্তিকা স্বাস্থ্য নিয়ন্ত্ৰণ কেন্দ্ৰ",
    dash_sub: "খেতিপথাৰৰ মাটি পৰীক্ষা আৰু শস্যৰ পৰামৰ্শ।",
    degradation_title: "দীৰ্ঘম্যাদী মাটি ক্ষয় প্ৰৱণতা",
    degradation_sub: "মাল্টি-ছেম্পল ৰিগ্ৰেছন আৰু বিপদ সূচকাংক",
    listen_advisory: "পৰামৰ্শ শুনক (অসমীয়া)",
    speaking: "শুনোৱা হৈছে...",
    stop_audio: "বন্ধ কৰক",
    download_pdf: "PDF ৰিপৰ্ট ডাউনলোড কৰক",
    sample_id: "নমুনা ID",
    farm_field: "পথাৰৰ নাম",
    nitrogen: "নাইট্ৰজেন (N)",
    phosphorus: "ফছফৰাছ (P)",
    potassium: "পটাছিয়াম (K)",
    soil_ph: "মাটিৰ pH (0 – 14)",
    organic_matter: "জৈৱিক পদাৰ্থ (%)",
    moisture: "আৰ্দ্ৰতা (%)",
    save_assessment: "পৰীক্ষা সংৰক্ষণ কৰি পৰামৰ্শ পাওক",
    saliency_heatmap: "গঠন আৰু হিউমাছ হিটমেপ",
  },
  ur: {
    nav_dashboard: "ڈیش بورڈ خلاصہ",
    nav_analysis: "AI مٹی کا تجزیہ",
    nav_records: "مٹی ٹیسٹ ریکارڈز",
    nav_images: "مٹی تصاویر گیلری",
    nav_settings: "سسٹم سیٹنگز",
    nav_admin: "صارف کا انتظام",
    new_assessment: "نیا تجزیہ",
    dash_heading: "مٹی کی صحت کنٹرول سینٹر",
    dash_sub: "کھیتوں کے مٹی ٹیسٹ، غذائی اجزاء اور فصل کا مشورہ۔",
    degradation_title: "طویل مدتی مٹی کی تنزلی کا رجحان",
    degradation_sub: "لینیئر ریگریشن اور مٹی خطرہ انڈیکس",
    listen_advisory: "مشورہ سنیں (اردو)",
    speaking: "سنایا جا رہا ہے...",
    stop_audio: "روکیں",
    download_pdf: "PDF رپورٹ ڈاؤن لوڈ کریں",
    sample_id: "نمونہ ID",
    farm_field: "کھیت کا نام",
    nitrogen: "نائٹروجن (N)",
    phosphorus: "فاسفورس (P)",
    potassium: "پوٹاشیم (K)",
    soil_ph: "مٹی کا pH (0 – 14)",
    organic_matter: "نامیاتی مادہ (%)",
    moisture: "نمی (%)",
    save_assessment: "تجزیہ محفوظ کریں اور مشورہ حاصل کریں",
    saliency_heatmap: "بناوٹ اور ہیومس ہیٹ میپ",
  },
  es: {
    nav_dashboard: "Panel Principal",
    nav_analysis: "Análisis IA de Suelo",
    nav_records: "Registros de Suelo",
    nav_images: "Galería Visual",
    nav_settings: "Configuración",
    nav_admin: "Gestión de Usuarios",
    new_assessment: "Nueva Evaluación",
    dash_heading: "Centro de Salud del Suelo",
    dash_sub: "Telemetría en tiempo real y diagnóstico agronómico de parcelas.",
    degradation_title: "Tendencia de Degradación del Suelo",
    degradation_sub: "Regresión lineal histórica e índice de riesgo",
    listen_advisory: "Escuchar Recomendación",
    speaking: "Reproduciendo...",
    stop_audio: "Detener Audio",
    download_pdf: "Descargar Informe PDF",
    sample_id: "ID de Muestra",
    farm_field: "Nombre del Campo",
    nitrogen: "Nitrógeno (N)",
    phosphorus: "Fósforo (P)",
    potassium: "Potasio (K)",
    soil_ph: "pH del Suelo (0 – 14)",
    organic_matter: "Materia Orgánica (%)",
    moisture: "Humedad (%)",
    save_assessment: "Guardar Evaluación y Generar Consejo",
    saliency_heatmap: "Mapa de Textura y Humus",
  },
  fr: {
    nav_dashboard: "Tableau de Bord",
    nav_analysis: "Analyse IA du Sol",
    nav_records: "Registres de Sol",
    nav_images: "Galerie Visuelle",
    nav_settings: "Paramètres",
    nav_admin: "Gestion des Utilisateurs",
    new_assessment: "Nouvelle Analyse",
    dash_heading: "Centre de Santé des Sols",
    dash_sub: "Télémétrie en temps réel et diagnostics agronomiques des parcelles.",
    degradation_title: "Tendance de Dégradation du Sol",
    degradation_sub: "Régression linéaire historique et indice de risque",
    listen_advisory: "Écouter le Conseil",
    speaking: "Lecture en cours...",
    stop_audio: "Arrêter l'Audio",
    download_pdf: "Télécharger le Rapport PDF",
    sample_id: "ID Échantillon",
    farm_field: "Nom de la Parcelle",
    nitrogen: "Azote (N)",
    phosphorus: "Phosphore (P)",
    potassium: "Potassium (K)",
    soil_ph: "pH du Sol (0 – 14)",
    organic_matter: "Matière Organique (%)",
    moisture: "Humidité (%)",
    save_assessment: "Enregistrer et Générer le Conseil",
    saliency_heatmap: "Carte Texture & Humus",
  },
  ar: {
    nav_dashboard: "لوحة القيادة",
    nav_analysis: "تحليل التربة بالذكاء",
    nav_records: "سجلات فحص التربة",
    nav_images: "معرض صور التربة",
    nav_settings: "إعدادات النظام",
    nav_admin: "إدارة المستخدمين",
    new_assessment: "فحص جديد",
    dash_heading: "مركز مراقبة صحة التربة",
    dash_sub: "مؤشرات التربة والمغذيات وتوصيات المحاصيل المباشرة.",
    degradation_title: "اتجاه تدهور التربة طويل المدى",
    degradation_sub: "الانحدار الخطي ومؤشر مخاطر تدهور التربة",
    listen_advisory: "استمع للتوصية (العربية)",
    speaking: "جاري التحدث...",
    stop_audio: "إيقاف الصوت",
    download_pdf: "تحميل تقرير PDF",
    sample_id: "معرف العينة",
    farm_field: "اسم الحقل / المزرعة",
    nitrogen: "النيتروجين (N)",
    phosphorus: "الفوسفور (P)",
    potassium: "البوتاسيوم (K)",
    soil_ph: "حموضة التربة pH (0 – 14)",
    organic_matter: "المادة العضوية (%)",
    moisture: "الرطوبة (%)",
    save_assessment: "حفظ الفحص والحصول على التوصية",
    saliency_heatmap: "خريطة القوام والدبال",
  },
};

const VALID_CODES = new Set<string>(SUPPORTED_LANGUAGES.map((l) => l.code));
const RTL_CODES = new Set<string>(["ur", "ar"]);

interface I18nContextValue {
  lang: AppLanguage;
  setLang: (lang: AppLanguage) => void;
  t: (key: string) => string;
  tx: (textOrKey: string, overrides?: Partial<Record<AppLanguage, string>>) => string;
  txf: (template: string, vars?: Record<string, string | number>) => string;
  translateTerm: (value?: string | null) => string;
}

const KEY_TO_OVERLAY_PHRASE: Record<string, string> = {
  nav_menu: "Navigation",
  nav_dashboard: "Dashboard",
  nav_analysis: "Soil Analysis",
  nav_records: "Soil Records",
  nav_images: "Soil Gallery",
  nav_settings: "Settings",
  nav_admin: "Admin Console",
  new_assessment: "New Analysis",
};

function translateFromKeyOrText(lang: AppLanguage, textOrKey: string): string {
  const normalizedKey = textOrKey.startsWith("nav.") ? textOrKey.replace(/\./g, "_") : textOrKey;
  if (normalizedKey in KEY_TO_OVERLAY_PHRASE) {
    return lookupUiTranslation(lang, KEY_TO_OVERLAY_PHRASE[normalizedKey]);
  }
  const uiTranslated = lookupUiTranslation(lang, textOrKey);
  if (uiTranslated !== textOrKey) {
    return uiTranslated;
  }
  const activeDict = DICTIONARY[lang];
  if (activeDict && normalizedKey in activeDict) {
    return activeDict[normalizedKey];
  }
  if (normalizedKey in DICTIONARY.en) {
    return DICTIONARY.en[normalizedKey];
  }
  return textOrKey;
}

const I18nContext = createContext<I18nContextValue>({
  lang: "en",
  setLang: () => undefined,
  t: (key) => translateFromKeyOrText("en", key),
  tx: (textOrKey) => translateFromKeyOrText("en", textOrKey),
  txf: (template, vars) => formatUiTranslation("en", template, vars),
  translateTerm: (value) => translateDynamicTerm("en", value),
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLanguage>("en");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("soil_lang");
      if (saved && VALID_CODES.has(saved)) {
        const timer = window.setTimeout(() => {
          setLangState(saved as AppLanguage);
          document.documentElement.lang = saved;
          document.documentElement.dir = RTL_CODES.has(saved) ? "rtl" : "ltr";
        }, 0);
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
      document.documentElement.lang = next;
      document.documentElement.dir = RTL_CODES.has(next) ? "rtl" : "ltr";
    } catch {
      // Ignore storage failures
    }
  }

  function t(key: string): string {
    return translateFromKeyOrText(lang, key);
  }

  function tx(textOrKey: string, overrides?: Partial<Record<AppLanguage, string>>): string {
    const translated = translateFromKeyOrText(lang, textOrKey);
    if (translated !== textOrKey) return translated;
    return overrides?.[lang] ?? translated;
  }

  function txf(template: string, vars?: Record<string, string | number>): string {
    return formatUiTranslation(lang, template, vars);
  }

  function translateTerm(value?: string | null): string {
    return translateDynamicTerm(lang, value);
  }

  return (
    <I18nContext.Provider value={{ lang, setLang, t, tx, txf, translateTerm }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
