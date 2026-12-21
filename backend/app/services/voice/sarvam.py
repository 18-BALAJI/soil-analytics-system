"""Sarvam AI Regional Voice Synthesis & Localized Advisory Helper.

Supports 16 agricultural languages with Sarvam AI TTS when SARVAM_API_KEY is
configured, and localized natural-language scripts + BCP-47 voice candidates for
browser Web Speech synthesis offline or without external API keys.
"""

from __future__ import annotations

import json
import urllib.request
from typing import Any

from backend.app.core.config import settings


LANGUAGE_CODES = {
    "en": "en-IN",
    "hi": "hi-IN",
    "kn": "kn-IN",
    "te": "te-IN",
    "ta": "ta-IN",
    "ml": "ml-IN",
    "mr": "mr-IN",
    "gu": "gu-IN",
    "bn": "bn-IN",
    "pa": "pa-IN",
    "or": "od-IN",
    "od": "od-IN",
    "as": "as-IN",
    "ur": "ur-IN",
    "es": "es-ES",
    "fr": "fr-FR",
    "ar": "ar-SA",
}

VOICE_LANG_CANDIDATES: dict[str, list[str]] = {
    "en": ["en-IN", "en-US", "en-GB", "en"],
    "hi": ["hi-IN", "hi"],
    "kn": ["kn-IN", "kn"],
    "te": ["te-IN", "te"],
    "ta": ["ta-IN", "ta"],
    "ml": ["ml-IN", "ml"],
    "mr": ["mr-IN", "mr"],
    "gu": ["gu-IN", "gu"],
    "bn": ["bn-IN", "bn-BD", "bn"],
    "pa": ["pa-IN", "pa"],
    "or": ["or-IN", "od-IN", "or"],
    "od": ["or-IN", "od-IN", "or"],
    "as": ["as-IN", "as"],
    "ur": ["ur-IN", "ur-PK", "ur"],
    "es": ["es-ES", "es-MX", "es-US", "es"],
    "fr": ["fr-FR", "fr-CA", "fr"],
    "ar": ["ar-SA", "ar-EG", "ar"],
}

SARVAM_SUPPORTED_CODES = {
    "en-IN",
    "hi-IN",
    "kn-IN",
    "te-IN",
    "ta-IN",
    "ml-IN",
    "mr-IN",
    "gu-IN",
    "bn-IN",
    "pa-IN",
    "od-IN",
}

