/**
 * Marcas do calendário do histórico: feito (brand com check), perdido
 * (vermelho), boxe (marcador próprio) e futuro (sem marca). Feito e boxe vêm
 * do /history (sessões concluídas e atividades); "perdido" só existe na ficha
 * semanal, onde o dia de treino é fixo: no modo programa não há dia marcado
 * para treinar, então nada vira "perdido".
 */
export interface DayMark {
  day: string;
  done: boolean;
  missed: boolean;
  boxing: boolean;
  future: boolean;
  today: boolean;
}

export function monthDays(year: number, month: number): string[] {
  const count = new Date(year, month, 0).getDate();
  const mm = String(month).padStart(2, "0");
  return Array.from({ length: count }, (_, i) => `${year}-${mm}-${String(i + 1).padStart(2, "0")}`);
}

export function calendarMarks(input: {
  year: number;
  month: number;
  today: string;
  sessions: Array<{ day: string; status: string }>;
  activities?: Array<{ day: string; type: string }>;
  /** Ficha semanal: dias com treino planejado (YYYY-MM-DD). Ausente no modo programa. */
  plannedTraining?: ReadonlySet<string> | null;
}): DayMark[] {
  const done = new Set(input.sessions.filter((s) => s.status === "completed").map((s) => s.day));
  const boxing = new Set((input.activities ?? []).filter((a) => a.type === "boxing").map((a) => a.day));
  return monthDays(input.year, input.month).map((day) => {
    const future = day > input.today;
    const isDone = done.has(day);
    const isBoxing = boxing.has(day);
    return {
      day,
      done: isDone,
      boxing: isBoxing,
      future,
      today: day === input.today,
      missed: !future && day < input.today && !isDone && !isBoxing && Boolean(input.plannedTraining?.has(day)),
    };
  });
}

/** Rótulo acessível do dia ("3: feito, boxe"). */
export function dayMarkLabel(mark: DayMark): string {
  const parts = [mark.done && "treino feito", mark.boxing && "boxe", mark.missed && "treino perdido", mark.today && "hoje"].filter(Boolean);
  const n = Number(mark.day.slice(8));
  return parts.length ? `${n}: ${parts.join(", ")}` : String(n);
}
