const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return `${first}${last}`.toUpperCase();
}

/** "35 sessões · desde junho" (ano junto quando não é o atual). */
export function profileSubtitle(sessions: number | undefined, createdAt: string | undefined, now = new Date()): string {
  const parts: string[] = [];
  if (sessions !== undefined) parts.push(sessions === 1 ? "1 sessão" : `${sessions} sessões`);
  if (createdAt) {
    const d = new Date(createdAt);
    if (!Number.isNaN(d.getTime())) {
      const month = MONTHS[d.getMonth()];
      parts.push(d.getFullYear() === now.getFullYear() ? `desde ${month}` : `desde ${month} de ${d.getFullYear()}`);
    }
  }
  return parts.join(" · ");
}
