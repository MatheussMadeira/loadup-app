/** "2:14" (ou "12:05"). */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** "termina às 15:42" no fuso do aparelho. */
export function endsAtLabel(targetTime: number): string {
  const d = new Date(targetTime);
  return `termina às ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Leitura do anel para leitores de tela: "Faltam 2 minutos e 14 segundos de 3 minutos". */
export function restAriaLabel(left: number, total: number): string {
  const part = (s: number) => {
    const m = Math.floor(s / 60);
    const r = Math.round(s % 60);
    const mm = m ? `${m} ${m === 1 ? "minuto" : "minutos"}` : "";
    const ss = r ? `${r} ${r === 1 ? "segundo" : "segundos"}` : "";
    return [mm, ss].filter(Boolean).join(" e ") || "0 segundos";
  };
  return `Faltam ${part(left)} de ${part(total)}`;
}
