"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { strings } from "@/constants/strings";
import { seriesGoalLabel } from "@/lib/program";
import { Exercise } from "@/types";

import { VideoTipsSection } from "./VideoTipsSection";

import {
  StyledArrowBtn,
  StyledArrowCol,
  StyledEditBtn,
  StyledExCard,
  StyledExFooter,
  StyledExHeader,
  StyledExMuscle,
  StyledExName,
  StyledExNumCircle,
  StyledSeriesCircle,
  StyledSeriesList,
  StyledSeriesReps,
  StyledSeriesRow,
  StyledTrashBtn,
} from "./styles";

interface ExerciseCardProps {
  exercise: Exercise;
  index: number;
  onEdit: () => void;
  onDelete: () => void;
  editing?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  isFirst?: boolean;
  isLast?: boolean;
  /** Linha extra ao lado do grupo muscular (programa: circuito, principal). */
  badge?: string;
  /** Texto de cada série; padrão: a meta ("8–12 reps", "30 s", "200 m"). */
  seriesText?: (index: number) => string;
}

export default function ExerciseCard({
  exercise,
  index,
  onEdit,
  onDelete,
  editing,
  onMoveUp,
  onMoveDown,
  isFirst,
  isLast,
  badge,
  seriesText,
}: ExerciseCardProps) {
  const total = exercise.series.length;
  const uniqueMuscles = exercise.muscleGroup;
  const footerText = strings.trainingPlan.seriesFooter.total(total);

  return (
    <StyledExCard>
      <StyledExHeader>
        {editing ? (
          <StyledArrowCol>
            <StyledArrowBtn type="button" onClick={onMoveUp} disabled={isFirst} aria-label="Mover para cima">
              <ChevronUp size={15} strokeWidth={2.5} />
            </StyledArrowBtn>
            <StyledArrowBtn type="button" onClick={onMoveDown} disabled={isLast} aria-label="Mover para baixo">
              <ChevronDown size={15} strokeWidth={2.5} />
            </StyledArrowBtn>
          </StyledArrowCol>
        ) : (
          <StyledExNumCircle>{index + 1}</StyledExNumCircle>
        )}
        <StyledExName>{exercise.name}</StyledExName>
        {!editing && (
          <>
            <StyledEditBtn onClick={onEdit} aria-label={strings.common.ariaEditExercise}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zm17.71-10.21c.39-.39.39-1.02 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" />
              </svg>
            </StyledEditBtn>
            <StyledTrashBtn onClick={onDelete} aria-label={strings.common.ariaDeleteExercise}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zm2.46-7.12l1.41-1.41L12 12.59l2.12-2.12 1.41 1.41L13.41 14l2.12 2.12-1.41 1.41L12 15.41l-2.12 2.12-1.41-1.41L10.59 14l-2.13-2.12zM15.5 4l-1-1h-5l-1 1H5v2h14V4z" />
              </svg>
            </StyledTrashBtn>
          </>
        )}
      </StyledExHeader>

      <StyledExMuscle>{badge ? `${uniqueMuscles} · ${badge}` : uniqueMuscles}</StyledExMuscle>

      <StyledSeriesList>
        {exercise.series.map((s, i) => (
          <StyledSeriesRow key={i}>
            <StyledSeriesCircle>{i + 1}</StyledSeriesCircle>
            <StyledSeriesReps>{seriesText ? seriesText(i) : seriesGoalLabel(s)}</StyledSeriesReps>
          </StyledSeriesRow>
        ))}
      </StyledSeriesList>

      <StyledExFooter>{footerText}</StyledExFooter>

      {!editing && (
        <VideoTipsSection
          videoUrl={exercise.videoUrl}
          tip={exercise.tip}
          exerciseName={exercise.name}
        />
      )}
    </StyledExCard>
  );
}
