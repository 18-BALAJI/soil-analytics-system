import type React from "react";
import { advisoryApi } from "./api";
import type { AppLanguage } from "./i18n";

export interface SoilSpeechMeasurements {
  nitrogen: number;
  phosphorus: number;
  potassium: number;
  ph: number;
  organic_matter: number;
  moisture: number;
}

export interface LocalizedSpeechResult {
  mode: "sarvam" | "browser" | "transcript_only";
  text: string;
  languageCode: string;
  noteKey: string;
}

async function resolveSpeechVoices(synth: SpeechSynthesis): Promise<SpeechSynthesisVoice[]> {
  const existing = synth.getVoices();
  if (existing.length > 0) return existing;

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      synth.removeEventListener?.("voiceschanged", handleChange);
      resolve(synth.getVoices());
    };
    const handleChange = () => finish();
    synth.addEventListener?.("voiceschanged", handleChange);
    window.setTimeout(finish, 350);
  });
}

function pickBestVoice(
  voices: SpeechSynthesisVoice[],
  candidates: string[],
): SpeechSynthesisVoice | undefined {
  const normalizedCandidates = candidates.map((c) => c.toLowerCase());

  // 1. Exact BCP-47 tag match in candidate order
  for (const cand of normalizedCandidates) {
    const exact = voices.find((v) => v.lang.toLowerCase() === cand);
    if (exact) return exact;
  }

  // 2. Same primary language subtag match (e.g. "or-IN" / "or" / "hi-IN" -> "hi")
  const primaryTags = normalizedCandidates.map((c) => c.split("-")[0]);
  for (const tag of primaryTags) {
    const prefix = voices.find(
      (v) => v.lang.toLowerCase() === tag || v.lang.toLowerCase().startsWith(`${tag}-`),
    );
    if (prefix) return prefix;
  }

  return undefined;
}

export function stopLocalizedAdvisory(audioRef?: React.MutableRefObject<HTMLAudioElement | null>) {
  if (audioRef?.current) {
    audioRef.current.pause();
    audioRef.current = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

export async function playLocalizedAdvisory(params: {
  measurements: SoilSpeechMeasurements;
  language: AppLanguage;
  audioRef?: React.MutableRefObject<HTMLAudioElement | null>;
  onEnd?: () => void;
}): Promise<LocalizedSpeechResult> {
  const { measurements, language, audioRef, onEnd } = params;
  stopLocalizedAdvisory(audioRef);

  const res = await advisoryApi.speak({
    ...measurements,
    language,
  });

  if (res.audio_base64) {
    const audio = new Audio(`data:${res.mime_type || "audio/wav"};base64,${res.audio_base64}`);
    if (audioRef) audioRef.current = audio;
    audio.onended = () => onEnd?.();
    audio.onerror = () => onEnd?.();
    await audio.play();
    return {
      mode: "sarvam",
      text: res.text,
      languageCode: res.language_code,
      noteKey: "Playing your voice summary.",
    };
  }

  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    const synth = window.speechSynthesis;
    const voices = await resolveSpeechVoices(synth);
    const candidates =
      res.voice_lang_candidates && res.voice_lang_candidates.length > 0
        ? res.voice_lang_candidates
        : [res.language_code, language];
    const matchedVoice = pickBestVoice(voices, candidates);

    const utter = new SpeechSynthesisUtterance(res.text);
    utter.lang = matchedVoice?.lang || candidates[0] || res.language_code;
    if (matchedVoice) {
      utter.voice = matchedVoice;
    }
    utter.rate = 0.95;
    utter.onend = () => onEnd?.();
    utter.onerror = () => onEnd?.();
    synth.speak(utter);

    if (matchedVoice) {
      return {
        mode: "browser",
        text: res.text,
        languageCode: matchedVoice.lang,
        noteKey: "Playing voice summary on your device.",
      };
    }

    onEnd?.();
    return {
      mode: "transcript_only",
      text: res.text,
      languageCode: res.language_code,
      noteKey:
        "Device speech voice is unavailable for this language — read the localized summary below.",
    };
  }

  onEnd?.();
  return {
    mode: "transcript_only",
    text: res.text,
    languageCode: res.language_code,
    noteKey:
      "Device speech voice is unavailable for this language — read the localized summary below.",
  };
}