CROP_TRANSLATIONS: dict[str, dict[str, str]] = {
    "Wheat": {
        "hi": "गेहूं",
        "kn": "ಗೋಧಿ",
        "te": "గోధుమ",
        "ta": "கோதுமை",
        "ml": "ഗോതമ്പ്",
        "mr": "गहू",
        "gu": "ઘઉં",
        "bn": "গম",
        "pa": "ਕਣਕ",
        "or": "ଗହମ",
        "as": "ঘেঁহু",
        "ur": "گندم",
        "es": "Trigo",
        "fr": "Blé",
        "ar": "القمح",
    },
    "Rice / Paddy": {
        "hi": "धान (चावल)",
        "kn": "ಭತ್ತ",
        "te": "వరి",
        "ta": "நெல்",
        "ml": "നെല്ല്",
        "mr": "भात (तांदूळ)",
        "gu": "ડાંગર",
        "bn": "ধান",
        "pa": "ਝੋਨਾ",
        "or": "ଧାନ",
        "as": "ধান",
        "ur": "دھان (چاول)",
        "es": "Arroz",
        "fr": "Riz",
        "ar": "الأرز",
    },
    "Maize (Corn)": {
        "hi": "मक्का",
        "kn": "ಮೆಕ್ಕೆಜೋಳ",
        "te": "మొక్కజొన్న",
        "ta": "மக்காச்சோளம்",
        "ml": "ചോളം",
        "mr": "मका",
        "gu": "મકાઈ",
        "bn": "ভুট্টা",
        "pa": "ਮੱਕੀ",
        "or": "ମକା",
        "as": "মাকৈ",
        "ur": "مکئی",
        "es": "Maíz",
        "fr": "Maïs",
        "ar": "الذرة",
    },
    "Cotton": {
        "hi": "कपास",
        "kn": "ಹತ್ತಿ",
        "te": "పత్తి",
        "ta": "பருத்தி",
        "ml": "പരുത്തി",
        "mr": "कापूस",
        "gu": "કપાસ",
        "bn": "তুলা",
        "pa": "ਨਰਮਾ (ਕਪਾਹ)",
        "or": "କପା",
        "as": "কপাহ",
        "ur": "کپاس",
        "es": "Algodón",
        "fr": "Coton",
        "ar": "القطن",
    },
    "Potato": {
        "hi": "आलू",
        "kn": "ಆಲೂಗಡ್ಡೆ",
        "te": "బంగాళాదుంప",
        "ta": "உருளைக்கிழங்கு",
        "ml": "ഉരുളക്കിഴങ്ങ്",
        "mr": "बटाटा",
        "gu": "બટાટા",
        "bn": "আলু",
        "pa": "ਆਲੂ",
        "or": "ଆଳୁ",
        "as": "আলু",
        "ur": "آلو",
        "es": "Papa",
        "fr": "Pomme de terre",
        "ar": "البطاطس",
    },
    "Tomato": {
        "hi": "टमाटर",
        "kn": "ಟೊಮೆಟೊ",
        "te": "టమోటా",
        "ta": "தக்காளி",
        "ml": "തക്കാളി",
        "mr": "टोमॅटो",
        "gu": "ટામેટા",
        "bn": "টমেটো",
        "pa": "ਟਮਾਟਰ",
        "or": "ଟମାଟୋ",
        "as": "বিলাহী",
        "ur": "ٹماٹر",
        "es": "Tomate",
        "fr": "Tomate",
        "ar": "الطماطم",
    },
    "Soybean": {
        "hi": "सोयाबीन",
        "kn": "ಸೋಯಾಬೀನ್",
        "te": "సోయాబీన్",
        "ta": "சோயாபீன்",
        "ml": "സോയാബീൻ",
        "mr": "सोयाबीन",
        "gu": "સોયાબીન",
        "bn": "সয়াবিন",
        "pa": "ਸੋਇਆਬੀਨ",
        "or": "ସୋୟାବିନ୍",
        "as": "ছয়াবিন",
        "ur": "سویابین",
        "es": "Soja",
        "fr": "Soja",
        "ar": "فول الصويا",
    },
    "Sugarcane": {
        "hi": "गन्ना",
        "kn": "ಕಬ್ಬು",
        "te": "చెరకు",
        "ta": "கரும்பு",
        "ml": "കരിമ്പ്",
        "mr": "ऊस",
        "gu": "શેરડી",
        "bn": "আখ",
        "pa": "ਗੰਨਾ",
        "or": "ଆଖୁ",
        "as": "কুঁহিয়াৰ",
        "ur": "گنا",
        "es": "Caña de azúcar",
        "fr": "Canne à sucre",
        "ar": "قصب السكر",
    },
    "Groundnut (Peanut)": {
        "hi": "मूंगफली",
        "kn": "ಶೇಂಗಾ (ನೆಲಗಡಲೆ)",
        "te": "వేరుశనగ",
        "ta": "நிலக்கடலை",
        "ml": "നിലക്കടല",
        "mr": "भुईमूग",
        "gu": "મગફળી",
        "bn": "চিনাবাদাম",
        "pa": "ਮੂੰਗਫਲੀ",
        "or": "ଚିନାବାଦାମ",
        "as": "বাদাম",
        "ur": "مونگ پھلی",
        "es": "Maní",
        "fr": "Arachide",
        "ar": "الفول السوداني",
    },
    "Millets (Pearl / Finger Millet)": {
        "hi": "बाजरा और रागी",
        "kn": "ಸಜ್ಜೆ ಮತ್ತು ರಾಗಿ",
        "te": "సజ్జలు మరియు రాగులు",
        "ta": "கம்பு மற்றும் ராகி",
        "ml": "തിനയും റാഗിയും",
        "mr": "बाजरी आणि नाचणी",
        "gu": "બાજરી અને રાગી",
        "bn": "বাজরা ও রাগি",
        "pa": "ਬਾਜਰਾ ਅਤੇ ਰਾਗੀ",
        "or": "ବାଜରା ଓ ମାଣ୍ଡିଆ",
        "as": "বাজৰা আৰু মাৰুৱা",
        "ur": "باجرا اور راگی",
        "es": "Mijo",
        "fr": "Millet",
        "ar": "الدخن",
    },
}

