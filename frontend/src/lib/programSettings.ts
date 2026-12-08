import type { Program, ProgramWeek, UpsertProgramPayload } from "@/types";

import { dayKeyOf } from "./formatDate";

export interface RestRuleForm {
  workoutIds: string[];
  minHours: number;
}

/** Formulário da tela do modo programa: fila, opcionais, ciclo e regras. */
export interface ProgramForm {
  startDate: string;
  /** Fila em ordem. */
  rotation: string[];
  /** Opcionais: podem ser escolhidos, nunca entram na fila. Quantos quiser. */
  optional: string[];
  cycleWeeks: number;
  weeks: ProgramWeek[];
  /** Intervalo mínimo entre treinos; vazio = nenhuma regra. */
  restRules: RestRuleForm[];
  weeklySessionTarget: number;
}

export const DEFAULT_WEEKS: ProgramWeek[] = [
  { week: 1, rirMin: 3, rirMax: 3, volumeMultiplier: 1 },
  { week: 2, rirMin: 2, rirMax: 2, volumeMultiplier: 1 },
  { week: 3, rirMin: 1, rirMax: 2, volumeMultiplier: 1 },
  { week: 4, rirMin: null, rirMax: null, volumeMultiplier: 0.6 },
];
export const DELOAD_MULTIPLIER = 0.6;
export const DEFAULT_RULE_HOURS = 48;
export const MAX_CYCLE_WEEKS = 12;
export const MAX_PROGRAM_WORKOUTS = 20;
export const MAX_REST_RULES = 30;

const cleanWeek = ({ week, rirMin, rirMax, volumeMultiplier }: ProgramWeek): ProgramWeek => ({
  week,
  rirMin: rirMin ?? null,
  rirMax: rirMax ?? null,
  volumeMultiplier,
});

export function formFromProgram(program: Program | null | undefined, today: string): ProgramForm {
  if (!program) {
    return {
      startDate: today,
      rotation: [],
      optional: [],
      cycleWeeks: DEFAULT_WEEKS.length,
      weeks: DEFAULT_WEEKS.map(cleanWeek),
      restRules: [],
      weeklySessionTarget: 3,
    };
  }
  const weeks = program.weeks.length === program.cycleWeeks
    ? [...program.weeks].sort((a, b) => a.week - b.week).map(cleanWeek)
    : resizeWeeks(program.weeks.map(cleanWeek), program.cycleWeeks);
  return {
    startDate: dayKeyOf(program.startDate),
    rotation: program.rotation.map(String),
    optional: program.optional.map(String),
    cycleWeeks: program.cycleWeeks,
    weeks,
    restRules: program.restRules.map((r) => ({ workoutIds: r.workoutIds.map(String), minHours: r.minHours })),
    weeklySessionTarget: program.weeklySessionTarget ?? 3,
  };
}

/** Semanas 1..n: mantém as que já existem, as novas entram sem RIR e sem deload. */
export function resizeWeeks(weeks: ProgramWeek[], cycleWeeks: number): ProgramWeek[] {
  const byWeek = new Map(weeks.map((w) => [w.week, w]));
  return Array.from({ length: cycleWeeks }, (_, i) => {
    const existing = byWeek.get(i + 1);
    return existing ? cleanWeek(existing) : { week: i + 1, rirMin: null, rirMax: null, volumeMultiplier: 1 };
  });
}

export const isDeloadWeek = (w: Pick<ProgramWeek, "volumeMultiplier">) => w.volumeMultiplier < 1;

/** Liga/desliga o deload de uma semana (volume × 0,6 ou cheio). */
export function setDeload(weeks: ProgramWeek[], week: number, on: boolean): ProgramWeek[] {
  return weeks.map((w) => (w.week === week ? { ...w, volumeMultiplier: on ? DELOAD_MULTIPLIER : 1 } : w));
}

/** RIR alvo da semana; máximo vazio = igual ao mínimo. */
export function setWeekRir(weeks: ProgramWeek[], week: number, rirMin: number | null, rirMax: number | null): ProgramWeek[] {
  return weeks.map((w) => (w.week === week ? { ...w, rirMin, rirMax } : w));
}

/** Põe o treino na fila (tirando dos opcionais). */
export function addToRotation(form: ProgramForm, id: string): ProgramForm {
  if (form.rotation.includes(id)) return form;
  return { ...form, rotation: [...form.rotation, id], optional: form.optional.filter((o) => o !== id) };
}

