"use client";

import { useRouter } from "next/navigation";
import styled from "styled-components";

import EmptyState from "@/components/EmptyState";
import { Button, Card, DisplayTitle, Eyebrow, Screen, Skeleton } from "@/components/ui";
import { useProgramNext } from "@/hooks/useProgram";
import { programPlanCards } from "@/lib/program";

/**
 * /training-plan no modo programa: os treinos do programa com as séries da
 * semana (inclusive o deload). "Editar" abre o editor do treino; a fila, o
 * ciclo e as regras ficam em /program. A ficha semanal continua guardada.
 */
export default function ProgramPlan() {
  const router = useRouter();
  const next = useProgramNext(true);

  const header = (
    <StyledHeader>
      <Eyebrow $tone="brand">Modo programa</Eyebrow>
      <DisplayTitle $size={40}>Treinos do programa</DisplayTitle>
    </StyledHeader>
  );

  if (next.isLoading && !next.data) {
    return (
      <Screen>
        {header}
        <Skeleton $h={96} />
        <Skeleton $h={180} />
      </Screen>
    );
  }

  const cards = next.data ? programPlanCards(next.data) : [];

  return (
    <Screen>
      {header}

      <Card>
        <StyledRow>
          <Eyebrow>{next.data ? (next.data.started ? next.data.label : "Ciclo ainda não começou") : "Programa"}</Eyebrow>
          <Button variant="ghost" block={false} onClick={() => router.push("/program")}>
            Configurar
          </Button>
        </StyledRow>
        <StyledMuted>Toque em Editar para mudar um treino. A fila, o ciclo e as regras ficam nas configurações.</StyledMuted>
      </Card>

      {!next.data ? (
        <EmptyState
          title="Sem conexão"
          description="Não deu para carregar os treinos e não há dados salvos no aparelho."
          ctaLabel="Tentar de novo"
          onCta={() => next.refetch()}
        />
      ) : cards.length === 0 ? (
        <EmptyState
          title="Fila vazia"
          description="Monte a fila nas configurações do programa."
          ctaLabel="Configurar"
          onCta={() => router.push("/program")}
        />
      ) : (
        cards.map((card) => (
          <Card key={card.workoutId} $dashed={card.tags.includes("opcional")} $accent={card.tags.includes("próximo")}>
            <StyledRow>
              <StyledName>
                {card.title}
                {card.tags.map((tag) => (
                  <StyledTag key={tag}>{tag}</StyledTag>
                ))}
              </StyledName>
              <Button variant="ghost" block={false} onClick={() => router.push(`/program/workouts/${card.workoutId}`)}>
                Editar
              </Button>
            </StyledRow>
            <StyledList>
              {card.exercises.map((exercise) => (
                <li key={exercise.id}>
                  <span>{exercise.name}</span>
                  <StyledSeries>{exercise.series}</StyledSeries>
                </li>
              ))}
            </StyledList>
          </Card>
        ))
      )}
    </Screen>
  );
}

const StyledHeader = styled.header`
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 8px;
`;

const StyledRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`;

const StyledMuted = styled.p`
  margin: 4px 0 0;
  font-size: 14px;
  line-height: 1.45;
  color: var(--lu-text-2);
`;

const StyledName = styled.h2`
  margin: 0;
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8px;
  font-family: var(--lu-font-display);
  font-weight: 800;
  font-style: italic;
  font-size: 26px;
  line-height: 1;
  text-transform: uppercase;
`;

const StyledTag = styled.span`
  font-family: var(--lu-font-mono);
  font-style: normal;
  font-weight: 500;
  font-size: 12px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--lu-brand-text);
`;

const StyledList = styled.ul`
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;

  li {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 0;
    border-top: 1px solid var(--lu-line);
    font-size: 15px;
  }
`;

const StyledSeries = styled.span`
  flex-shrink: 0;
  font-family: var(--lu-font-mono);
  font-size: 14px;
  color: var(--lu-text-2);
  font-variant-numeric: tabular-nums;
`;
