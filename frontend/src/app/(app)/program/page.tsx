"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowLeft, ArrowUp, ListPlus, Minus, Plus, Star, X } from "lucide-react";
import { toast } from "sonner";

import Modal from "@/components/Modal";
import PageTransition from "@/components/PageTransition";
import { useLeaveGuard } from "@/hooks/useLeaveGuard";
import { useProgram, useSetProgramActive, useUpsertProgram, useWorkouts } from "@/hooks/useProgram";
import { useCreateWorkout, useWorkoutsFromSheet } from "@/hooks/useWorkoutEditor";
import { todayIso } from "@/lib/formatDate";
import { workoutTitle } from "@/lib/program";
import {
  addRestRule,
  addToRotation,
  cycleSummary,
  DEFAULT_RULE_HOURS,
  formFromProgram,
  isDeloadWeek,
  makeOptional,
  MAX_CYCLE_WEEKS,
  ProgramForm,
  removeFromProgram,
  resizeWeeks,
  sameForm,
  setDeload,
  setWeekRir,
  toUpsertPayload,
  validateForm,
} from "@/lib/programSettings";
import { moved } from "@/lib/workoutForm";
import type { Workout } from "@/types";

import {
  StyledBackBtn,
  StyledBody,
  StyledCard,
  StyledChip,
  StyledChips,
  StyledDateInput,
  StyledError,
  StyledHeader,
  StyledHint,
  StyledIconBtn,
  StyledLabel,
  StyledMuted,
  StyledPage,
  StyledPrimaryBtn,
  StyledQueue,
  StyledQueueItem,
  StyledQueueNameBtn,
  StyledQueuePos,
  StyledRow,
  StyledSaveBar,
  StyledSectionTitle,
  StyledSelect,
  StyledSmallInput,
  StyledSwitch,
  StyledTitle,
  StyledWeekName,
  StyledWeekRow,
  StyledWrapRow,
} from "./styles";

/** Rótulo do treino como a API deduz: o salvo, a última palavra curta do nome ou a inicial. */
function labelOf(w: Pick<Workout, "name" | "label"> | undefined): string {
  if (!w) return "?";
  if (w.label?.trim()) return w.label.trim();
  const words = w.name.trim().split(/\s+/);
  const last = words[words.length - 1] ?? "";
  return last.length <= 3 ? last.toUpperCase() : w.name.trim().charAt(0).toUpperCase();
}

