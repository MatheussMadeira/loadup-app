export function formatShortDate(dateStr: string): string {
  return new Date(`${dayKeyOf(dateStr)}T12:00:00`).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
  });
}

export function formatFullDate(dateStr: string): string {
  // Uma string "YYYY-MM-DD" pura é interpretada como meia-noite UTC; em
  // fusos atrás do UTC (ex.: America/Sao_Paulo) isso vira o dia anterior ao
  // converter pro horário local na hora de exibir. Ancorar o dia (de SP, ver
  // dayKeyOf) ao meio-dia local evita cruzar a virada em qualquer fuso.
  const safeDate = new Date(`${dayKeyOf(dateStr)}T12:00:00`);
  return safeDate.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** Dia de hoje (YYYY-MM-DD) no relógio do aparelho, não em UTC. */
export function todayIso(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/**
 * Dia (YYYY-MM-DD) de uma data vinda da API. A API manda o dia de São Paulo
 * já com o deslocamento ("2026-12-01T00:00:00-03:00"), então o prefixo é o
 * dia certo. Passar por new Date() e getDate() dependeria do fuso do
 * aparelho: em UTC-4 aquele instante ainda é dia 30.
 */
export function dayKeyOf(dateStr: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(dateStr)) return dateStr.slice(0, 10);
  return todayIso(new Date(dateStr));
}

/** Número do dia do mês de uma data vinda da API (ver dayKeyOf). */
export function dayNumberOf(dateStr: string): number {
  return Number(dayKeyOf(dateStr).slice(8, 10));
}
