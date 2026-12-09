import type { CoachEvent, CoachStatus } from "@/types/coach";

/**
 * Lógica pura do Coach (fase 4): leitura do stream, texto das mensagens e
 * rótulos de uso. Sem React, para testar.
 */

/** Leitor incremental de text/event-stream: um evento por linha `data:`. */
export function createSseParser(onEvent: (event: CoachEvent) => void) {
  let buffer = "";
  const flushLine = (raw: string) => {
    const line = raw.replace(/\r$/, "");
    if (!line.startsWith("data:")) return;
    const data = line.slice(5).trim();
    if (!data) return;
    try {
      onEvent(JSON.parse(data) as CoachEvent);
    } catch {
      // linha incompleta ou inválida: ignora
    }
  };
  return {
    feed(chunk: string) {
      buffer += chunk;
      let index: number;
      while ((index = buffer.indexOf("\n")) >= 0) {
        flushLine(buffer.slice(0, index));
        buffer = buffer.slice(index + 1);
      }
    },
    end() {
      if (buffer) flushLine(buffer);
      buffer = "";
    },
  };
}

export interface Paragraph {
  text: string;
  /** "Atenção: …" (dor, lesão): aparece em amarelo (warn). */
  warn: boolean;
}

/** Parágrafos da resposta; o aviso de dor do prompt começa com "Atenção:". */
export function paragraphs(content: string): Paragraph[] {
  return content
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((text) => ({ text, warn: /^(⚠️?\s*)?atenção\s*:/i.test(text) }));
}

export interface Segment {
  text: string;
  bold: boolean;
}

/** Só **negrito** (o prompt pede para não usar outro markdown). */
export function boldSegments(text: string): Segment[] {
  const out: Segment[] = [];
  const re = /\*\*(.+?)\*\*/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    if (match.index > last) out.push({ text: text.slice(last, match.index), bold: false });
    out.push({ text: match[1], bold: true });
    last = match.index + match[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), bold: false });
  return out;
}

/** "12/20 HOJE" no cabeçalho do Coach. */
export function usageHeader(status: Pick<CoachStatus, "usedToday" | "dailyLimit"> | null | undefined): string | null {
  if (!status) return null;
  return `${status.usedToday}/${status.dailyLimit} HOJE`;
}

/** Valor da linha "Coach IA" no Perfil. */
export function profileCoachValue(status: CoachStatus | null | undefined, loading: boolean): string {
  if (loading && !status) return "…";
  if (!status) return "indisponível";
  if (!status.configured) return "não configurado";
  return `${status.usedToday}/${status.dailyLimit} hoje`;
}

/** Sugestões rápidas em pílulas (ChatIA.dc.html), com o exercício da tela quando houver. */
export function quickSuggestions(exerciseName?: string | null): string[] {
  const base = ["Quanto de carga hoje?", "Boxe me cansou", "Estou com dor"];
  return exerciseName ? [base[0], `Trocar ${exerciseName.toLowerCase()}`, ...base.slice(1)] : base;
}

export const COACH_NOT_CONFIGURED = "Coach ainda não configurado.";
export const COACH_OFFLINE = "Sem conexão: o Coach precisa de internet. O treino continua normal.";

/**
 * Título do cartão de troca: a troca muda o treino de vez (próximas vezes
 * também), então o título nomeia o treino e não fala em "hoje".
 */
export function swapCardLabel(workoutTitle?: string | null): string {
  const title = workoutTitle?.trim();
  if (!title) return "ALTERAR ESTE TREINO?";
  return /^treino\b/i.test(title) ? `ALTERAR O ${title.toUpperCase()}?` : `ALTERAR O TREINO ${title.toUpperCase()}?`;
}
