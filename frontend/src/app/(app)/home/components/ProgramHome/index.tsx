"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import EmptyState from "@/components/EmptyState";
import { useLogBoxing, useProgramNext, useStartProgramSession, useUndoBoxing } from "@/hooks/useProgram";
import { useTodaySessionCache } from "@/hooks/useSession";
import { ApiError } from "@/lib/authSession";
import { todayIso } from "@/lib/formatDate";
import {
  homeSession,
  plannedSeriesLabel,
  uniqueWarnings,
  warningText,
  workoutTitle,
} from "@/lib/program";

import { StyledCard, StyledCardHeader, StyledPlanLink, StyledSkeletonCard } from "../../styles";

import {
  StyledActions,
  StyledBoxingBtn,
  StyledChip,
  StyledChipNote,
  StyledChips,
  StyledCycleLabel,
  StyledItem,
  StyledItemSeries,
  StyledKicker,
  StyledLabelRow,
  StyledList,
  StyledMuted,
  StyledStartBtn,
  StyledWarning,
  StyledWarnings,
  StyledWorkoutName,
} from "./styles";

/** Mensagem para a recusa do início, escolhida pelo code da API. */
function startErrorMessage(error: unknown): string {
  const code = error instanceof ApiError ? error.code : undefined;
  switch (code) {
    case "ALREADY_TRAINED_TODAY":
      return "Você já concluiu um treino hoje. O próximo fica para amanhã.";
    case "SESSION_IN_PROGRESS":
      return "Já há um treino com séries hoje. Conclua ou apague as séries antes de trocar.";
    case "PROGRAM_NOT_ACTIVE":
      return "O modo programa está desligado.";
    case "WORKOUT_NOT_IN_PROGRAM":
      return "Esse treino não está mais no programa.";
    default:
      return error instanceof Error && error.message ? error.message : "Não foi possível iniciar o treino.";
  }
}

/**
 * Tela inicial no modo programa: próximo treino da fila em destaque, com o
 * rótulo do ciclo e a troca para outro treino (A/B/C/D), os avisos do
 * /program/next pelo code e o "fiz boxe hoje". Abre do cache sem rede.
 */
