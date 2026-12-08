"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowLeft, ArrowUp, X } from "lucide-react";
import { toast } from "sonner";

import PageTransition from "@/components/PageTransition";
import {
  useProgram,
  useSetProgramActive,
  useUpsertProgram,
  useWorkouts,
} from "@/hooks/useProgram";
import { todayIso } from "@/lib/formatDate";
import { workoutTitle } from "@/lib/program";
import {
  formFromProgram,
  MIN_GAP_HOURS,
  ProgramForm,
  queueLetter,
  toUpsertPayload,
  validateForm,
} from "@/lib/programSettings";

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
  StyledPage,
  StyledPrimaryBtn,
  StyledQueue,
  StyledQueueItem,
  StyledQueueName,
  StyledQueuePos,
  StyledRow,
  StyledSectionTitle,
  StyledSwitch,
  StyledTitle,
} from "./styles";

/**
 * Configurações do modo programa: ligar/desligar, início do ciclo e a fila
 * de treinos (A, B, C e o D opcional). A ficha semanal não é tocada aqui:
 * desligar o modo programa volta o app para ela como estava.
 */
export default function ProgramSettingsPage() {
  const router = useRouter();
  const program = useProgram();
  const workouts = useWorkouts();
  const upsert = useUpsertProgram();
  const setActive = useSetProgramActive();

  const [form, setForm] = useState<ProgramForm | null>(null);
  // Sem programa salvo: ligar a chave só abre o formulário; ativa ao salvar.
  const [draftOn, setDraftOn] = useState(false);

  useEffect(() => {
    if (program.isSuccess && form === null) setForm(formFromProgram(program.data, todayIso()));
  }, [program.isSuccess, program.data, form]);

  const names = useMemo(
    () => new Map((workouts.data ?? []).map((w) => [w._id, w.name])),
    [workouts.data],
  );

  const existing = program.data ?? null;
  // Sem treinos e sem programa: explica o modo em vez de mostrar listas vazias.
  const noWorkouts = workouts.isSuccess && workouts.data.length === 0 && !existing;
  const isOn = existing ? existing.active : draftOn;
  const error = form ? validateForm(form) : null;
  const busy = upsert.isPending || setActive.isPending;
  const deloadWeeks = existing
    ? existing.weeks.filter((w) => w.volumeMultiplier < 1).map((w) => w.week)
    : [4];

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

  const handleSave = () => {
    if (!form || error) return;
    upsert.mutate(toUpsertPayload(form, existing, existing ? existing.active : true), {
      onSuccess: () => {
        toast.success("Programa salvo.");
        setDraftOn(false);
      },
      onError: (e) => toast.error(e.message || "Não foi possível salvar o programa."),
    });
  };

  const update = (patch: Partial<ProgramForm>) => setForm((f) => (f ? { ...f, ...patch } : f));

  const move = (index: number, delta: number) => {
    if (!form) return;
    const rotation = [...form.rotation];
    const target = index + delta;
    if (target < 0 || target >= rotation.length) return;
    [rotation[index], rotation[target]] = [rotation[target], rotation[index]];
    update({ rotation });
  };

  const available = (workouts.data ?? []).filter(
    (w) => !form?.rotation.includes(w._id) && form?.optional !== w._id,
  );
  const nameOf = (id: string) => workoutTitle(names.get(id) ?? "?");

  return (
    <PageTransition>
      <StyledPage>
        <StyledHeader>
          <StyledBackBtn onClick={() => router.back()} aria-label="Voltar">
            <ArrowLeft size={20} />
          </StyledBackBtn>
          <StyledTitle>Modo programa</StyledTitle>
        </StyledHeader>

        <StyledBody>
          {noWorkouts ? (
            <StyledCard>
              <StyledSectionTitle>O que é o modo programa</StyledSectionTitle>
              <StyledHint>
                Em vez de um treino fixo por dia da semana, o app sugere o próximo de uma fila
                (A → B → C), com semanas de ciclo, RIR alvo e deload.
              </StyledHint>
              <StyledHint>
                Para começar, sua conta precisa ter os treinos do programa. Ainda não há nenhum;
                quando eles forem criados, você monta a fila aqui. Até lá, sua ficha semanal
                continua valendo.
              </StyledHint>
            </StyledCard>
          ) : (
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
              Em vez do dia da semana, o app sugere o próximo treino da fila (A → B → C), com a
              semana do ciclo e o RIR alvo. Sua ficha semanal continua salva e volta a valer ao
              desativar.
            </StyledHint>
          </StyledCard>
          )}

          {program.isError && (
            <StyledError>Não foi possível carregar o programa. Verifique a conexão.</StyledError>
          )}

          {form && !noWorkouts && (existing || draftOn) && (
            <>
              <StyledCard>
                <StyledSectionTitle>Início do ciclo</StyledSectionTitle>
                <StyledDateInput
                  type="date"
                  value={form.startDate}
                  onChange={(e) => update({ startDate: e.target.value })}
                  aria-label="Data de início do ciclo"
                />
                <StyledHint>
                  A semana 1 começa nesta data. O ciclo tem {existing?.cycleWeeks ?? 4} semanas
                  {deloadWeeks.length > 0 && `, com deload na semana ${deloadWeeks.join(" e ")}`}.
                </StyledHint>
              </StyledCard>

              <StyledCard>
                <StyledSectionTitle>Fila de treinos</StyledSectionTitle>
                {form.rotation.length === 0 ? (
                  <StyledHint>Toque nos treinos abaixo, na ordem em que quer fazê-los.</StyledHint>
                ) : (
                  <StyledQueue>
                    {form.rotation.map((id, index) => (
                      <StyledQueueItem key={id}>
                        <StyledQueuePos>{queueLetter(index)}</StyledQueuePos>
                        <StyledQueueName>{nameOf(id)}</StyledQueueName>
                        <StyledIconBtn
                          type="button"
                          aria-label="Subir"
                          disabled={index === 0}
                          onClick={() => move(index, -1)}
                        >
                          <ArrowUp size={16} />
                        </StyledIconBtn>
                        <StyledIconBtn
                          type="button"
                          aria-label="Descer"
                          disabled={index === form.rotation.length - 1}
                          onClick={() => move(index, 1)}
                        >
                          <ArrowDown size={16} />
                        </StyledIconBtn>
                        <StyledIconBtn
                          type="button"
                          aria-label="Tirar da fila"
                          onClick={() => update({ rotation: form.rotation.filter((r) => r !== id) })}
                        >
                          <X size={16} />
                        </StyledIconBtn>
                      </StyledQueueItem>
                    ))}
                  </StyledQueue>
                )}
                {available.length > 0 && (
                  <StyledChips>
                    {available.map((w) => (
                      <StyledChip
                        key={w._id}
                        type="button"
                        onClick={() => update({ rotation: [...form.rotation, w._id] })}
                      >
                        + {workoutTitle(w.name)}
                      </StyledChip>
                    ))}
                  </StyledChips>
                )}
              </StyledCard>

              <StyledCard>
                <StyledSectionTitle>Treino opcional (D)</StyledSectionTitle>
                <StyledHint>Fica fora da fila: aparece como opção, sem mudar a ordem A → B → C.</StyledHint>
                <StyledChips>
                  <StyledChip
                    type="button"
                    $selected={form.optional === null}
                    onClick={() => update({ optional: null })}
                  >
                    Nenhum
                  </StyledChip>
                  {(workouts.data ?? [])
                    .filter((w) => !form.rotation.includes(w._id))
                    .map((w) => (
                      <StyledChip
                        key={w._id}
                        type="button"
                        $selected={form.optional === w._id}
                        onClick={() => update({ optional: w._id })}
                      >
                        {workoutTitle(w.name)}
                      </StyledChip>
                    ))}
                </StyledChips>
              </StyledCard>

              {form.rotation.length >= 3 && (
                <StyledCard>
                  <StyledRow>
                    <StyledLabel>
                      {MIN_GAP_HOURS} h entre {nameOf(form.rotation[0])} e {nameOf(form.rotation[2])}
                    </StyledLabel>
                    <StyledSwitch
                      type="button"
                      role="switch"
                      aria-checked={form.minGapFirstThird}
                      aria-label={`Intervalo mínimo de ${MIN_GAP_HOURS} horas`}
                      $on={form.minGapFirstThird}
                      onClick={() => update({ minGapFirstThird: !form.minGapFirstThird })}
                    />
                  </StyledRow>
                  <StyledHint>Avisa na tela inicial quando o intervalo for menor.</StyledHint>
                </StyledCard>
              )}

              {error && form.rotation.length > 0 && <StyledError>{error}</StyledError>}
              <StyledPrimaryBtn type="button" disabled={!!error || busy} onClick={handleSave}>
                {upsert.isPending ? "Salvando..." : existing ? "Salvar programa" : "Ativar modo programa"}
              </StyledPrimaryBtn>
            </>
          )}
        </StyledBody>
      </StyledPage>
    </PageTransition>
  );
}
