"""Sarvam AI Regional Voice Synthesis & Localized Advisory Helper.

Supports major Indian and global agricultural languages with Sarvam AI TTS when
SARVAM_API_KEY is configured, and structured localized text fallback for browser
Web Speech synthesis so voice readouts work reliably offline or without keys.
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
    """Create a concise, farmer-friendly readout script across supported languages."""
    lang = language.lower().split("-")[0]
    templates: dict[str, str] = {
        "hi": (
            f"मृदा स्वास्थ्य सूचकांक 100 में से {overall_shi:.0f} है। मिट्टी का पीएच {ph:.1f} है। "
            f"नाइट्रोजन {nitrogen:.0f}, फॉस्फोरस {phosphorus:.0f}, और पोटाश {potassium:.0f} मिलीग्राम प्रति किलोग्राम है। "
            f"सबसे उपयुक्त फसल {top_crop} है। अनुशंसित खाद: यूरिया {urea_kg_ha:.0f}, डीएपी {dap_kg_ha:.0f}, और एमओपी {mop_kg_ha:.0f} किलोग्राम प्रति हेक्टेयर।"
        ),
        "kn": (
            f"ಮಣ್ಣಿನ ಆರೋಗ್ಯ ಸೂಚ್ಯಂಕ 100 ರಲ್ಲಿ {overall_shi:.0f} ಆಗಿದೆ. ಮಣ್ಣಿನ ಪಿಎಚ್ {ph:.1f} ಆಗಿದೆ. "
            f"ಸಾರಜನಕ {nitrogen:.0f}, ರಂಜಕ {phosphorus:.0f}, ಮತ್ತು ಪೊಟ್ಯಾಶ್ {potassium:.0f} ಮಿಲಿಗ್ರಾಂ ಪ್ರತಿ ಕಿಲೋಗ್ರಾಂ ಇದೆ. "
            f"ಅತ್ಯಂತ ಸೂಕ್ತವಾದ ಬೆಳೆ {top_crop}. ಶಿಫಾರಸು ಮಾಡಿದ ಗೊಬ್ಬರ: ಯೂರಿಯಾ {urea_kg_ha:.0f}, ಡಿಎಪಿ {dap_kg_ha:.0f}, ಮತ್ತು ಎಂಒಪಿ {mop_kg_ha:.0f} ಕಿಲೋಗ್ರಾಂ ಪ್ರತಿ ಹೆಕ್ಟೇರ್."
        ),
        "te": (
            f"నేల ఆరోగ్య సూచిక 100 కు {overall_shi:.0f}. నేల పిహెచ్ {ph:.1f}. "
            f"నత్రజని {nitrogen:.0f}, ఫాస్పరస్ {phosphorus:.0f}, పొటాషియం {potassium:.0f} mg/kg. "
            f"అనుకూలమైన పంట {top_crop}. యూరియా {urea_kg_ha:.0f}, డిఎపి {dap_kg_ha:.0f}, ఎంఓపి {mop_kg_ha:.0f} కిలోలు హెక్టారుకు వేయండి."
        ),
        "ta": (
            f"மண் ஆரோக்கிய குறியீடு 100க்கு {overall_shi:.0f}. மண் pH {ph:.1f}. "
            f"நைட்ரஜன் {nitrogen:.0f}, பாஸ்பரஸ் {phosphorus:.0f}, பொட்டாசியம் {potassium:.0f} mg/kg. "
            f"சிறந்த பயிர் {top_crop}. பரிந்துரைக்கப்பட்ட உரம்: யூரியா {urea_kg_ha:.0f}, டிஏபி {dap_kg_ha:.0f}, எம்ஓபி {mop_kg_ha:.0f} கிலோ ஒரு ஹெக்டேருக்கு."
        ),
        "ml": (
            f"മണ്ണിന്റെ ആരോഗ്യ സൂചിക 100-ൽ {overall_shi:.0f} ആണ്. പിഎച്ച് {ph:.1f}. "
            f"നൈട്രജൻ {nitrogen:.0f}, ഫോസ്ഫറസ് {phosphorus:.0f}, പൊട്ടാസ്യം {potassium:.0f} mg/kg. "
            f"ഏറ്റവും അനുയോജ്യമായ വിള {top_crop}. യൂറിയ {urea_kg_ha:.0f}, ഡിഎപി {dap_kg_ha:.0f}, എംഒപി {mop_kg_ha:.0f} കിലോഗ്രാം ഒരു ഹെക്ടറിന്."
        ),
        "mr": (
            f"मृदा आरोग्य निर्देशांक 100 पैकी {overall_shi:.0f} आहे. मातीचा सामू {ph:.1f} आहे. "
            f"नायट्रोजन {nitrogen:.0f}, स्फुरद {phosphorus:.0f}, पालाश {potassium:.0f} mg/kg आहे. "
            f"सर्वोत्तम पीक {top_crop}. शिफारस केलेले खत: युरिया {urea_kg_ha:.0f}, डीएपी {dap_kg_ha:.0f}, एमओपी {mop_kg_ha:.0f} किलो प्रति हेक्टर."
        ),
        "gu": (
            f"જમીન આરોગ્ય સૂચકાંક 100 માંથી {overall_shi:.0f} છે. પીએચ {ph:.1f} છે. "
            f"નાઇટ્રોજન {nitrogen:.0f}, ફોસ્ફરસ {phosphorus:.0f}, પોટાશ {potassium:.0f} mg/kg. "
            f"શ્રેષ્ઠ પાક {top_crop}. ભલામણ કરેલ ખાતર: યુરિયા {urea_kg_ha:.0f}, ડીએપી {dap_kg_ha:.0f}, એમઓપી {mop_kg_ha:.0f} કિલો પ્રતિ હેક્ટર."
        ),
        "bn": (
            f"মাটির স্বাস্থ্য সূচক ১০০-এর মধ্যে {overall_shi:.0f}। পিএইচ {ph:.1f}। "
            f"নাইট্রোজেন {nitrogen:.0f}, ফসফরাস {phosphorus:.0f}, পটাশিয়াম {potassium:.0f} mg/kg। "
            f"উপযুক্ত ফসল {top_crop}। সার: ইউরিয়া {urea_kg_ha:.0f}, ডিএপি {dap_kg_ha:.0f}, এমওপি {mop_kg_ha:.0f} কেজি প্রতি হেক্টরে।"
        ),
        "pa": (
            f"ਮਿੱਟੀ ਸਿਹਤ ਸੂਚਕਾਂਕ 100 ਵਿੱਚੋਂ {overall_shi:.0f} ਹੈ। ਪੀਐਚ {ph:.1f} ਹੈ। "
            f"ਨਾਈਟ੍ਰੋਜਨ {nitrogen:.0f}, ਫਾਸਫੋਰਸ {phosphorus:.0f}, ਪੋਟਾਸ਼ {potassium:.0f} mg/kg। "
            f"ਸਭ ਤੋਂ ਵਧੀਆ ਫ਼ਸਲ {top_crop}। ਖਾਦ: ਯੂਰੀਆ {urea_kg_ha:.0f}, ਡੀਏਪੀ {dap_kg_ha:.0f}, ਐਮਓਪੀ {mop_kg_ha:.0f} ਕਿਲੋ ਪ੍ਰਤੀ ਹੈਕਟੇਅਰ।"
        ),
        "or": (
            f"ମୃତ୍ତିକା ସ୍ୱାସ୍ଥ୍ୟ ସୂଚକାଙ୍କ 100 ରୁ {overall_shi:.0f}। pH {ph:.1f}। "
            f"ଯବକ୍ଷାରଜାନ {nitrogen:.0f}, ଫସଫରସ୍ {phosphorus:.0f}, ପଟାସ୍ {potassium:.0f} mg/kg। "
            f"ଉପଯୁକ୍ତ ଫସଲ {top_crop}। ସାର: ୟୁରିଆ {urea_kg_ha:.0f}, ଡିଏପି {dap_kg_ha:.0f}, ଏମଓପି {mop_kg_ha:.0f} କିଲୋ ପ୍ରତି ହେକ୍ଟର।"
        ),
        "as": (
            f"মাটিৰ স্বাস্থ্য সূচকাংক ১০০ ৰ ভিতৰত {overall_shi:.0f}। pH {ph:.1f}। "
            f"নাইট্ৰজেন {nitrogen:.0f}, ফছফৰাছ {phosphorus:.0f}, পটাছিয়াম {potassium:.0f} mg/kg। "
            f"উপযুক্ত শস্য {top_crop}। ইউৰিয়া {urea_kg_ha:.0f}, ডিএপি {dap_kg_ha:.0f}, এমঅপি {mop_kg_ha:.0f} কেজি প্ৰতি হেক্টৰত।"
        ),
        "ur": (
            f"مٹی کا صحت انڈیکس 100 میں سے {overall_shi:.0f} ہے۔ پی ایچ {ph:.1f} ہے۔ "
            f"نائٹروجن {nitrogen:.0f}، فاسفورس {phosphorus:.0f}، اور پوٹاشیم {potassium:.0f} mg/kg ہے۔ "
            f"موزوں ترین فصل {top_crop} ہے۔ کھاد: یوریا {urea_kg_ha:.0f}، ڈی اے پی {dap_kg_ha:.0f}، ایم او پی {mop_kg_ha:.0f} کلو فی ہیکٹر۔"
        ),
        "es": (
            f"Su índice de salud del suelo es {overall_shi:.0f} de 100 ({rating}). "
            f"pH {ph:.1f}. Nitrógeno {nitrogen:.0f}, Fósforo {phosphorus:.0f}, Potasio {potassium:.0f} mg/kg. "
            f"Cultivo recomendado: {top_crop}. Dosis: Urea {urea_kg_ha:.0f}, DAP {dap_kg_ha:.0f}, MOP {mop_kg_ha:.0f} kg/ha."
        ),
        "fr": (
            f"Votre indice de santé du sol est {overall_shi:.0f} sur 100 ({rating}). "
            f"pH {ph:.1f}. Azote {nitrogen:.0f}, Phosphore {phosphorus:.0f}, Potassium {potassium:.0f} mg/kg. "
            f"Culture recommandée : {top_crop}. Engrais : Urée {urea_kg_ha:.0f}, DAP {dap_kg_ha:.0f}, MOP {mop_kg_ha:.0f} kg/ha."
        ),
        "ar": (
            f"مؤشر صحة التربة هو {overall_shi:.0f} من 100. درجة الحموضة {ph:.1f}. "
            f"النيتروجين {nitrogen:.0f} والفوسفور {phosphorus:.0f} والبوتاسيوم {potassium:.0f} ملغم/كغم. "
            f"المحصول الأنسب هو {top_crop}. التسميد: يوريا {urea_kg_ha:.0f}، داب {dap_kg_ha:.0f}، بوتاس {mop_kg_ha:.0f} كغم/هكتار."
        ),
    }
    if lang in templates:
        return templates[lang]
    return (
        f"Your Soil Health Index is {overall_shi:.0f} out of 100, rated {rating}. "
        f"Soil pH is {ph:.1f}. Nitrogen is {nitrogen:.0f}, Phosphorus is {phosphorus:.0f}, "
        f"and Potassium is {potassium:.0f} milligrams per kilogram. "
        f"The top recommended crop is {top_crop}. "
        f"Recommended fertilizer application is {urea_kg_ha:.0f} kilograms Urea, "
        f"{dap_kg_ha:.0f} kilograms DAP, and {mop_kg_ha:.0f} kilograms MOP per hectare."
    )


def synthesize_sarvam_tts(text: str, language: str = "en") -> dict[str, Any]:
    """Synthesize speech via Sarvam AI TTS if supported & configured, else return browser TTS fallback."""
    lang = language.lower().split("-")[0]
    if lang not in LANGUAGE_CODES:
        lang = "en"
    target_language_code = LANGUAGE_CODES[lang]
    api_key = (settings.SARVAM_API_KEY or "").strip()

    if not api_key or target_language_code not in SARVAM_SUPPORTED_CODES:
        return {
            "provider": "browser_tts_fallback",
            "sarvam_configured": bool(api_key),
            "language": lang,
            "language_code": target_language_code,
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
            "text": text,
            "audio_base64": None,
            "mime_type": None,
            "fallback_reason": f"Sarvam AI request unavailable ({type(exc).__name__}); using device speech fallback.",
        }