RATING_TRANSLATIONS: dict[str, dict[str, str]] = {
    "Excellent / High Fertility": {
        "hi": "उत्कृष्ट और उच्च उर्वरता",
        "kn": "ಅತ್ಯುತ್ತಮ ಮತ್ತು ಅಧಿಕ ಫಲವತ್ತತೆ",
        "te": "అత్యుత్తమ మరియు అధిక సారం",
        "ta": "சிறந்த மற்றும் அதிக வளம்",
        "ml": "മികച്ചതും ഉയർന്ന ഫലഭൂയിഷ്ഠതയും",
        "mr": "उत्कृष्ट आणि उच्च सुपीकता",
        "gu": "ઉત્તમ અને ઉચ્ચ ફળદ્રુપતા",
        "bn": "চমৎকার ও উচ্চ উর্বরতা",
        "pa": "ਸ਼ਾਨਦਾਰ ਅਤੇ ਉੱਚ ਉਪਜਾਊ ਸ਼ਕਤੀ",
        "or": "ଉତ୍କୃଷ୍ଟ ଏବଂ ଉଚ୍ଚ ଉର୍ବରତା",
        "as": "উৎকৃষ্ট আৰু উচ্চ উৰ্বৰতা",
        "ur": "بہترین اور زیادہ زرخیزی",
        "es": "Excelente y alta fertilidad",
        "fr": "Excellente fertilité",
        "ar": "ممتازة وعالية الخصوبة",
    },
    "Good / Productive": {
        "hi": "अच्छी और उत्पादक",
        "kn": "ಉತ್ತಮ ಮತ್ತು ಉತ್ಪಾದಕ",
        "te": "మంచి మరియు ఉత్పాదకత",
        "ta": "நல்ல மற்றும் உற்பத்தித்திறன் கொண்டது",
        "ml": "നല്ലതും ഉൽപ്പാദനക്ഷമവുമാണ്",
        "mr": "चांगली आणि उत्पादक",
        "gu": "સારી અને ઉત્પાદક",
        "bn": "ভালো ও উৎপাদনশীল",
        "pa": "ਚੰਗੀ ਅਤੇ ਉਤਪਾਦਕ",
        "or": "ଭଲ ଏବଂ ଉତ୍ପାଦନକ୍ଷମ",
        "as": "ভাল আৰু উৎপাদনশীল",
        "ur": "اچھی اور پیداواری",
        "es": "Buena y productiva",
        "fr": "Bonne et productive",
        "ar": "جيدة ومنتجة",
    },
    "Moderate / Needs Amendment": {
        "hi": "मध्यम, सुधार की आवश्यकता है",
        "kn": "ಮಧ್ಯಮ, ಸುಧಾರಣೆ ಅಗತ್ಯವಿದೆ",
        "te": "మధ్యస్థం, మెరుగుదల అవసరం",
        "ta": "மிதமானது, சரிசெய்தல் தேவை",
        "ml": "മിതമായത്, മെച്ചപ്പെടുത്തൽ ആവശ്യമാണ്",
        "mr": "मध्यम, सुधारणा आवश्यक आहे",
        "gu": "મધ્યમ, સુધારાની જરૂર છે",
        "bn": "মাঝারি, সংশোধন প্রয়োজন",
        "pa": "ਦਰਮਿਆਨੀ, ਸੁਧਾਰ ਦੀ ਲੋੜ ਹੈ",
        "or": "ମଧ୍ୟମ, ସଂଶୋଧନ ଆବଶ୍ୟକ",
        "as": "মধ্যমীয়া, সংশোধনৰ প্ৰয়োজন",
        "ur": "درمیانی، بہتری کی ضرورت ہے",
        "es": "Moderada, requiere mejoras",
        "fr": "Modérée, amendements nécessaires",
        "ar": "متوسطة وتحتاج إلى تحسين",
    },
    "Degraded / Substantial Intervention Required": {
        "hi": "कमजोर, तत्काल सुधार आवश्यक है",
        "kn": "ದುರ್ಬಲ, ತಕ್ಷಣದ ಸುಧಾರಣೆ ಅಗತ್ಯವಿದೆ",
        "te": "బలహీనంగా ఉంది, తక్షణ చర్య అవసరం",
        "ta": "பலவீனமானது, உடனடி சீரமைப்பு தேவை",
        "ml": "ദുർബലമാണ്, ഉടനടി പരിഹാരം ആവശ്യമാണ്",
        "mr": "कमकुवत, तातडीची सुधारणा आवश्यक आहे",
        "gu": "નબળી, તાત્કાલિક સુધારો જરૂરી છે",
        "bn": "দুর্বল, দ্রুত পরিচর্যা প্রয়োজন",
        "pa": "ਕਮਜ਼ੋਰ, ਤੁਰੰਤ ਸੁਧਾਰ ਦੀ ਲੋੜ ਹੈ",
        "or": "ଦୁର୍ବଳ, ତୁରନ୍ତ ସଂଶୋଧନ ଆବଶ୍ୟକ",
        "as": "দুৰ্বল, তৎক্ষণাত যত্নৰ প্ৰয়োজন",
        "ur": "کمزور، فوری اصلاح کی ضرورت ہے",
        "es": "Degradado, requiere intervención urgente",
        "fr": "Dégradé, intervention importante requise",
        "ar": "ضعيفة وتحتاج إلى تدخل فوري",
    },
}