/** Marca como opcional (sai da fila). */
export function makeOptional(form: ProgramForm, id: string): ProgramForm {
  if (form.optional.includes(id)) return form;
  return { ...form, optional: [...form.optional, id], rotation: form.rotation.filter((r) => r !== id) };
}

/** Tira o treino do programa (fila, opcionais e regras que o citam). O treino continua existindo. */
export function removeFromProgram(form: ProgramForm, id: string): ProgramForm {
  return {
    ...form,
    rotation: form.rotation.filter((r) => r !== id),
    optional: form.optional.filter((o) => o !== id),
    restRules: form.restRules.filter((r) => !r.workoutIds.includes(id)),
  };
}

export function addRestRule(form: ProgramForm, a: string, b: string, minHours: number): ProgramForm {
  const exists = form.restRules.some((r) => r.workoutIds.length === 2 && r.workoutIds.includes(a) && r.workoutIds.includes(b));
  if (a === b || exists) return form;
  return { ...form, restRules: [...form.restRules, { workoutIds: [a, b], minHours }] };
}

export function validateForm(form: ProgramForm): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.startDate)) return "Escolha a data de início do ciclo.";
  if (form.rotation.length === 0) return "Monte a fila com pelo menos um treino.";
  if (form.rotation.length > MAX_PROGRAM_WORKOUTS || form.optional.length > MAX_PROGRAM_WORKOUTS) {
    return `No máximo ${MAX_PROGRAM_WORKOUTS} treinos na fila e ${MAX_PROGRAM_WORKOUTS} opcionais.`;
  }
  if (form.optional.some((o) => form.rotation.includes(o))) return "Um treino opcional não pode estar também na fila.";
  if (!Number.isInteger(form.cycleWeeks) || form.cycleWeeks < 1 || form.cycleWeeks > MAX_CYCLE_WEEKS) {
    return `O ciclo tem de 1 a ${MAX_CYCLE_WEEKS} semanas.`;
  }
  if (form.weeks.length !== form.cycleWeeks) return "Revise as semanas do ciclo.";
  for (const w of form.weeks) {
    for (const v of [w.rirMin, w.rirMax]) {
      if (v !== null && (!Number.isInteger(v) || v < 0 || v > 10)) return `Semana ${w.week}: RIR inteiro entre 0 e 10.`;
    }
    if (w.rirMin !== null && w.rirMax !== null && w.rirMax < w.rirMin) return `Semana ${w.week}: o RIR máximo é menor que o mínimo.`;
  }
  if (form.restRules.length > MAX_REST_RULES) return `No máximo ${MAX_REST_RULES} regras de descanso.`;
  for (const r of form.restRules) {
    if (new Set(r.workoutIds).size < 2) return "Uma regra de descanso precisa de dois treinos diferentes.";
    if (!Number.isInteger(r.minHours) || r.minHours < 1 || r.minHours > 168) return "Intervalo da regra entre 1 e 168 horas.";
  }
  if (!Number.isInteger(form.weeklySessionTarget) || form.weeklySessionTarget < 1 || form.weeklySessionTarget > 14) {
    return "Meta semanal entre 1 e 14 treinos.";
  }
  return null;
}

/** Payload do PUT /program (substitui o programa inteiro). */
export function toUpsertPayload(form: ProgramForm, existing: Program | null | undefined, active: boolean): UpsertProgramPayload {
  return {
    ...(existing && { name: existing.name }),
    startDate: form.startDate,
    cycleWeeks: form.cycleWeeks,
    weeks: form.weeks.map(cleanWeek),
    rotation: form.rotation,
    optional: form.optional,
    restRules: form.restRules.map((r) => ({ workoutIds: [...r.workoutIds], minHours: r.minHours })),
    weeklySessionTarget: form.weeklySessionTarget,
    active,
  };
}

/** Mesmo conteúdo (para saber se há mudança a salvar). */
export function sameForm(a: ProgramForm, b: ProgramForm): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Texto curto do ciclo: "4 semanas, deload na 4ª". */
export function cycleSummary(form: Pick<ProgramForm, "cycleWeeks" | "weeks">): string {
  const deloads = form.weeks.filter(isDeloadWeek).map((w) => `${w.week}ª`);
  const base = `${form.cycleWeeks} ${form.cycleWeeks === 1 ? "semana" : "semanas"}`;
  return deloads.length ? `${base}, deload na ${deloads.join(" e ")}` : `${base}, sem deload`;
}
