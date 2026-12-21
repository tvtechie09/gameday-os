export const MAX_PHOTO_BYTES = 450_000;
export const EQUIPMENT_CATEGORIES = ["scoreboard", "camera", "audio", "lighting", "network", "display", "weather", "access_control", "concessions", "other", "unknown"] as const;
export type EquipmentCategory = typeof EQUIPMENT_CATEGORIES[number];
export type EquipmentFinding = { category: EquipmentCategory; manufacturer: string | null; model: string | null; count: number | null; visibleLabel: string | null; confidence: "low" | "medium" | "high"; question: string | null };
export type ReviewedFinding = EquipmentFinding & { decision: "confirmed" | "rejected" };

const record = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === "object" && !Array.isArray(x);
const optionalText = (x: unknown, limit: number) => {
  if (x === null) return null;
  if (typeof x !== "string" || x.length > limit) throw new Error("Invalid recognition text.");
  return x.trim() || null;
};
export function parseFindings(input: unknown, requireLabel = true): EquipmentFinding[] {
  if (!Array.isArray(input) || input.length > 12) throw new Error("Invalid findings.");
  return input.map(x => {
    if (!record(x) || !EQUIPMENT_CATEGORIES.some(c => c === x.category) || !["low", "medium", "high"].includes(String(x.confidence))) throw new Error("Invalid finding.");
    if (x.count !== null && (typeof x.count !== "number" || !Number.isInteger(x.count) || x.count < 1 || x.count > 100)) throw new Error("Invalid count.");
    const visibleLabel = optionalText(x.visibleLabel, 200);
    const manufacturer = optionalText(x.manufacturer, 120);
    const model = optionalText(x.model, 120);
    return {
      category: x.category as EquipmentCategory,
      // Automated brand/model claims must have supporting visible label text.
      manufacturer: !requireLabel || visibleLabel ? manufacturer : null,
      model: !requireLabel || visibleLabel ? model : null,
      count: x.count as number | null, visibleLabel,
      confidence: x.confidence as EquipmentFinding["confidence"],
      question: optionalText(x.question, 240)
    };
  });
}
export function parseReview(value: unknown): ReviewedFinding[] {
  const findings = parseFindings(value, false);
  return findings.map((finding, i) => {
    const decision = (value as Record<string, unknown>[])[i].decision;
    if (decision !== "confirmed" && decision !== "rejected") throw new Error("Select a review decision.");
    return { ...finding, decision };
  });
}

// Accept only bounded, single-scan baseline JPEGs from browser canvas.
// Strip APPn and COM segments (including EXIF/GPS); reject extra scans/trailing payload.
export function sanitizeEvidenceJpeg(input: Uint8Array): Uint8Array {
  if (input.length < 12 || input.length > MAX_PHOTO_BYTES || input[0] !== 255 || input[1] !== 216) throw new Error("Use a compressed JPEG photo.");
  const chunks: Uint8Array[] = [input.slice(0, 2)];
  let i = 2;
  let frame = false;
  while (i < input.length) {
    const start = i;
    if (input[i++] !== 255) throw new Error("Invalid JPEG marker.");
    const marker = input[i++];
    if (!(marker === 0xda || marker === 0xc0 || marker === 0xc4 || marker === 0xdb || marker === 0xdd || marker === 0xfe || (marker >= 0xe0 && marker <= 0xef))) throw new Error("Unsupported JPEG format.");
    if (i + 1 >= input.length) throw new Error("Truncated JPEG.");
    const len = input[i] * 256 + input[i + 1];
    if (len < 2 || i + len > input.length) throw new Error("Invalid JPEG segment.");
    const end = i + len;
    if (marker === 0xc0) {
      if (frame || len < 8 || input[i + 2] !== 8) throw new Error("Invalid JPEG frame.");
      const h = input[i + 3] * 256 + input[i + 4], w = input[i + 5] * 256 + input[i + 6];
      if (!w || !h || w > 1600 || h > 1600) throw new Error("Photo dimensions exceed limit.");
      frame = true;
    }
    if (marker === 0xda) {
      if (!frame) throw new Error("Missing JPEG frame.");
      let p = end;
      while (p < input.length - 1) {
        if (input[p++] !== 255) continue;
        const next = input[p++];
        if (next === 0 || (next >= 208 && next <= 215)) continue;
        if (next === 217 && p === input.length) {
          chunks.push(input.slice(start));
          const result = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
          let offset = 0;
          for (const c of chunks) { result.set(c, offset); offset += c.length; }
          return result;
        }
        throw new Error("Unexpected JPEG scan marker or trailing data.");
      }
      throw new Error("Missing JPEG end marker.");
    }
    if (!(marker === 0xfe || (marker >= 0xe0 && marker <= 0xef))) chunks.push(input.slice(start, end));
    i = end;
  }
  throw new Error("Missing JPEG scan.");
}