def _localize_crop(crop_name: str, lang: str) -> str:
    if lang == "en":
        return crop_name
    mapped = CROP_TRANSLATIONS.get(crop_name, {})
    return mapped.get(lang, crop_name)


def _localize_rating(rating: str, lang: str) -> str:
    if lang == "en":
        return rating
    mapped = RATING_TRANSLATIONS.get(rating, {})
    return mapped.get(lang, rating)


def build_localized_advisory_text(
    language: str,
    overall_shi: float,
    rating: str,
    ph: float,
    nitrogen: float,
    phosphorus: float,
    potassium: float,
    top_crop: str,
    urea_kg_ha: float,
    dap_kg_ha: float,
    mop_kg_ha: float,
) -> str:
    """Create a fluent, farmer-friendly readout script across all 16 supported languages."""
    lang = language.lower().split("-")[0]
    crop_local = _localize_crop(top_crop, lang)
    rating_local = _localize_rating(rating, lang)

    templates: dict[str, str] = {
        "hi": (
            f"मृदा स्वास्थ्य स्कोर 100 में से {overall_shi:.0f} है, स्थिति {rating_local} है। मिट्टी का पीएच {ph:.1f} है। "
            f"नाइट्रोजन {nitrogen:.0f}, फॉस्फोरस {phosphorus:.0f}, और पोटाश {potassium:.0f} मिलीग्राम प्रति किलोग्राम है। "
            f"सबसे उपयुक्त फसल {crop_local} है। अनुशंसित खाद: यूरिया {urea_kg_ha:.0f}, डीएपी {dap_kg_ha:.0f}, और एमओपी {mop_kg_ha:.0f} किलोग्राम प्रति हेक्टेयर।"
        ),
        "kn": (
            f"ಮಣ್ಣಿನ ಆರೋಗ್ಯ ಸೂಚ್ಯಂಕ 100 ರಲ್ಲಿ {overall_shi:.0f} ಆಗಿದ್ದು, ಸ್ಥಿತಿ {rating_local} ಆಗಿದೆ. ಮಣ್ಣಿನ ಪಿಎಚ್ {ph:.1f} ಆಗಿದೆ. "
            f"ಸಾರಜನಕ {nitrogen:.0f}, ರಂಜಕ {phosphorus:.0f}, ಮತ್ತು ಪೊಟ್ಯಾಶ್ {potassium:.0f} ಮಿಲಿಗ್ರಾಂ ಪ್ರತಿ ಕಿಲೋಗ್ರಾಂ ಇದೆ. "
            f"ಅತ್ಯಂತ ಸೂಕ್ತವಾದ ಬೆಳೆ {crop_local}. ಶಿಫಾರಸು ಮಾಡಿದ ಗೊಬ್ಬರ: ಯೂರಿಯಾ {urea_kg_ha:.0f}, ಡಿಎಪಿ {dap_kg_ha:.0f}, ಮತ್ತು ಎಂಒಪಿ {mop_kg_ha:.0f} ಕಿಲೋಗ್ರಾಂ ಪ್ರತಿ ಹೆಕ್ಟೇರ್."
        ),
        "te": (
            f"నేల ఆరోగ్య సూచిక 100 కు {overall_shi:.0f}, పరిస్థితి {rating_local}. నేల పిహెచ్ {ph:.1f}. "
            f"నత్రజని {nitrogen:.0f}, ఫాస్పరస్ {phosphorus:.0f}, పొటాషియం {potassium:.0f} మిల్లీగ్రాములు ప్రతి కిలోకు ఉన్నాయి. "
            f"అనుకూలమైన పంట {crop_local}. సిఫార్సు చేసిన ఎరువులు: యూరియా {urea_kg_ha:.0f}, డిఎపి {dap_kg_ha:.0f}, ఎంఓపి {mop_kg_ha:.0f} కిలోలు ప్రతి హెక్టారుకు వేయండి."
        ),
        "ta": (
            f"மண் ஆரோக்கிய குறியீடு 100க்கு {overall_shi:.0f}, நிலை {rating_local}. மண் பிஹெச் {ph:.1f}. "
            f"நைட்ரஜன் {nitrogen:.0f}, பாஸ்பரஸ் {phosphorus:.0f}, பொட்டாசியம் {potassium:.0f} மில்லிகிராம் ஒரு கிலோவிற்கு உள்ளது. "
            f"சிறந்த பயிர் {crop_local}. பரிந்துரைக்கப்பட்ட உரம்: யூரியா {urea_kg_ha:.0f}, டிஏபி {dap_kg_ha:.0f}, எம்ஓபி {mop_kg_ha:.0f} கிலோ ஒரு ஹெக்டேருக்கு."
        ),
        "ml": (
            f"മണ്ണിന്റെ ആരോഗ്യ സൂചിക 100-ൽ {overall_shi:.0f} ആണ്, അവസ്ഥ {rating_local}. പിഎച്ച് {ph:.1f} ആണ്. "
            f"നൈട്രജൻ {nitrogen:.0f}, ഫോസ്ഫറസ് {phosphorus:.0f}, പൊട്ടാസ്യം {potassium:.0f} മില്ലിഗ്രാം ഒരു കിലോഗ്രാമിൽ ഉണ്ട്. "
            f"ഏറ്റവും അനുയോജ്യമായ വിള {crop_local}. ശുപാർശ ചെയ്യുന്ന വളം: യൂറിയ {urea_kg_ha:.0f}, ഡിഎപി {dap_kg_ha:.0f}, എംഒപി {mop_kg_ha:.0f} കിലോഗ്രാം ഒരു ഹെക്ടറിന്."
        ),
        "mr": (
            f"मृदा आरोग्य निर्देशांक 100 पैकी {overall_shi:.0f} असून स्थिती {rating_local} आहे. मातीचा सामू {ph:.1f} आहे. "
            f"नायट्रोजन {nitrogen:.0f}, स्फुरद {phosphorus:.0f}, पालाश {potassium:.0f} मिलीग्राम प्रति किलो आहे. "
            f"सर्वोत्तम पीक {crop_local}. शिफारस केलेले खत: युरिया {urea_kg_ha:.0f}, डीएपी {dap_kg_ha:.0f}, एमओपी {mop_kg_ha:.0f} किलो प्रति हेक्टर."
        ),
        "gu": (
            f"જમીન આરોગ્ય સૂચકાંક 100 માંથી {overall_shi:.0f} છે અને સ્થિતિ {rating_local} છે. પીએચ {ph:.1f} છે. "
            f"નાઇટ્રોજન {nitrogen:.0f}, ફોસ્ફરસ {phosphorus:.0f}, પોટાશ {potassium:.0f} મિલીગ્રામ પ્રતિ કિલો છે. "
            f"શ્રેષ્ઠ પાક {crop_local}. ભલામણ કરેલ ખાતર: યુરિયા {urea_kg_ha:.0f}, ડીએપી {dap_kg_ha:.0f}, એમઓપી {mop_kg_ha:.0f} કિલો પ્રતિ હેક્ટર."
        ),
        "bn": (
            f"মাটির স্বাস্থ্য সূচক ১০০-এর মধ্যে {overall_shi:.0f}, অবস্থা {rating_local}। পিএইচ {ph:.1f}। "
            f"নাইট্রোজেন {nitrogen:.0f}, ফসফরাস {phosphorus:.0f}, পটাশিয়াম {potassium:.0f} মিলিগ্রাম প্রতি কেজিতে রয়েছে। "
            f"উপযুক্ত ফসল {crop_local}। সুপারিশকৃত সার: ইউরিয়া {urea_kg_ha:.0f}, ডিএপি {dap_kg_ha:.0f}, এমওপি {mop_kg_ha:.0f} কেজি প্রতি হেক্টরে।"
        ),
        "pa": (
            f"ਮਿੱਟੀ ਸਿਹਤ ਸੂਚਕਾਂਕ 100 ਵਿੱਚੋਂ {overall_shi:.0f} ਹੈ ਅਤੇ ਹਾਲਤ {rating_local} ਹੈ। ਪੀਐਚ {ph:.1f} ਹੈ। "
            f"ਨਾਈਟ੍ਰੋਜਨ {nitrogen:.0f}, ਫਾਸਫੋਰਸ {phosphorus:.0f}, ਪੋਟਾਸ਼ {potassium:.0f} ਮਿਲੀਗ੍ਰਾਮ ਪ੍ਰਤੀ ਕਿਲੋ ਹੈ। "
            f"ਸਭ ਤੋਂ ਵਧੀਆ ਫ਼ਸਲ {crop_local}। ਸਿਫਾਰਸ਼ ਕੀਤੀ ਖਾਦ: ਯੂਰੀਆ {urea_kg_ha:.0f}, ਡੀਏਪੀ {dap_kg_ha:.0f}, ਐਮਓਪੀ {mop_kg_ha:.0f} ਕਿਲੋ ਪ੍ਰਤੀ ਹੈਕਟੇਅਰ।"
        ),
        "or": (
            f"ମୃତ୍ତିକା ସ୍ୱାସ୍ଥ୍ୟ ସୂଚକାଙ୍କ 100 ରୁ {overall_shi:.0f}, ଅବସ୍ଥା {rating_local}। ପିଏଚ୍ {ph:.1f}। "
            f"ଯବକ୍ଷାରଜାନ {nitrogen:.0f}, ଫସଫରସ୍ {phosphorus:.0f}, ପଟାସ୍ {potassium:.0f} ମିଲିଗ୍ରାମ ପ୍ରତି କିଲୋଗ୍ରାମ। "
            f"ଉପଯୁକ୍ତ ଫସଲ {crop_local}। ସାର: ୟୁରିଆ {urea_kg_ha:.0f}, ଡିଏପି {dap_kg_ha:.0f}, ଏମଓପି {mop_kg_ha:.0f} କିଲୋ ପ୍ରତି ହେକ୍ଟର।"
        ),
        "as": (
            f"মাটিৰ স্বাস্থ্য সূচকাংক ১০০ ৰ ভিতৰত {overall_shi:.0f}, অৱস্থা {rating_local}। পিএইচ {ph:.1f}। "
            f"নাইট্ৰজেন {nitrogen:.0f}, ফছফৰাছ {phosphorus:.0f}, পটাছিয়াম {potassium:.0f} মিলিগ্ৰাম প্ৰতি কিলোগ্ৰামত। "
            f"উপযুক্ত শস্য {crop_local}। অনুমোদিত সাৰ: ইউৰিয়া {urea_kg_ha:.0f}, ডিএপি {dap_kg_ha:.0f}, এমঅপি {mop_kg_ha:.0f} কেজি প্ৰতি হেক্টৰত।"
        ),
        "ur": (
            f"مٹی کا صحت انڈیکس 100 میں سے {overall_shi:.0f} ہے اور حالت {rating_local} ہے۔ پی ایچ {ph:.1f} ہے۔ "
            f"نائٹروجن {nitrogen:.0f}، فاسفورس {phosphorus:.0f}، اور پوٹاشیم {potassium:.0f} ملی گرام فی کلوگرام ہے۔ "
            f"موزوں ترین فصل {crop_local} ہے۔ تجویز کردہ کھاد: یوریا {urea_kg_ha:.0f}، ڈی اے پی {dap_kg_ha:.0f}، ایم او پی {mop_kg_ha:.0f} کلو فی ہیکٹر۔"
        ),
        "es": (
            f"Su puntuación de salud del suelo es {overall_shi:.0f} de 100 ({rating_local}). "
            f"El pH del suelo es {ph:.1f}. Nitrógeno {nitrogen:.0f}, Fósforo {phosphorus:.0f} y Potasio {potassium:.0f} miligramos por kilogramo. "
            f"Cultivo recomendado: {crop_local}. Fertilizante recomendado: Urea {urea_kg_ha:.0f}, DAP {dap_kg_ha:.0f} y MOP {mop_kg_ha:.0f} kilogramos por hectárea."
        ),
        "fr": (
            f"Votre indice de santé du sol est de {overall_shi:.0f} sur 100 ({rating_local}). "
            f"Le pH du sol est de {ph:.1f}. Azote {nitrogen:.0f}, Phosphore {phosphorus:.0f} et Potassium {potassium:.0f} milligrammes par kilogramme. "
            f"Culture recommandée : {crop_local}. Engrais recommandé : Urée {urea_kg_ha:.0f}, DAP {dap_kg_ha:.0f} et MOP {mop_kg_ha:.0f} kilogrammes par hectare."
        ),
        "ar": (
            f"مؤشر صحة التربة هو {overall_shi:.0f} من 100 والحالة {rating_local}. درجة الحموضة {ph:.1f}. "
            f"النيتروجين {nitrogen:.0f} والفوسفور {phosphorus:.0f} والبوتاسيوم {potassium:.0f} مليغرام لكل كيلوغرام. "
            f"المحصول الأنسب هو {crop_local}. التسميد الموصى به: يوريا {urea_kg_ha:.0f}، داب {dap_kg_ha:.0f}، بوتاس {mop_kg_ha:.0f} كيلوغرام لكل هكتار."
        ),
    }
    if lang in templates:
        return templates[lang]
    return (
        f"Your Soil Health Score is {overall_shi:.0f} out of 100, rated {rating_local}. "
        f"Soil pH is {ph:.1f}. Nitrogen is {nitrogen:.0f}, Phosphorus is {phosphorus:.0f}, "
        f"and Potassium is {potassium:.0f} milligrams per kilogram. "
        f"The top recommended crop is {crop_local}. "
        f"Recommended fertilizer application is {urea_kg_ha:.0f} kilograms Urea, "
        f"{dap_kg_ha:.0f} kilograms DAP, and {mop_kg_ha:.0f} kilograms MOP per hectare."
    )


