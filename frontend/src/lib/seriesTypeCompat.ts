/**
 * Fase 2e: a API passa a usar os tipos de série novos (warmup, adaptation,
 * work, drop, failure). As telas atuais só conhecem os antigos (warm-up,
 * adjustment, working) até a fase R, que troca o visual. Aqui as respostas
 * voltam para os nomes antigos: drop set e até a falha aparecem como série de
 * trabalho, que é o que eles são para a tela de hoje.
 */
const TO_LEGACY: Record<string, string> = {
  warmup: "warm-up",
  adaptation: "adjustment",
  work: "working",
  drop: "working",
  failure: "working",
};

const KEYS = new Set(["type", "seriesType"]);

export function legacySeriesTypes<T>(value: T): T {
  if (Array.isArray(value)) return value.map(legacySeriesTypes) as unknown as T;
  if (value === null || typeof value !== "object") return value;
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
    out[key] = KEYS.has(key) && typeof v === "string" && v in TO_LEGACY ? TO_LEGACY[v] : legacySeriesTypes(v);
  }
  return out as T;
}
