"use client";

import { useRouter } from "next/navigation";

import EmptyState from "@/components/EmptyState";
import PageTransition from "@/components/PageTransition";
import { useProgramNext } from "@/hooks/useProgram";
import { programPlanCards } from "@/lib/program";

import { StyledCard, StyledPlanLink } from "../../../home/styles";
import {
  StyledChipNote,
  StyledCycleLabel,
  StyledItem,
  StyledItemSeries,
  StyledLabelRow,
  StyledList,
  StyledMuted,
  StyledWorkoutName,
} from "../../../home/components/ProgramHome/styles";
import { StyledBody, StyledPage, StyledSkeletonCard } from "../../styles";
import { StyledHeader, StyledHeaderSub, StyledTitle } from "../PlanHeader/styles";

/**
 * Aba "Plano" no modo programa: os treinos do programa com as séries da
 * semana (inclusive o deload). "Editar" abre o editor do treino; a fila, o
 * ciclo e as regras ficam em /program. A ficha semanal continua guardada.
 */
export default function ProgramPlan() {
  const router = useRouter();
  const next = useProgramNext(true);

  const header = (
    <StyledHeader>
      <StyledHeaderSub>Modo programa</StyledHeaderSub>
      <StyledTitle>Treinos do programa</StyledTitle>
    </StyledHeader>
  );

  if (next.isLoading && !next.data) {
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

  const cards = next.data ? programPlanCards(next.data) : [];

  return (
    <PageTransition>
      <StyledPage>
        {header}
        <StyledBody>
          <StyledCard>
            <StyledLabelRow>
              <StyledCycleLabel>
                {next.data ? (next.data.started ? next.data.label : "Ciclo ainda não começou") : "Programa"}
              </StyledCycleLabel>
              <StyledPlanLink onClick={() => router.push("/program")}>Configurar</StyledPlanLink>
            </StyledLabelRow>
            <StyledMuted>
              Toque em Editar para mudar um treino. A fila, o ciclo e as regras ficam nas configurações.
            </StyledMuted>
          </StyledCard>

          {!next.data ? (
            <StyledCard>
              <EmptyState
                title="Não foi possível carregar os treinos. Sem conexão e sem dados salvos no aparelho."
                ctaLabel="Tentar de novo"
                onCta={() => next.refetch()}
              />
            </StyledCard>
          ) : cards.length === 0 ? (
            <StyledCard>
              <StyledMuted>Nenhum treino na fila. Monte a fila nas configurações do programa.</StyledMuted>
            </StyledCard>
          ) : (
            cards.map((card) => (
              <StyledCard key={card.workoutId}>
                <StyledLabelRow>
                  <StyledWorkoutName>
                    {card.title}
                    {card.tags.map((tag) => (
                      <StyledChipNote key={tag}> {tag}</StyledChipNote>
                    ))}
                  </StyledWorkoutName>
                  <StyledPlanLink onClick={() => router.push(`/program/workouts/${card.workoutId}`)}>Editar</StyledPlanLink>
                </StyledLabelRow>
                <StyledList>
                  {card.exercises.map((exercise) => (
                    <StyledItem key={exercise.id}>
                      {exercise.name}
                      <StyledItemSeries>{exercise.series}</StyledItemSeries>
                    </StyledItem>
                  ))}
                </StyledList>
              </StyledCard>
            ))
          )}
        </StyledBody>
      </StyledPage>
    </PageTransition>
  );
}
