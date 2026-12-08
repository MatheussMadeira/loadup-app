"use client";

import { SERIES_SHORT, SERIES_TYPES as ALL_SERIES_TYPES } from "@/lib/seriesTypes";
import { useEffect, useState } from "react";

import { toast } from "sonner";

import Modal from "@/components/Modal";
import { strings } from "@/constants/strings";
import { useDeleteExercise, useUpdateExercise } from "@/hooks/useExercises";
import {
  DayOfWeek,
  Exercise,
  MuscleGroup,
  Series,
  SeriesType,
  UpdateExercisePayload,
} from "@/types";

import {
  StyledActions,
  StyledAddSeriesBtn,
  StyledCancelBtn,
  StyledConfirm,
  StyledConfirmActions,
  StyledConfirmText,
  StyledDeleteBtn,
  StyledDeleteConfirmBtn,
  StyledFieldGroup,
  StyledForm,
  StyledInput,
  StyledLabel,
  StyledMuscleChip,
  StyledMuscleGrid,
  StyledRemoveBtn,
  StyledRepsInput,
  StyledSegmentBtn,
  StyledSegmented,
  StyledSeriesIndex,
  StyledSeriesRow,
  StyledSubmitBtn,
} from "./styles";

const MUSCLE_GROUPS: MuscleGroup[] = [
  "Peito",
  "Tríceps",
  "Costas",
  "Bíceps",
  "Ombros",
  "Abdômen",
  "Perna",
  "Glúteo",
];
const SERIES_TYPES: readonly SeriesType[] = ALL_SERIES_TYPES;

interface EditExerciseModalProps {
  isOpen: boolean;
  onClose: () => void;
  dayOfWeek: DayOfWeek;
  exercise: Exercise;
}

