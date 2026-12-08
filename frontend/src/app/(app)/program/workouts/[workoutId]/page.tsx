"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Check } from "lucide-react";
import { toast } from "sonner";

import EmptyState from "@/components/EmptyState";
import Modal from "@/components/Modal";
import PageTransition from "@/components/PageTransition";
import { useEditableWorkout, useWorkoutMutations } from "@/hooks/useWorkoutEditor";
import { workoutTitle } from "@/lib/program";
import { moved, setSummary, toCreatePayload, toUpdatePayload } from "@/lib/workoutForm";
import type { Exercise } from "@/types";
import type { ApiWorkoutExercise } from "@/types/workoutEditor";

import ExerciseCard from "../../../training-plan/[dayOfWeek]/components/ExerciseCard";
import {
  StyledConcluirBtn,
  StyledEditBar,
  StyledEditHint,
  StyledFab,
  StyledSkeletonCard,
} from "../../../training-plan/[dayOfWeek]/styles";
import ExerciseFormModal, { ExerciseFormResult } from "../../components/ExerciseFormModal";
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
  StyledPage,
  StyledPrimaryBtn,
  StyledSectionTitle,
  StyledTitle,
} from "../../styles";

/** Linha extra do card: circuito, voltas e principal. */
function badgeOf(ex: ApiWorkoutExercise): string | undefined {
  const parts: string[] = [];
  if (ex.groupId) parts.push(`Circuito ${ex.groupId}${ex.rounds ? ` · ${ex.rounds} voltas` : ""}`);
  if (ex.isMain) parts.push("Principal");
  return parts.length ? parts.join(" · ") : undefined;
}

/**
 * Editor de um treino do programa: nome, rótulo e exercícios (adicionar,
 * editar, trocar, remover e reordenar). Os cards são os da ficha semanal.
 */
