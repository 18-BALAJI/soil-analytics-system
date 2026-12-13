export interface ParsedSoilHealthCard {
  sample_code?: string;
  farm_field?: string;
  nitrogen?: string;
  phosphorus?: string;
  potassium?: string;
  ph?: string;
  organic_matter?: string;
  moisture?: string;
  conversionsApplied: string[];
  extractedFields: string[];
}

function parseNutrientLine(
  raw: string,
  patterns: RegExp[],
): { value?: string; convertedFromKgHa: boolean } {
  for (const rx of patterns) {
    const match = raw.match(rx);
    if (match?.[1]) {
      const numeric = Number(match[1]);
      if (!Number.isFinite(numeric)) continue;
      const unit = (match[2] || "").toLowerCase().replace(/\s+/g, "");
      if (unit === "kg/ha") {
        // Standard 0-15 cm furrow-slice conversion: 1 ha soil ≈ 2.24e6 kg => mg/kg = kg/ha / 2.24
        return {
          value: String(Math.round((numeric / 2.24) * 10) / 10),
          convertedFromKgHa: true,
        };
      }
      return { value: String(numeric), convertedFromKgHa: false };
    }
  }
  return { convertedFromKgHa: false };
}

export function parseSoilHealthCardText(raw: string): ParsedSoilHealthCard {
  const conversionsApplied: string[] = [];
  const extractedFields: string[] = [];

  const grabText = (patterns: RegExp[]) => {
    for (const rx of patterns) {
      const match = raw.match(rx);
      if (match?.[1]) {
        const cleaned = match[1].trim();
        if (cleaned) return cleaned;
      }
    }
    return undefined;
  };

  const sample_code = grabText([
    /\bsample\s*(?:id|code|#)[ \t]*[:=\-][ \t]*([^\r\n|;]+)/i,
    /\bsample[ \t]*:[ \t]*([^\r\n|;]+)/i,
  ]);
  if (sample_code) extractedFields.push("Sample ID");

  const farm_field = grabText([
    /\b(?:farm\s*\/?\s*field(?:\s*name)?|field\s*name|village|location|plot|block)[ \t]*[:=\-][ \t]*([^\r\n|;]+)/i,
    /\bfarmer(?:\s*name)?[ \t]*[:=\-][ \t]*([^\r\n|;]+)/i,
  ]);
  if (farm_field) extractedFields.push("Farm/Field");

  const nParsed = parseNutrientLine(raw, [
    /(?:available[ \t]+)?nitrogen(?:[ \t]*\([ \t]*n[ \t]*\))?[ \t]*[:=\-]?[ \t]*(\d+(?:\.\d+)?)[ \t]*(kg[ \t]*\/[ \t]*ha|mg[ \t]*\/[ \t]*kg|ppm)?/i,
    /\bn\b[ \t]*[:=\-][ \t]*(\d+(?:\.\d+)?)[ \t]*(kg[ \t]*\/[ \t]*ha|mg[ \t]*\/[ \t]*kg|ppm)?/i,
  ]);
  if (nParsed.value) extractedFields.push("Nitrogen");

  const pParsed = parseNutrientLine(raw, [
    /(?:available[ \t]+)?(?:phosphorus|phosphate|phos)(?:[ \t]*\([ \t]*p(?:2o5)?[ \t]*\))?[ \t]*[:=\-]?[ \t]*(\d+(?:\.\d+)?)[ \t]*(kg[ \t]*\/[ \t]*ha|mg[ \t]*\/[ \t]*kg|ppm)?/i,
    /\bp\b[ \t]*[:=\-][ \t]*(\d+(?:\.\d+)?)[ \t]*(kg[ \t]*\/[ \t]*ha|mg[ \t]*\/[ \t]*kg|ppm)?/i,
  ]);
  if (pParsed.value) extractedFields.push("Phosphorus");

  const kParsed = parseNutrientLine(raw, [
    /(?:available[ \t]+|exchangeable[ \t]+)?(?:potassium|potash)(?:[ \t]*\([ \t]*k(?:2o)?[ \t]*\))?[ \t]*[:=\-]?[ \t]*(\d+(?:\.\d+)?)[ \t]*(kg[ \t]*\/[ \t]*ha|mg[ \t]*\/[ \t]*kg|ppm)?/i,
    /\bk\b[ \t]*[:=\-][ \t]*(\d+(?:\.\d+)?)[ \t]*(kg[ \t]*\/[ \t]*ha|mg[ \t]*\/[ \t]*kg|ppm)?/i,
  ]);
  if (kParsed.value) extractedFields.push("Potassium");

  if (nParsed.convertedFromKgHa || pParsed.convertedFromKgHa || kParsed.convertedFromKgHa) {
    conversionsApplied.push("NPK kg/ha converted to mg/kg (÷ 2.24 furrow-slice factor)");
  }

  const phMatch = raw.match(/(?:soil[ \t]+)?\bpH\b[ \t]*[:=\-]?[ \t]*(\d+(?:\.\d+)?)/i);
  const ph = phMatch?.[1];
  if (ph) extractedFields.push("pH");

  const omMatch = raw.match(
    /(?:organic[ \t]+matter|\bOM\b)(?:[ \t]*\([ \t]*OM[ \t]*\))?[ \t]*[:=\-]?[ \t]*(\d+(?:\.\d+)?)[ \t]*%?/i,
  );
  const ocMatch = raw.match(
    /(?:organic[ \t]+carbon|\bOC\b)(?:[ \t]*\([ \t]*OC[ \t]*\))?[ \t]*[:=\-]?[ \t]*(\d+(?:\.\d+)?)[ \t]*%?/i,
  );
  let organic_matter = omMatch?.[1];
  if (!organic_matter && ocMatch?.[1]) {
    const ocVal = Number(ocMatch[1]);
    if (Number.isFinite(ocVal)) {
      organic_matter = (ocVal * 1.724).toFixed(2);
      conversionsApplied.push(`Organic Carbon (${ocVal}%) converted to Organic Matter (${organic_matter}% via ×1.724)`);
    }
  }
  if (organic_matter) extractedFields.push("Organic Matter");

  const moistMatch = raw.match(
    /(?:soil[ \t]+)?(?:moisture|water(?:\s*content)?)\b[ \t]*[:=\-]?[ \t]*(\d+(?:\.\d+)?)[ \t]*%?/i,
  );
  const moisture = moistMatch?.[1];
  if (moisture) extractedFields.push("Moisture");

  return {
    sample_code,
    farm_field,
    nitrogen: nParsed.value,
    phosphorus: pParsed.value,
    potassium: kParsed.value,
    ph,
    organic_matter,
    moisture,
    conversionsApplied,
    extractedFields,
  };
}