const toInt = (value: string): number | null => {
  if (value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : null;
};

/**
 * Modo programa: ligar/desligar, a fila (criar, abrir para editar, reordenar,
 * opcionais), o ciclo (semanas, RIR alvo, deload, meta semanal) e as regras
 * de descanso entre treinos. A ficha semanal não é tocada aqui.
 */
export default function ProgramSettingsPage() {
  const router = useRouter();
  const program = useProgram();
  const workouts = useWorkouts();
  const upsert = useUpsertProgram();
  const setActive = useSetProgramActive();
  const createWorkout = useCreateWorkout();
  const fromSheet = useWorkoutsFromSheet();

  const [form, setForm] = useState<ProgramForm | null>(null);
  // O que está salvo (ou o formulário vazio, sem programa): base para saber se há mudanças.
  const [baseline, setBaseline] = useState<ProgramForm | null>(null);
  // Sem programa salvo: ligar a chave só abre o formulário; ativa ao salvar.
  const [draftOn, setDraftOn] = useState(false);
  const [newName, setNewName] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [rule, setRule] = useState({ a: "", b: "", hours: String(DEFAULT_RULE_HOURS) });

  useEffect(() => {
    if (program.isSuccess && form === null) {
      const initial = formFromProgram(program.data, todayIso());
      setForm(initial);
      setBaseline(initial);
    }
  }, [program.isSuccess, program.data, form]);

  const byId = useMemo(() => new Map((workouts.data ?? []).map((w) => [w._id, w])), [workouts.data]);

  const existing = program.data ?? null;
  const isOn = existing ? existing.active : draftOn;
  const error = form ? validateForm(form) : null;
  const dirty = !!form && !!baseline && !sameForm(form, baseline);
  const guard = useLeaveGuard(dirty);
  const busy = upsert.isPending || setActive.isPending;

  const update = (patch: Partial<ProgramForm> | ((f: ProgramForm) => ProgramForm)) =>
    setForm((f) => (f ? (typeof patch === "function" ? patch(f) : { ...f, ...patch }) : f));

  const handleToggle = () => {
    if (!existing) {
      setDraftOn((v) => !v);
      return;
    }
    const next = !existing.active;
    setActive.mutate(next, {
      onSuccess: () =>
        toast.success(next ? "Modo programa ativado." : "Modo programa desativado. A ficha semanal volta a valer."),
      onError: (e) => toast.error(e.message || "Não foi possível mudar o modo programa."),
    });
  };

  const save = (then?: () => void) => {
    if (!form || error) return;
    upsert.mutate(toUpsertPayload(form, existing, existing ? existing.active : true), {
      onSuccess: (saved) => {
        toast.success("Programa salvo.");
        setDraftOn(false);
        const fresh = formFromProgram(saved, todayIso());
        setForm(fresh);
        setBaseline(fresh);
        then?.();
      },
      onError: (e) => toast.error(e.message || "Não foi possível salvar o programa."),
    });
  };

  /** Abre o editor do treino; com alterações pendentes, pergunta antes (Salvar / Descartar). */
  const openWorkout = (id: string) => guard.requestLeave(() => router.push(`/program/workouts/${id}`));

  const saveAndLeave = () => {
    if (error) {
      toast.error(error);
      guard.stay();
      return;
    }
    save(guard.leave);
  };

  const discardAndLeave = () => {
    guard.leave();
    if (baseline) setForm(baseline);
  };

  const handleCreate = () => {
    const name = newName.trim();
    if (!name) return;
    createWorkout.mutate(
      { name, ...(newLabel.trim() && { label: newLabel.trim() }) },
      {
        onSuccess: (w) => {
          update((f) => addToRotation(f, w._id));
          setNewName("");
          setNewLabel("");
          toast.success(`${workoutTitle(w.name)} criado e posto na fila. Salve o programa e toque nele para montar.`);
        },
        onError: (e) => toast.error(e.message || "Não foi possível criar o treino."),
      },
    );
  };

  const handleFromSheet = () => {
    fromSheet.mutate(undefined, {
      onSuccess: (created) => {
        update((f) => created.reduce((acc, w) => addToRotation(acc, w._id), f));
        toast.success(`${created.length} ${created.length === 1 ? "treino criado" : "treinos criados"} a partir da ficha, na fila. Salve o programa.`);
      },
      onError: (e) => toast.error(e.message || "Não foi possível criar a partir da ficha."),
    });
  };

  const handleAddRule = () => {
    const hours = toInt(rule.hours);
    if (!rule.a || !rule.b || rule.a === rule.b || hours === null) return;
    update((f) => addRestRule(f, rule.a, rule.b, hours));
    setRule({ a: "", b: "", hours: rule.hours });
  };

  const nameOf = (id: string) => workoutTitle(byId.get(id)?.name ?? "Treino apagado");
  const inProgram = new Set([...(form?.rotation ?? []), ...(form?.optional ?? [])]);
  const others = (workouts.data ?? []).filter((w) => !inProgram.has(w._id));
  const programIds = form ? [...form.rotation, ...form.optional].filter((id) => byId.has(id)) : [];
  const ruleHours = toInt(rule.hours);

  return (
    <PageTransition>
      <StyledPage>
        <StyledHeader>
          <StyledBackBtn onClick={() => guard.requestLeave(() => router.back())} aria-label="Voltar">
            <ArrowLeft size={20} />
          </StyledBackBtn>
          <StyledTitle>Modo programa</StyledTitle>
        </StyledHeader>

        <StyledBody>
          <StyledCard>
            <StyledRow>
              <StyledLabel>Usar o modo programa</StyledLabel>
              <StyledSwitch
                type="button"
                role="switch"
                aria-checked={isOn}
                aria-label="Usar o modo programa"
                $on={isOn}
                disabled={busy || program.isLoading}
                onClick={handleToggle}
              />
            </StyledRow>
            <StyledHint>
              Em vez do dia da semana, o app sugere o próximo treino da sua fila, com a semana do
              ciclo e o RIR alvo. Você monta os treinos como quiser. Sua ficha semanal continua
              salva e volta a valer ao desativar.
            </StyledHint>
          </StyledCard>

          {program.isError && <StyledError>Não foi possível carregar o programa. Verifique a conexão.</StyledError>}

          {form && (existing || draftOn) && (
            <>
              <StyledCard>
                <StyledSectionTitle>Fila de treinos</StyledSectionTitle>
                {form.rotation.length === 0 ? (
                  <StyledHint>Crie um treino ou ponha na fila um dos seus treinos abaixo.</StyledHint>
                ) : (
                  <StyledQueue>
                    {form.rotation.map((id, index) => (
                      <StyledQueueItem key={id}>
                        <StyledQueuePos>{labelOf(byId.get(id))}</StyledQueuePos>
                        <StyledQueueNameBtn type="button" onClick={() => openWorkout(id)}>
                          {nameOf(id)}
                        </StyledQueueNameBtn>
                        <StyledIconBtn type="button" aria-label="Subir" disabled={index === 0} onClick={() => update({ rotation: moved(form.rotation, index, -1) })}>
                          <ArrowUp size={16} />
                        </StyledIconBtn>
                        <StyledIconBtn
                          type="button"
                          aria-label="Descer"
                          disabled={index === form.rotation.length - 1}
                          onClick={() => update({ rotation: moved(form.rotation, index, 1) })}
                        >
                          <ArrowDown size={16} />
                        </StyledIconBtn>
                        <StyledIconBtn type="button" aria-label="Marcar como opcional" onClick={() => update((f) => makeOptional(f, id))}>
                          <Star size={16} />
                        </StyledIconBtn>
                        <StyledIconBtn type="button" aria-label="Tirar do programa" onClick={() => update((f) => removeFromProgram(f, id))}>
                          <X size={16} />
                        </StyledIconBtn>
                      </StyledQueueItem>
                    ))}
                  </StyledQueue>
                )}
                <StyledHint>
                  Toque no nome para editar o treino. ★ marca como opcional (fora da fila).
                </StyledHint>
              </StyledCard>

              <StyledCard>
                <StyledSectionTitle>Opcionais</StyledSectionTitle>
                {form.optional.length === 0 ? (
                  <StyledHint>Nenhum. Opcionais aparecem como opção no dia, sem mudar a ordem da fila.</StyledHint>
                ) : (
                  <StyledQueue>
                    {form.optional.map((id) => (
                      <StyledQueueItem key={id}>
                        <StyledQueuePos>{labelOf(byId.get(id))}</StyledQueuePos>
                        <StyledQueueNameBtn type="button" onClick={() => openWorkout(id)}>
                          {nameOf(id)}
                        </StyledQueueNameBtn>
                        <StyledIconBtn type="button" aria-label="Pôr na fila" onClick={() => update((f) => addToRotation(f, id))}>
                          <ListPlus size={16} />
                        </StyledIconBtn>
                        <StyledIconBtn type="button" aria-label="Tirar do programa" onClick={() => update((f) => removeFromProgram(f, id))}>
                          <X size={16} />
                        </StyledIconBtn>
                      </StyledQueueItem>
                    ))}
                  </StyledQueue>
                )}
              </StyledCard>

              {others.length > 0 && (
                <StyledCard>
                  <StyledSectionTitle>Outros treinos</StyledSectionTitle>
                  <StyledQueue>
                    {others.map((w) => (
                      <StyledQueueItem key={w._id}>
                        <StyledQueuePos>{labelOf(w)}</StyledQueuePos>
                        <StyledQueueNameBtn type="button" onClick={() => openWorkout(w._id)}>
                          {workoutTitle(w.name)}
                        </StyledQueueNameBtn>
                        <StyledIconBtn type="button" aria-label="Pôr na fila" onClick={() => update((f) => addToRotation(f, w._id))}>
                          <ListPlus size={16} />
                        </StyledIconBtn>
                        <StyledIconBtn type="button" aria-label="Marcar como opcional" onClick={() => update((f) => makeOptional(f, w._id))}>
                          <Star size={16} />
                        </StyledIconBtn>
                      </StyledQueueItem>
                    ))}
                  </StyledQueue>
                </StyledCard>
              )}

              <StyledCard>
                <StyledSectionTitle>Novo treino</StyledSectionTitle>
                <StyledDateInput
                  type="text"
                  value={newName}
                  maxLength={60}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Nome (ex.: Força inferior + puxar)"
                  aria-label="Nome do novo treino"
                />
                <StyledWrapRow>
                  <StyledSmallInput
                    type="text"
                    value={newLabel}
                    maxLength={4}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="A"
                    aria-label="Rótulo do novo treino"
                  />
                  <StyledMuted>Rótulo curto (até 4). Sem rótulo, sai do nome.</StyledMuted>
                </StyledWrapRow>
                <StyledChips>
                  <StyledChip type="button" disabled={!newName.trim() || createWorkout.isPending} onClick={handleCreate}>
                    {createWorkout.isPending ? "Criando..." : "+ Criar e pôr na fila"}
                  </StyledChip>
                  <StyledChip type="button" disabled={fromSheet.isPending} onClick={handleFromSheet}>
                    {fromSheet.isPending ? "Criando..." : "Criar a partir da ficha semanal"}
                  </StyledChip>
                </StyledChips>
                <StyledHint>
                  A partir da ficha: cada dia de treino vira um treino (Segunda, Terça...), na mesma
                  ordem, e entra na fila. A ficha continua como está.
                </StyledHint>
              </StyledCard>

              <StyledCard>
                <StyledSectionTitle>Ciclo</StyledSectionTitle>
                <StyledLabel>Início da semana 1</StyledLabel>
                <StyledDateInput
                  type="date"
                  value={form.startDate}
                  onChange={(e) => update({ startDate: e.target.value })}
                  aria-label="Data de início do ciclo"
                />
                <StyledRow>
                  <StyledLabel>Semanas por ciclo</StyledLabel>
                  <StyledWrapRow>
                    <StyledIconBtn
                      type="button"
                      aria-label="Menos uma semana"
                      disabled={form.cycleWeeks <= 1}
                      onClick={() => update((f) => ({ ...f, cycleWeeks: f.cycleWeeks - 1, weeks: resizeWeeks(f.weeks, f.cycleWeeks - 1) }))}
                    >
                      <Minus size={16} />
                    </StyledIconBtn>
                    <StyledLabel>{form.cycleWeeks}</StyledLabel>
                    <StyledIconBtn
                      type="button"
                      aria-label="Mais uma semana"
                      disabled={form.cycleWeeks >= MAX_CYCLE_WEEKS}
                      onClick={() => update((f) => ({ ...f, cycleWeeks: f.cycleWeeks + 1, weeks: resizeWeeks(f.weeks, f.cycleWeeks + 1) }))}
                    >
                      <Plus size={16} />
                    </StyledIconBtn>
                  </StyledWrapRow>
                </StyledRow>
                <StyledHint>{cycleSummary(form)}. RIR alvo vazio = sem alvo na semana.</StyledHint>
                {form.weeks.map((w) => (
                  <StyledWeekRow key={w.week}>
                    <StyledWeekName>Semana {w.week}</StyledWeekName>
                    <StyledMuted>RIR</StyledMuted>
                    <StyledSmallInput
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={10}
                      placeholder="—"
                      value={w.rirMin ?? ""}
                      onChange={(e) => update((f) => ({ ...f, weeks: setWeekRir(f.weeks, w.week, toInt(e.target.value), w.rirMax) }))}
                      aria-label={`Semana ${w.week}: RIR mínimo`}
                    />
                    <StyledMuted>a</StyledMuted>
                    <StyledSmallInput
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={10}
                      placeholder="—"
                      value={w.rirMax ?? ""}
                      onChange={(e) => update((f) => ({ ...f, weeks: setWeekRir(f.weeks, w.week, w.rirMin, toInt(e.target.value)) }))}
                      aria-label={`Semana ${w.week}: RIR máximo`}
                    />
                    <StyledMuted style={{ marginLeft: "auto" }}>Deload</StyledMuted>
                    <StyledSwitch
                      type="button"
                      role="switch"
                      aria-checked={isDeloadWeek(w)}
                      aria-label={`Semana ${w.week}: deload`}
                      $on={isDeloadWeek(w)}
                      onClick={() => update((f) => ({ ...f, weeks: setDeload(f.weeks, w.week, !isDeloadWeek(w)) }))}
                    />
                  </StyledWeekRow>
                ))}
                <StyledHint>No deload, as séries de trabalho caem para 60% e a carga se mantém.</StyledHint>
                <StyledRow>
                  <StyledLabel>Meta de treinos por semana</StyledLabel>
                  <StyledSmallInput
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={14}
                    value={form.weeklySessionTarget}
                    onChange={(e) => update({ weeklySessionTarget: toInt(e.target.value) ?? 0 })}
                    aria-label="Meta de treinos por semana"
                  />
                </StyledRow>
              </StyledCard>

              <StyledCard>
                <StyledSectionTitle>Descanso entre treinos</StyledSectionTitle>
                {form.restRules.length === 0 ? (
                  <StyledHint>Nenhuma regra: qualquer treino pode vir depois de qualquer outro.</StyledHint>
                ) : (
                  <StyledQueue>
                    {form.restRules.map((r, i) => (
                      <StyledQueueItem key={`${r.workoutIds.join("-")}-${i}`}>
                        <StyledQueueNameBtn as="span">
                          {r.workoutIds.map((id) => labelOf(byId.get(id))).join(" ↔ ")} · {r.minHours} h
                        </StyledQueueNameBtn>
                        <StyledIconBtn
                          type="button"
                          aria-label="Apagar regra"
                          onClick={() => update((f) => ({ ...f, restRules: f.restRules.filter((_, j) => j !== i) }))}
                        >
                          <X size={16} />
                        </StyledIconBtn>
                      </StyledQueueItem>
                    ))}
                  </StyledQueue>
                )}
                {programIds.length >= 2 && (
                  <>
                    <StyledWrapRow>
                      <StyledSelect value={rule.a} onChange={(e) => setRule({ ...rule, a: e.target.value })} aria-label="Primeiro treino">
                        <option value="">Treino</option>
                        {programIds.map((id) => (
                          <option key={id} value={id}>
                            {labelOf(byId.get(id))} · {nameOf(id)}
                          </option>
                        ))}
                      </StyledSelect>
                      <StyledSelect value={rule.b} onChange={(e) => setRule({ ...rule, b: e.target.value })} aria-label="Segundo treino">
                        <option value="">Treino</option>
                        {programIds
                          .filter((id) => id !== rule.a)
                          .map((id) => (
                            <option key={id} value={id}>
                              {labelOf(byId.get(id))} · {nameOf(id)}
                            </option>
                          ))}
                      </StyledSelect>
                    </StyledWrapRow>
                    <StyledWrapRow>
                      <StyledSmallInput
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={168}
                        value={rule.hours}
                        onChange={(e) => setRule({ ...rule, hours: e.target.value })}
                        aria-label="Horas mínimas entre os dois"
                      />
                      <StyledMuted>horas no mínimo</StyledMuted>
                      <StyledChip
                        type="button"
                        disabled={!rule.a || !rule.b || ruleHours === null || ruleHours < 1 || ruleHours > 168}
                        onClick={handleAddRule}
                      >
                        + Adicionar regra
                      </StyledChip>
                    </StyledWrapRow>
                  </>
                )}
                <StyledHint>É um aviso forte na tela inicial, não uma trava.</StyledHint>
              </StyledCard>

              <StyledSaveBar className="lu-glass">
                {error && form.rotation.length > 0 && <StyledError>{error}</StyledError>}
                <StyledPrimaryBtn type="button" disabled={!!error || busy || (!!existing && !dirty)} onClick={() => save()}>
                  {upsert.isPending
                    ? "Salvando..."
                    : !existing
                      ? "Ativar modo programa"
                      : dirty
                        ? "Salvar programa"
                        : "Programa salvo"}
                </StyledPrimaryBtn>
              </StyledSaveBar>
            </>
          )}
        </StyledBody>
      </StyledPage>

      <Modal isOpen={guard.pending} onClose={guard.stay} title="Alterações não salvas">
        <StyledHint>Você tem alterações não salvas.</StyledHint>
        {error && <StyledError>{error}</StyledError>}
        <StyledPrimaryBtn type="button" disabled={busy || !!error} onClick={saveAndLeave}>
          {upsert.isPending ? "Salvando..." : existing ? "Salvar" : "Salvar e ativar"}
        </StyledPrimaryBtn>
        <StyledChips>
          <StyledChip type="button" disabled={busy} onClick={discardAndLeave}>
            Descartar
          </StyledChip>
          <StyledChip type="button" onClick={guard.stay}>
            Continuar editando
          </StyledChip>
        </StyledChips>
      </Modal>
    </PageTransition>
  );
}
