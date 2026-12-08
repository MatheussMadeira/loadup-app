import type { Program, UpsertProgramPayload } from "@/types";

import { dayKeyOf } from "./formatDate";

/** Formulário da tela de configurações do modo programa. */
export interface ProgramForm {
  startDate: string;
  /** Fila em ordem (A → B → C). */
  rotation: string[];
  /** Treino opcional (D), fora da fila. */
  optional: string | null;
  /** Regra de 48 h entre o 1º e o 3º da fila (A e C). */
  minGapFirstThird: boolean;
}

export const MIN_GAP_HOURS = 48;

const samePair = (ids: string[], a: string, b: string) =>
  ids.length === 2 && ids.includes(a) && ids.includes(b);

export function formFromProgram(program: Program | null | undefined, today: string): ProgramForm {
  if (!program) {
    return { startDate: today, rotation: [], optional: null, minGapFirstThird: true };
  }
  const rotation = program.rotation.map(String);
  const [first, , third] = rotation;
  return {
    startDate: dayKeyOf(program.startDate),
    rotation,
    optional: program.optional[0] ? String(program.optional[0]) : null,
    minGapFirstThird:
      !!first &&
      !!third &&
      program.restRules.some((r) => samePair(r.workoutIds.map(String), first, third)),
  };
}

export function validateForm(form: ProgramForm): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.startDate)) return "Escolha a data de início do ciclo.";
  if (form.rotation.length === 0) return "Monte a fila com pelo menos um treino.";
  if (form.optional && form.rotation.includes(form.optional)) {
    return "O treino opcional não pode estar também na fila.";
  }
  return null;
}

/**
 * Payload do PUT /program. Leva o ciclo e as semanas que já existem (o PUT
 * sem eles voltaria ao padrão) e preserva as outras regras de descanso: a
 * tela só liga/desliga a de 48 h entre o 1º e o 3º da fila.
 */
export function toUpsertPayload(
  form: ProgramForm,
  existing: Program | null | undefined,
  active: boolean,
): UpsertProgramPayload & { cycleWeeks?: number; weeks?: Program["weeks"] } {
  const [first, , third] = form.rotation;
  const previous = existing ? existing.rotation.map(String) : [];
  const [prevFirst, , prevThird] = previous;
  const otherRules = (existing?.restRules ?? [])
    .map((r) => ({ workoutIds: r.workoutIds.map(String), minHours: r.minHours }))
    .filter(
      (r) =>
        !(prevFirst && prevThird && samePair(r.workoutIds, prevFirst, prevThird)) &&
        !(first && third && samePair(r.workoutIds, first, third)),
    );
  const restRules =
    form.minGapFirstThird && first && third
      ? [...otherRules, { workoutIds: [first, third], minHours: MIN_GAP_HOURS }]
      : otherRules;
  return {
    ...(existing && {
      name: existing.name,
      cycleWeeks: existing.cycleWeeks,
      weeks: existing.weeks.map(({ week, rirMin, rirMax, volumeMultiplier }) => ({
        week,
        rirMin,
        rirMax,
        volumeMultiplier,
      })),
    }),
    startDate: form.startDate,
    rotation: form.rotation,
    optional: form.optional ? [form.optional] : [],
    restRules,
    active,
  };
}

/** Letra da posição na fila: A, B, C… */
export const queueLetter = (index: number) => String.fromCharCode(65 + index);