export default function EditExerciseModal({
  isOpen,
  onClose,
  dayOfWeek,
  exercise,
}: EditExerciseModalProps) {
  const updateExercise = useUpdateExercise(dayOfWeek);
  const deleteExercise = useDeleteExercise(dayOfWeek);
  const [name, setName] = useState(exercise.name);
  const [muscleGroup, setMuscleGroup] = useState<MuscleGroup>(
    exercise.muscleGroup,
  );
  const [seriesList, setSeriesList] = useState<Series[]>(exercise.series);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setName(exercise.name);
    setMuscleGroup(exercise.muscleGroup);
    setSeriesList(exercise.series);
    setConfirmDelete(false);
  }, [exercise]);

  const handleClose = () => {
    setConfirmDelete(false);
    onClose();
  };
  const handleAddSeries = () =>
    setSeriesList((prev) => [
      ...prev,
      { type: "work", repsMin: 8, repsMax: 12 },
    ]);
  const handleRemoveSeries = (i: number) => {
    if (seriesList.length === 1) return;
    setSeriesList((prev) => prev.filter((_, idx) => idx !== i));
  };
  const handleSeriesChange = (
    i: number,
    field: "type" | "repsMin" | "repsMax",
    value: string | number,
  ) => {
    setSeriesList((prev) =>
      prev.map((s, idx) =>
        idx === i
          ? {
              ...s,
              [field]:
                field === "type" ? value : Math.max(1, Number(value) || 1),
            }
          : s,
      ),
    );
  };
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const cleanSeries = seriesList.map((s) => ({
      type: s.type,
      repsMin: s.repsMin,
      repsMax: s.repsMax,
      ...(s.restTime != null ? { restTime: s.restTime } : {}),
    }));

    const payload: UpdateExercisePayload = {
      name: name.trim(),
      muscleGroup,
      series: cleanSeries,
    };

    updateExercise.mutate(
      { id: exercise._id, payload },
      {
        onSuccess: () => {
          toast.success("Exercício atualizado!");
          handleClose();
        },
        onError: () => toast.error("Erro ao atualizar exercício. Tente novamente."),
      },
    );
  };
  const handleDelete = () =>
    deleteExercise.mutate(exercise._id, {
      onSuccess: () => {
        toast.success("Exercício removido!");
        handleClose();
      },
      onError: () => toast.error("Erro ao remover exercício. Tente novamente."),
    });

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={strings.exercises.editButton}
    >
      {confirmDelete ? (
        <StyledConfirm>
          <StyledConfirmText>
            {strings.exercises.deleteConfirm}
          </StyledConfirmText>
          <StyledConfirmActions>
            <StyledCancelBtn
              type="button"
              onClick={() => setConfirmDelete(false)}
            >
              {strings.exercises.cancelButton}
            </StyledCancelBtn>
            <StyledDeleteConfirmBtn
              type="button"
              onClick={handleDelete}
              disabled={deleteExercise.isPending}
            >
              {deleteExercise.isPending
                ? strings.common.loading
                : strings.exercises.deleteButton}
            </StyledDeleteConfirmBtn>
          </StyledConfirmActions>
        </StyledConfirm>
      ) : (
        <StyledForm onSubmit={handleSubmit}>
          <StyledFieldGroup>
            <StyledLabel>{strings.exercises.nameLabel}</StyledLabel>
            <StyledInput
              type="text"
              placeholder={strings.exercises.namePlaceholder}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </StyledFieldGroup>

          <StyledFieldGroup>
            <StyledLabel>{strings.exercises.muscleGroupLabel}</StyledLabel>
            <StyledMuscleGrid>
              {MUSCLE_GROUPS.map((mg) => (
                <StyledMuscleChip
                  key={mg}
                  type="button"
                  $selected={muscleGroup === mg}
                  onClick={() => setMuscleGroup(mg)}
                >
                  {strings.exercises.muscleGroups[mg]}
                </StyledMuscleChip>
              ))}
            </StyledMuscleGrid>
          </StyledFieldGroup>

          <StyledFieldGroup>
            <StyledLabel>{strings.exercises.seriesLabel}</StyledLabel>
            {seriesList.map((series, i) => (
              <StyledSeriesRow key={i}>
                <StyledSeriesIndex>{i + 1}</StyledSeriesIndex>
                <StyledSegmented>
                  {SERIES_TYPES.map((t) => (
                    <StyledSegmentBtn
                      key={t}
                      type="button"
                      $active={series.type === t}
                      onClick={() => handleSeriesChange(i, "type", t)}
                    >
                      {SERIES_SHORT[t]}
                    </StyledSegmentBtn>
                  ))}
                </StyledSegmented>
                <StyledRepsInput
                  type="number"
                  min={1}
                  max={200}
                  value={series.repsMin}
                  onChange={(e) =>
                    handleSeriesChange(i, "repsMin", e.target.value)
                  }
                  aria-label={`Série ${i + 1} mínimo de reps`}
                />
                <span style={{ fontSize: 12, color: "inherit", opacity: 0.6 }}>a</span>
                <StyledRepsInput
                  type="number"
                  min={1}
                  max={200}
                  value={series.repsMax}
                  onChange={(e) =>
                    handleSeriesChange(i, "repsMax", e.target.value)
                  }
                  aria-label={`Série ${i + 1} máximo de reps`}
                />
                <span style={{ fontSize: 12 }}>reps</span>
                <StyledRemoveBtn
                  type="button"
                  onClick={() => handleRemoveSeries(i)}
                  disabled={seriesList.length === 1}
                  aria-label={strings.common.ariaRemoveSet}
                >
                  ×
                </StyledRemoveBtn>
              </StyledSeriesRow>
            ))}
            <StyledAddSeriesBtn type="button" onClick={handleAddSeries}>
              + {strings.exercises.addSeriesButton}
            </StyledAddSeriesBtn>
          </StyledFieldGroup>

          <StyledActions>
            <StyledDeleteBtn
              type="button"
              onClick={() => setConfirmDelete(true)}
            >
              {strings.exercises.deleteButton}
            </StyledDeleteBtn>
            <StyledSubmitBtn
              type="submit"
              disabled={updateExercise.isPending || !name.trim()}
            >
              {updateExercise.isPending
                ? strings.common.loading
                : strings.exercises.saveButton}
            </StyledSubmitBtn>
          </StyledActions>
        </StyledForm>
      )}
    </Modal>
  );
}
