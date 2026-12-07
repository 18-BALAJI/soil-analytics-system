"""Sarvam AI Regional Voice Synthesis & Localized Advisory Helper.

Supports English (en-IN), Hindi (hi-IN), and Kannada (kn-IN).
Calls Sarvam AI TTS API when SARVAM_API_KEY is configured; otherwise returns
a structured localized text payload with provider='browser_tts_fallback' so the
mobile PWA can read results aloud via Web Speech synthesis without failing.
"""

from __future__ import annotations

import json
import urllib.error
import urllib.request
from typing import Any

from backend.app.core.config import settings


LANGUAGE_CODES = {
    "en": "en-IN",
    "hi": "hi-IN",
    "kn": "kn-IN",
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
    """Create a concise, farmer-friendly readout script in English, Hindi, or Kannada."""
    lang = language.lower().split("-")[0]
    if lang == "hi":
        return (
            f"मृदा स्वास्थ्य सूचकांक 100 में से {overall_shi:.0f} है। "
            f"मिट्टी का पीएच {ph:.1f} है। नाइट्रोजन {nitrogen:.0f}, "
            f"फॉस्फोरस {phosphorus:.0f}, और पोटाश {potassium:.0f} मिलीग्राम प्रति किलोग्राम है। "
            f"सबसे उपयुक्त फसल {top_crop} है। "
            f"अनुशंसित खाद: यूरिया {urea_kg_ha:.0f}, डीएपी {dap_kg_ha:.0f}, और एमओपी {mop_kg_ha:.0f} किलोग्राम प्रति हेक्टेयर।"
        )
    if lang == "kn":
        return (
            f"ಮಣ್ಣಿನ ಆರೋಗ್ಯ ಸೂಚ್ಯಂಕ 100 ರಲ್ಲಿ {overall_shi:.0f} ಆಗಿದೆ. "
            f"ಮಣ್ಣಿನ ಪಿಎಚ್ {ph:.1f} ಆಗಿದೆ. ಸಾರಜನಕ {nitrogen:.0f}, "
            f"ರಂಜಕ {phosphorus:.0f}, ಮತ್ತು ಪೊಟ್ಯಾಶ್ {potassium:.0f} ಮಿಲಿಗ್ರಾಂ ಪ್ರತಿ ಕಿಲೋಗ್ರಾಂ ಇದೆ. "
            f"ಅತ್ಯಂತ ಸೂಕ್ತವಾದ ಬೆಳೆ {top_crop}. "
            f"ಶಿಫಾರಸು ಮಾಡಿದ ಗೊಬ್ಬರ: ಯೂರಿಯಾ {urea_kg_ha:.0f}, ಡಿಎಪಿ {dap_kg_ha:.0f}, ಮತ್ತು ಎಂಒಪಿ {mop_kg_ha:.0f} ಕಿಲೋಗ್ರಾಂ ಪ್ರತಿ ಹೆಕ್ಟೇರ್."
        )
    return (
        f"Your Soil Health Index is {overall_shi:.0f} out of 100, rated {rating}. "
        f"Soil pH is {ph:.1f}. Nitrogen is {nitrogen:.0f}, Phosphorus is {phosphorus:.0f}, "
        f"and Potassium is {potassium:.0f} milligrams per kilogram. "
        f"The top recommended crop is {top_crop}. "
        f"Recommended fertilizer application is {urea_kg_ha:.0f} kilograms Urea, "
        f"{dap_kg_ha:.0f} kilograms DAP, and {mop_kg_ha:.0f} kilograms MOP per hectare."
    )


def synthesize_sarvam_tts(text: str, language: str = "en") -> dict[str, Any]:
    """Synthesize speech via Sarvam AI TTS if configured, else return browser TTS fallback."""
    lang = language.lower().split("-")[0]
    if lang not in LANGUAGE_CODES:
        lang = "en"
    target_language_code = LANGUAGE_CODES[lang]
    api_key = (settings.SARVAM_API_KEY or "").strip()

    if not api_key:
        return {
            "provider": "browser_tts_fallback",
            "sarvam_configured": False,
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
            "speaker": "meera" if lang != "en" else "meera",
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