export default function WorkoutEditorPage() {
  const router = useRouter();
  const { workoutId } = useParams<{ workoutId: string }>();
  const workout = useEditableWorkout(workoutId);
  const m = useWorkoutMutations(workoutId);

  const [name, setName] = useState("");
  const [label, setLabel] = useState("");
  const [modal, setModal] = useState<{ exercise: ApiWorkoutExercise | null } | null>(null);
  const [reordering, setReordering] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<ApiWorkoutExercise | "workout" | null>(null);

  useEffect(() => {
    if (workout.data) {
      setName(workout.data.name);
      setLabel(workout.data.label ?? "");
    }
  }, [workout.data]);

  const exercises = useMemo(() => workout.data?.exercises ?? [], [workout.data]);
  const nameChanged = !!workout.data && (name.trim() !== workout.data.name || label.trim() !== (workout.data.label ?? ""));
  const headerError = !name.trim() ? "Dê um nome ao treino." : label.trim().length > 4 ? "Rótulo com até 4 caracteres." : null;
  const busy =
    m.addExercise.isPending || m.updateExercise.isPending || m.replaceExercise.isPending || m.removeExercise.isPending;

  const fail = (fallback: string) => (e: Error) => toast.error(e.message || fallback);

  const saveHeader = () => {
    if (headerError || !nameChanged) return;
    m.update.mutate(
      { name: name.trim(), ...(label.trim() && { label: label.trim() }) },
      { onSuccess: () => toast.success("Treino salvo."), onError: fail("Não foi possível salvar o treino.") },
    );
  };

  const handleModal = (result: ExerciseFormResult) => {
    const current = modal?.exercise ?? null;
    const close = () => setModal(null);
    if (result.kind === "save" && !current) {
      m.addExercise.mutate(toCreatePayload(result.form), {
        onSuccess: () => {
          toast.success("Exercício adicionado.");
          close();
        },
        onError: fail("Não foi possível adicionar o exercício."),
      });
    } else if (result.kind === "save" && current) {
      m.updateExercise.mutate(
        { exerciseId: current._id, payload: toUpdatePayload(result.form) },
        {
          onSuccess: () => {
            toast.success("Exercício salvo.");
            close();
          },
          onError: fail("Não foi possível salvar o exercício."),
        },
      );
    } else if (result.kind === "replace" && current) {
      m.replaceExercise.mutate(
        { exerciseId: current._id, payload: { exercise: result.name, ...(result.muscleGroup && { muscleGroup: result.muscleGroup }) } },
        {
          onSuccess: (res) => {
            toast.success(`${current.name} trocado por ${res.exercise.name}.`);
            close();
          },
          onError: fail("Não foi possível trocar o exercício."),
        },
      );
    } else if (result.kind === "delete" && current) {
      m.removeExercise.mutate(current._id, {
        onSuccess: () => {
          toast.success("Exercício removido.");
          close();
        },
        onError: fail("Não foi possível remover o exercício."),
      });
    }
  };

  const move = (index: number, delta: number) => {
    const order = moved(exercises.map((e) => e._id), index, delta);
    m.update.mutate({ exerciseOrder: order }, { onError: fail("Não foi possível reordenar.") });
  };

  const removeConfirmed = () => {
    if (confirmDelete === "workout") {
      m.remove.mutate(undefined, {
        onSuccess: () => {
          toast.success("Treino apagado. O histórico das sessões continua guardado.");
          router.replace("/program");
        },
        onError: fail("Não foi possível apagar o treino."),
      });
    } else if (confirmDelete) {
      m.removeExercise.mutate(confirmDelete._id, {
        onSuccess: () => {
          toast.success("Exercício removido.");
          setConfirmDelete(null);
        },
        onError: fail("Não foi possível remover o exercício."),
      });
    }
  };

  const header = (
    <StyledHeader>
      <StyledBackBtn onClick={() => router.back()} aria-label="Voltar">
        <ArrowLeft size={20} />
      </StyledBackBtn>
      <StyledTitle>{workout.data ? workoutTitle(workout.data.name) : "Treino"}</StyledTitle>
    </StyledHeader>
  );

  if (workout.isLoading) {
    return (
      <StyledPage>
        {header}
        <StyledBody>
          <StyledSkeletonCard />
          <StyledSkeletonCard />
        </StyledBody>
      </StyledPage>
    );
  }

  if (!workout.data) {
    return (
      <StyledPage>
        {header}
        <StyledBody>
          <EmptyState
            title="Não foi possível carregar o treino."
            ctaLabel="Tentar de novo"
            onCta={() => workout.refetch()}
          />
        </StyledBody>
      </StyledPage>
    );
  }

  return (
    <PageTransition>
      <StyledPage>
        {header}
        <StyledBody>
          <StyledCard>
            <StyledSectionTitle>Nome e rótulo</StyledSectionTitle>
            <StyledDateInput
              type="text"
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              aria-label="Nome do treino"
              placeholder="Ex.: Força inferior + puxar"
            />
            <StyledDateInput
              type="text"
              value={label}
              maxLength={4}
              onChange={(e) => setLabel(e.target.value)}
              aria-label="Rótulo do treino"
              placeholder="Rótulo curto (ex.: A, Sup, P1)"
            />
            <StyledHint>O rótulo aparece na fila e no histórico. Sem rótulo, sai do nome.</StyledHint>
            {nameChanged && headerError && <StyledError>{headerError}</StyledError>}
            {nameChanged && (
              <StyledPrimaryBtn type="button" disabled={!!headerError || m.update.isPending} onClick={saveHeader}>
                {m.update.isPending ? "Salvando..." : "Salvar nome e rótulo"}
              </StyledPrimaryBtn>
            )}
          </StyledCard>

          {exercises.length === 0 ? (
            <StyledCard>
              <EmptyState
                title="Nenhum exercício neste treino."
                description="Busque no catálogo ou crie um exercício seu."
                ctaLabel="Adicionar exercício"
                onCta={() => setModal({ exercise: null })}
              />
            </StyledCard>
          ) : (
            <>
              {exercises.length > 1 && !reordering && (
                <StyledChips>
                  <StyledChip type="button" onClick={() => setReordering(true)}>
                    Reordenar exercícios
                  </StyledChip>
                </StyledChips>
              )}
              {exercises.map((ex, i) => (
                <ExerciseCard
                  key={ex._id}
                  exercise={ex as unknown as Exercise}
                  index={i}
                  badge={badgeOf(ex)}
                  seriesText={(s) => setSummary(ex.series[s], ex.perSide)}
                  onEdit={() => setModal({ exercise: ex })}
                  onDelete={() => setConfirmDelete(ex)}
                  editing={reordering}
                  onMoveUp={() => move(i, -1)}
                  onMoveDown={() => move(i, 1)}
                  isFirst={i === 0}
                  isLast={i === exercises.length - 1}
                />
              ))}
            </>
          )}

          <StyledCard>
            <StyledSectionTitle>Apagar treino</StyledSectionTitle>
            <StyledHint>
              Sai da fila e das regras do programa. As sessões já feitas continuam no histórico.
            </StyledHint>
            <StyledChips>
              <StyledChip type="button" onClick={() => setConfirmDelete("workout")}>
                Apagar {workoutTitle(workout.data.name)}
              </StyledChip>
            </StyledChips>
          </StyledCard>
        </StyledBody>

        {!reordering && exercises.length > 0 && (
          <StyledFab onClick={() => setModal({ exercise: null })} aria-label="Adicionar exercício">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
              <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" />
            </svg>
          </StyledFab>
        )}

        <StyledEditBar $visible={reordering}>
          <StyledEditHint>Use as setas para reordenar os exercícios.</StyledEditHint>
          <StyledConcluirBtn type="button" onClick={() => setReordering(false)}>
            <Check size={15} strokeWidth={3} />
            Concluir
          </StyledConcluirBtn>
        </StyledEditBar>
      </StyledPage>

      <ExerciseFormModal
        isOpen={!!modal}
        exercise={modal?.exercise ?? null}
        busy={busy}
        onClose={() => setModal(null)}
        onSubmit={handleModal}
      />

      <Modal
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        title={confirmDelete === "workout" ? "Apagar treino?" : "Remover exercício?"}
      >
        <StyledHint>
          {confirmDelete === "workout"
            ? `${workoutTitle(workout.data.name)} sai da fila e das regras de descanso. O histórico continua.`
            : confirmDelete
              ? `${confirmDelete.name} sai deste treino. O histórico dele continua guardado.`
              : ""}
        </StyledHint>
        <StyledPrimaryBtn
          type="button"
          disabled={m.remove.isPending || m.removeExercise.isPending}
          onClick={removeConfirmed}
        >
          {m.remove.isPending || m.removeExercise.isPending ? "Apagando..." : confirmDelete === "workout" ? "Apagar treino" : "Remover"}
        </StyledPrimaryBtn>
      </Modal>
    </PageTransition>
  );
}
