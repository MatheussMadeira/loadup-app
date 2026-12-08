"use client";

import { ArrowLeft } from "lucide-react";
import styled from "styled-components";

import { Button, DisplayTitle, Eyebrow, IconButton } from "@/components/ui";
import { strings } from "@/constants/strings";
import { useTodaySession } from "@/hooks/useSession";
import { compactSeries, estimateMinutes } from "@/lib/homeView";
import { DayOfWeek, TrainingDay } from "@/types";

import { DAY_FULL } from "../../utils";

interface WorkoutIntroProps {
  dayOfWeek: DayOfWeek;
  sheetDay: TrainingDay;
  onBack: () => void;
  onStart: () => void;
  /** Modo programa: nome do treino e o rótulo do ciclo no lugar do dia. */
  title?: string;
  subtitle?: string;
}

/** Antes de começar: o treino inteiro, a estimativa e o botão de começar (modo treino, sem abas). */
export default function WorkoutIntro({ dayOfWeek, sheetDay, onBack, onStart, title, subtitle }: WorkoutIntroProps) {
  const exercises = sheetDay.exercises;
  const totalSeries = exercises.reduce((acc, exercise) => acc + exercise.series.length, 0);
  const minutes = estimateMinutes(exercises);
  const muscles = Array.from(new Set(exercises.map((e) => e.muscleGroup).filter(Boolean))).slice(0, 4);

  const session = useTodaySession();
  const isResuming = !!session.data?.startedAt;

  return (
    <StyledScreen>
      <StyledTop>
        <IconButton onClick={onBack} aria-label={strings.common.back}>
          <ArrowLeft size={20} />
        </IconButton>
      </StyledTop>

      <StyledHero>
        {subtitle && <Eyebrow $tone="brand">{subtitle}</Eyebrow>}
        <DisplayTitle $size={52}>{title ?? DAY_FULL[dayOfWeek]}</DisplayTitle>
        {muscles.length > 0 && <StyledMuscles>{muscles.join(" · ")}</StyledMuscles>}
      </StyledHero>

      <StyledStats>
        <StyledStat>
          <strong>{exercises.length}</strong>
          <span>{exercises.length === 1 ? "exercício" : "exercícios"}</span>
        </StyledStat>
        <StyledStat>
          <strong>{totalSeries}</strong>
          <span>séries</span>
        </StyledStat>
        <StyledStat>
          <strong>
            ~{minutes}
            <small> min</small>
          </strong>
          <span>estimativa</span>
        </StyledStat>
      </StyledStats>

      <StyledList>
        {exercises.map((exercise, index) => (
          <li key={exercise._id}>
            <StyledIndex>{String(index + 1).padStart(2, "0")}</StyledIndex>
            <StyledName>{exercise.name}</StyledName>
            <StyledSeries>{compactSeries(exercise)}</StyledSeries>
          </li>
        ))}
      </StyledList>

      <StyledBottom className="lu-glass">
        <Button onClick={onStart}>{isResuming ? "Continuar treino" : "Começar treino"}</Button>
      </StyledBottom>
    </StyledScreen>
  );
}

const StyledScreen = styled.div`
  max-width: 560px;
  margin: 0 auto;
  /* O topo seguro já vem do layout. */
  padding: 2px 20px calc(env(safe-area-inset-bottom, 0px) + 112px);
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: var(--lu-text);
`;

const StyledTop = styled.div`
  display: flex;
`;

const StyledHero = styled.header`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const StyledMuscles = styled.p`
  margin: 0;
  font-family: var(--lu-font-mono);
  font-size: 12px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--lu-text-2);
`;

const StyledStats = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
`;

const StyledStat = styled.div`
  background: var(--lu-surface);
  border: 1px solid var(--lu-line);
  border-radius: var(--lu-radius-md);
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 2px;

  strong {
    font-family: var(--lu-font-display);
    font-weight: 700;
    font-size: 30px;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }
  small {
    font-size: 16px;
    color: var(--lu-text-2);
  }
  span {
    font-size: 12px;
    color: var(--lu-text-2);
  }
`;

const StyledList = styled.ol`
  margin: 0;
  padding: 0;
  list-style: none;
  background: var(--lu-surface);
  border: 1px solid var(--lu-line);
  border-radius: var(--lu-radius-lg);

  li {
    display: flex;
    align-items: baseline;
    gap: 12px;
    padding: 14px 16px;
    border-top: 1px solid var(--lu-line);
  }
  li:first-child {
    border-top: 0;
  }
`;

const StyledIndex = styled.span`
  font-family: var(--lu-font-mono);
  font-size: 13px;
  color: var(--lu-text-3);
`;

const StyledName = styled.span`
  flex: 1;
  min-width: 0;
  font-size: 15px;
  font-weight: 600;
`;

const StyledSeries = styled.span`
  flex-shrink: 0;
  font-family: var(--lu-font-mono);
  font-size: 13px;
  color: var(--lu-text-2);
  font-variant-numeric: tabular-nums;
`;

const StyledBottom = styled.div`
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 20;
  padding: 12px 20px calc(env(safe-area-inset-bottom, 0px) + 16px);
  border-radius: var(--lu-radius-sheet) var(--lu-radius-sheet) 0 0;

  > * {
    max-width: 520px;
    margin: 0 auto;
  }
`;