def synthesize_sarvam_tts(text: str, language: str = "en") -> dict[str, Any]:
    """Synthesize speech via Sarvam AI TTS if supported & configured, else return browser TTS fallback."""
    lang = language.lower().split("-")[0]
    if lang not in LANGUAGE_CODES:
        lang = "en"
    target_language_code = LANGUAGE_CODES[lang]
    voice_lang_candidates = VOICE_LANG_CANDIDATES.get(lang, [target_language_code, lang])
    api_key = (settings.SARVAM_API_KEY or "").strip()

    if not api_key or target_language_code not in SARVAM_SUPPORTED_CODES:
        return {
            "provider": "browser_tts_fallback",
            "sarvam_configured": bool(api_key),
            "language": lang,
            "language_code": target_language_code,
            "voice_lang_candidates": voice_lang_candidates,
            "text": text,
            "audio_base64": None,
            "mime_type": None,
        }

    payload = json.dumps(
        {
            "inputs": [text[:500]],
            "target_language_code": target_language_code,
            "speaker": "meera",
            "model": "bulbul:v1",
            "enable_preprocessing": True,
        }
    ).encode("utf-8")

    req = urllib.request.Request(
        settings.SARVAM_TTS_URL,
        data=payload,
        headers={
            "Content-Type": "application/json",
            "api-subscription-key": api_key,
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            body = json.loads(resp.read().decode("utf-8"))
        audios = body.get("audios") or []
        audio_b64 = audios[0] if audios else None
        if not audio_b64:
            raise RuntimeError("Sarvam AI returned empty audio list.")
        return {
            "provider": "sarvam_ai",
            "sarvam_configured": True,
            "language": lang,
            "language_code": target_language_code,
            "voice_lang_candidates": voice_lang_candidates,
            "text": text,
            "audio_base64": audio_b64,
            "mime_type": "audio/wav",
        }
    except Exception as exc:
        return {
            "provider": "browser_tts_fallback",
            "sarvam_configured": True,
            "language": lang,
            "language_code": target_language_code,
            "voice_lang_candidates": voice_lang_candidates,
            "text": text,
            "audio_base64": None,
            "mime_type": None,
            "fallback_reason": f"Sarvam AI request unavailable ({type(exc).__name__}); using device speech fallback.",
        }
