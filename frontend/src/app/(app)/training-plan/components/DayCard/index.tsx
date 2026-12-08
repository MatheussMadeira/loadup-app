"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import MuscleChip from "@/components/MuscleChip";
import { strings } from "@/constants/strings";
import { DayOfWeek, DayType, MuscleGroup, TrainingDay } from "@/types";
import { DAY_LABEL, DAY_SHORT } from "../../utils";
import {
  StyledAbbrCol,
  StyledAbbrPill,
  StyledArrowBtn,
  StyledArrowCol,
  StyledCardRow,
  StyledChevronBtn,
  StyledChipsRow,
  StyledContent,
  StyledControls,
  StyledDayCard,
  StyledDayName,
  StyledMeta,
  StyledNameRow,
  StyledToggle,
  StyledToggleThumb,
  StyledTodayBadge,
} from "./styles";

interface DayCardProps {
  day: TrainingDay;
  isToday: boolean;
  onNavigate: (day: DayOfWeek) => void;
  onToggle: (day: DayOfWeek, currentStatus: DayType) => void;
  isUpdating: boolean;
  isDragging?: boolean;
  editing?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  isFirst?: boolean;
  isLast?: boolean;
}

export default function DayCard({
  day,
  isToday,
  onNavigate,
  onToggle,
  isUpdating,
  isDragging,
  editing,
  onMoveUp,
  onMoveDown,
  isFirst,
  isLast,
}: DayCardProps) {
  const isTraining = day.status === "training";
  const count = day.exercises.length;
  const totalSeries = day.exercises.reduce(
    (acc, ex) => acc + ex.series.length,
    0,
  );
  const uniqueMuscles = Array.from(
    new Set(day.exercises.map((ex) => ex.muscleGroup)),
  ) as MuscleGroup[];

  return (
    <StyledDayCard $isToday={isToday} $isRest={!isTraining} $isDragging={isDragging}>
      <StyledCardRow>
        {editing ? (
          <StyledArrowCol>
            <StyledArrowBtn type="button" onClick={onMoveUp} disabled={isFirst} aria-label="Mover para cima">
              <ChevronUp size={16} strokeWidth={2.5} />
            </StyledArrowBtn>
            <StyledArrowBtn type="button" onClick={onMoveDown} disabled={isLast} aria-label="Mover para baixo">
              <ChevronDown size={16} strokeWidth={2.5} />
            </StyledArrowBtn>
          </StyledArrowCol>
        ) : (
          <StyledAbbrCol>
            <StyledAbbrPill $isToday={isToday}>{DAY_SHORT[day.dayOfWeek]}</StyledAbbrPill>
          </StyledAbbrCol>
        )}

        <StyledContent>
          <StyledNameRow>
            <StyledDayName>{DAY_LABEL[day.dayOfWeek]}</StyledDayName>
            {isToday && <StyledTodayBadge>{strings.trainingPlan.todayBadge}</StyledTodayBadge>}
          </StyledNameRow>
          {isTraining && uniqueMuscles.length > 0 && (
            <StyledChipsRow>
              {uniqueMuscles.map((mg) => (
                <MuscleChip key={mg} muscleGroup={mg} />
              ))}
            </StyledChipsRow>
          )}
          <StyledMeta>
            {isTraining
              ? count > 0
                ? strings.trainingPlan.dayMetaCount(count, totalSeries)
                : strings.trainingPlan.noExercisesDay
              : strings.trainingPlan.dayRest}
          </StyledMeta>
        </StyledContent>

        {!editing && (
          <StyledControls>
            {/* Treino/descanso: o switch diz o estado; a linha de baixo do card repete em texto. */}
            <StyledToggle
              type="button"
              role="switch"
              onClick={() => onToggle(day.dayOfWeek, day.status)}
              disabled={isUpdating}
              aria-checked={isTraining}
              aria-label={isTraining ? strings.trainingPlan.toggleToRest : strings.trainingPlan.toggleToTraining}
            >
              <StyledToggleThumb $on={isTraining} />
            </StyledToggle>
            {isTraining && (
              <StyledChevronBtn
                onClick={() => onNavigate(day.dayOfWeek)}
                aria-label={strings.common.ariaViewExercises}
                disabled={isUpdating}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M8.59 16.59L13.17 12 8.59 7.41 10 6l6 6-6 6z" />
                </svg>
              </StyledChevronBtn>
            )}
          </StyledControls>
        )}
      </StyledCardRow>
    </StyledDayCard>
  );
}