export default function ProgramHome() {
  const router = useRouter();
  const next = useProgramNext(true);
  const cachedToday = useTodaySessionCache();
  const start = useStartProgramSession();
  const logBoxing = useLogBoxing();
  const undoBoxing = useUndoBoxing();
  const [pickedId, setPickedId] = useState<string | null>(null);

  if (next.isLoading && !next.data) return <StyledSkeletonCard style={{ height: 320 }} />;

  if (!next.data) {
    return (
      <StyledCard>
        <EmptyState
          title="Não foi possível carregar o programa. Sem conexão e sem dados salvos no aparelho."
          ctaLabel="Tentar de novo"
          onCta={() => next.refetch()}
        />
      </StyledCard>
    );
  }

  const data = next.data;
  const today = homeSession(cachedToday.data, data.todaySession, todayIso());
  const todayWorkout = today?.workoutId ? data.options.find((o) => o.workoutId === today.workoutId) : null;
  const selected =
    data.options.find((o) => o.workoutId === (pickedId ?? todayWorkout?.workoutId)) ?? data.next ?? data.options[0];
  const doneToday = today?.status === "completed";
  const inProgress = !!today && !doneToday && today.workoutId === selected?.workoutId;
  // Trocar de treino só vale enquanto a sessão de hoje não tem séries.
  const lockedToToday = !!today && !doneToday && (today.records?.length ?? 0) > 0;
  const boxingToday = data.warnings.some((w) => w.code === "boxing_today");
  const warnings = uniqueWarnings(data.warnings, selected?.warnings ?? []);

  const handleStart = () => {
    if (!selected) return;
    if (inProgress) {
      router.push("/train");
      return;
    }
    start.mutate(
      { option: selected, next: data },
      {
        onSuccess: (outcome) => {
          if (outcome.kind === "queued") {
            toast.info("Sem conexão: o treino começou no aparelho e será enviado quando o sinal voltar.", {
              id: "start-queued",
              duration: 6000,
            });
          }
          router.push("/train");
        },
        onError: (error) => toast.error(startErrorMessage(error)),
      },
    );
  };

  const handleBoxing = () => {
    if (boxingToday) {
      undoBoxing.mutate(undefined, {
        onError: () => toast.error("Para desfazer o boxe é preciso estar com conexão."),
      });
      return;
    }
    logBoxing.mutate(undefined, {
      onSuccess: (outcome) =>
        toast.success(
          outcome === "queued" ? "Boxe salvo no aparelho; será enviado quando o sinal voltar." : "Boxe registrado.",
        ),
      onError: (error) => toast.error(error.message || "Não foi possível registrar o boxe."),
    });
  };

  return (
    <StyledCard>
      <StyledLabelRow>
        <StyledCycleLabel>{data.started ? data.label : "Ciclo ainda não começou"}</StyledCycleLabel>
        <StyledPlanLink onClick={() => router.push("/program")}>Configurar</StyledPlanLink>
      </StyledLabelRow>

      {!selected ? (
        <StyledMuted>Nenhum treino na fila. Monte a fila nas configurações do programa.</StyledMuted>
      ) : (
        <>
          <StyledCardHeader>
            <div>
              <StyledKicker>
                {doneToday
                  ? "Treino de hoje concluído"
                  : inProgress
                    ? "Em andamento"
                    : selected.isNext
                      ? "Próximo treino"
                      : "Treino escolhido"}
              </StyledKicker>
              <StyledWorkoutName>{workoutTitle(selected.name)}</StyledWorkoutName>
            </div>
          </StyledCardHeader>

          <StyledChips role="radiogroup" aria-label="Escolher treino">
            {data.options.map((option) => (
              <StyledChip
                key={option.workoutId}
                type="button"
                role="radio"
                aria-checked={option.workoutId === selected.workoutId}
                $selected={option.workoutId === selected.workoutId}
                disabled={lockedToToday && option.workoutId !== today?.workoutId}
                onClick={() => setPickedId(option.workoutId)}
              >
                {option.name}
                {option.isNext && <StyledChipNote>próximo</StyledChipNote>}
                {option.optional && <StyledChipNote>opcional</StyledChipNote>}
              </StyledChip>
            ))}
          </StyledChips>

          {warnings.length > 0 && (
            <StyledWarnings>
              {warnings.map((w) => (
                <StyledWarning
                  key={`${w.code}-${w.otherWorkoutId ?? ""}`}
                  $strong={w.code === "boxing_low_ratings" && w.level === 2}
                  data-code={w.code}
                >
                  {warningText(w)}
                </StyledWarning>
              ))}
            </StyledWarnings>
          )}

          <StyledList>
            {selected.exercises.map((exercise) => (
              <StyledItem key={exercise._id}>
                {exercise.name}
                <StyledItemSeries>{plannedSeriesLabel(exercise)}</StyledItemSeries>
              </StyledItem>
            ))}
          </StyledList>

          <StyledActions>
            {!doneToday && (
              <StyledStartBtn type="button" onClick={handleStart} disabled={start.isPending}>
                {start.isPending ? "Iniciando..." : inProgress ? "Continuar treino" : "Iniciar treino"}
              </StyledStartBtn>
            )}
            <StyledBoxingBtn
              type="button"
              $on={boxingToday}
              aria-pressed={boxingToday}
              onClick={handleBoxing}
              disabled={logBoxing.isPending || undoBoxing.isPending}
            >
              {boxingToday ? "✓ Boxe hoje" : "Fiz boxe hoje"}
            </StyledBoxingBtn>
          </StyledActions>
        </>
      )}
    </StyledCard>
  );
}
