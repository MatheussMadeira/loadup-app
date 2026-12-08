"use client";

import { useEffect, useState } from "react";
import { Timer } from "lucide-react";
import styled from "styled-components";

import Modal from "@/components/Modal";
import { strings } from "@/constants/strings";
import {
  emptyExerciseForm,
  emptySet,
  ExerciseForm,
  exerciseFormFrom,
  MAX_SETS,
  MEASURE_OPTIONS,
  SERIES_TYPE_OPTIONS,
  SetForm,
  validateExerciseForm,
  withMeasure,
} from "@/lib/workoutForm";
import type { SearchResult } from "@/types/exerciseSearch";
import type { ApiWorkoutExercise } from "@/types/workoutEditor";

import { SearchTab } from "../../../training-plan/[dayOfWeek]/components/AddExerciseModal/SearchTab";
import {
  StyledActions,
  StyledAddSeriesBtn,
  StyledCancelBtn,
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
  StyledSeriesInputGroup,
  StyledSeriesInputLabel,
  StyledSeriesRestInput,
  StyledSeriesRow,
  StyledSeriesTopRow,
  StyledSubmitBtn,
  TabButton,
  TabContainer,
  TabContent,
} from "../../../training-plan/[dayOfWeek]/components/AddExerciseModal/styles";
import { StyledError, StyledHint, StyledRow, StyledSwitch } from "../../styles";

const MUSCLE_GROUPS = [
  "Peito",
  "Costas",
  "Ombros",
  "Bíceps",
  "Tríceps",
  "Perna",
  "Glúteo",
  "Panturrilha",
  "Core",
  "Abdômen",
  "Trapézio",
  "Antebraço",
  "Pescoço",
  "Outro",
];

export type ExerciseFormResult =
  | { kind: "save"; form: ExerciseForm }
  | { kind: "replace"; name: string; muscleGroup?: string }
  | { kind: "delete" };

interface ExerciseFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Sem exercício: adicionar. Com: editar (e trocar ou remover). */
  exercise?: ApiWorkoutExercise | null;
  busy?: boolean;
  onSubmit: (result: ExerciseFormResult) => void;
}

const toNumber = (value: string): number | null => {
  if (value.trim() === "") return null;
  const n = Number(value.replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

/**
 * Adicionar, editar ou trocar um exercício de um treino do programa. Usa a
 * busca e o visual do modal da ficha semanal, com os campos do programa:
 * medida, RIR alvo, tempo, distância, por lado, principal e circuito.
 */
export default function ExerciseFormModal({ isOpen, onClose, exercise, busy, onSubmit }: ExerciseFormModalProps) {
  const editing = !!exercise;
  const [tab, setTab] = useState<"search" | "manual">(editing ? "manual" : "search");
  const [form, setForm] = useState<ExerciseForm>(() => (exercise ? exerciseFormFrom(exercise) : emptyExerciseForm()));
  const [replacing, setReplacing] = useState(false);
  const [replaceName, setReplaceName] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setForm(exercise ? exerciseFormFrom(exercise) : emptyExerciseForm());
    setTab(exercise ? "manual" : "search");
    setReplacing(false);
    setReplaceName("");
    setConfirmDelete(false);
    setTouched(false);
  }, [isOpen, exercise]);

  const error = validateExerciseForm(form, { requireName: !editing });
  const update = (patch: Partial<ExerciseForm>) => setForm((f) => ({ ...f, ...patch }));
  const updateSet = (index: number, patch: Partial<SetForm>) =>
    setForm((f) => ({ ...f, sets: f.sets.map((s, i) => (i === index ? { ...s, ...patch } : s)) }));
  const addSet = () =>
    setForm((f) =>
      f.sets.length >= MAX_SETS
        ? f
        : { ...f, sets: [...f.sets, f.sets.length ? { ...f.sets[f.sets.length - 1] } : emptySet(f.measureType)] },
    );
  const removeSet = (index: number) =>
    setForm((f) => (f.sets.length <= 1 ? f : { ...f, sets: f.sets.filter((_, i) => i !== index) }));

  const handlePick = (result: SearchResult) => {
    if (replacing) {
      onSubmit({ kind: "replace", name: result.name, muscleGroup: result.muscleGroup });
      return;
    }
    update({
      name: result.name,
      muscleGroup: result.muscleGroup || form.muscleGroup,
      videoUrl: result.videoUrl,
      tip: result.tip,
    });
    setTab("manual");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (error) return;
    onSubmit({ kind: "save", form });
  };

  const groups = MUSCLE_GROUPS.includes(form.muscleGroup) || !form.muscleGroup
    ? MUSCLE_GROUPS
    : [form.muscleGroup, ...MUSCLE_GROUPS];
  const usesReps = form.measureType === "load_reps" || form.measureType === "bodyweight_reps";
  const title = replacing ? "Trocar exercício" : editing ? exercise!.name : strings.exercises.addButton;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title}>
      {replacing ? (
        <TabContent>
          <StyledHint>
            O novo exercício fica na mesma posição, com as mesmas séries (sem a carga, que era do
            antigo). O histórico de {exercise!.name} continua guardado.
          </StyledHint>
          <SearchTab onExerciseSelect={handlePick} />
          <StyledFieldGroup>
            <StyledLabel>Ou digite o nome (exercício personalizado)</StyledLabel>
            <StyledInput
              type="text"
              value={replaceName}
              maxLength={80}
              onChange={(e) => setReplaceName(e.target.value)}
              placeholder="Ex.: Agachamento búlgaro"
            />
          </StyledFieldGroup>
          <StyledActions>
            <StyledCancelBtn type="button" onClick={() => setReplacing(false)}>
              Voltar
            </StyledCancelBtn>
            <StyledSubmitBtn
              type="button"
              disabled={busy || !replaceName.trim()}
              onClick={() => onSubmit({ kind: "replace", name: replaceName.trim() })}
            >
              {busy ? strings.common.loading : "Trocar"}
            </StyledSubmitBtn>
          </StyledActions>
        </TabContent>
      ) : (
        <>
          {!editing && (
            <TabContainer>
              <TabButton $isActive={tab === "search"} onClick={() => setTab("search")}>
                Buscar
              </TabButton>
              <TabButton $isActive={tab === "manual"} onClick={() => setTab("manual")}>
                Manual
              </TabButton>
            </TabContainer>
          )}
          <TabContent>
            {tab === "search" ? (
              <SearchTab onExerciseSelect={handlePick} />
            ) : (
              <StyledForm onSubmit={handleSubmit}>
                <StyledFieldGroup>
                  <StyledLabel>{strings.exercises.nameLabel}</StyledLabel>
                  {editing ? (
                    <StyledRow>
                      <StyledHint>{exercise!.name}</StyledHint>
                      <StyledLinkBtn type="button" onClick={() => setReplacing(true)}>
                        Trocar exercício
                      </StyledLinkBtn>
                    </StyledRow>
                  ) : (
                    <StyledInput
                      type="text"
                      placeholder={strings.exercises.namePlaceholder}
                      value={form.name}
                      maxLength={80}
                      onChange={(e) => update({ name: e.target.value })}
                    />
                  )}
                  {!editing && (
                    <StyledHint>Nome fora do catálogo vira um exercício personalizado seu.</StyledHint>
                  )}
                </StyledFieldGroup>

                <StyledFieldGroup>
                  <StyledLabel>{strings.exercises.muscleGroupLabel}</StyledLabel>
                  <StyledMuscleGrid>
                    {groups.map((mg) => (
                      <StyledMuscleChip
                        key={mg}
                        type="button"
                        $selected={form.muscleGroup === mg}
                        onClick={() => update({ muscleGroup: mg })}
                      >
                        {mg}
                      </StyledMuscleChip>
                    ))}
                  </StyledMuscleGrid>
                </StyledFieldGroup>

                <StyledFieldGroup>
                  <StyledLabel>Medida</StyledLabel>
                  <StyledSegmented>
                    {MEASURE_OPTIONS.map((m) => (
                      <StyledSegmentBtn
                        key={m.value}
                        type="button"
                        $active={form.measureType === m.value}
                        onClick={() => setForm((f) => withMeasure(f, m.value))}
                      >
                        {m.label}
                      </StyledSegmentBtn>
                    ))}
                  </StyledSegmented>
                </StyledFieldGroup>

                <StyledFieldGroup>
                  <StyledRow>
                    <StyledLabel>Por lado (unilateral)</StyledLabel>
                    <StyledSwitch
                      type="button"
                      role="switch"
                      aria-checked={form.perSide}
                      aria-label="Por lado"
                      $on={form.perSide}
                      onClick={() => update({ perSide: !form.perSide })}
                    />
                  </StyledRow>
                  <StyledRow>
                    <StyledLabel>Exercício principal</StyledLabel>
                    <StyledSwitch
                      type="button"
                      role="switch"
                      aria-checked={form.isMain}
                      aria-label="Exercício principal"
                      $on={form.isMain}
                      onClick={() => update({ isMain: !form.isMain })}
                    />
                  </StyledRow>
                  <StyledHint>Principal ganha +1 incremento de carga no começo de cada ciclo.</StyledHint>
                </StyledFieldGroup>

                <StyledFieldGroup>
                  <StyledLabel>Circuito</StyledLabel>
                  <StyledInput
                    type="text"
                    value={form.groupId}
                    maxLength={20}
                    placeholder="Vazio = fora de circuito. Ex.: C1"
                    onChange={(e) => update({ groupId: e.target.value })}
                  />
                  {form.groupId.trim() && (
                    <StyledWrapRow>
                      <StyledSeriesInputGroup>
                        <StyledRepsInput
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={20}
                          placeholder="—"
                          value={form.rounds ?? ""}
                          onChange={(e) => update({ rounds: toNumber(e.target.value) })}
                          aria-label="Voltas do circuito"
                        />
                        <StyledSeriesInputLabel>voltas</StyledSeriesInputLabel>
                      </StyledSeriesInputGroup>
                      <StyledSeriesInputGroup $primary>
                        <Timer size={13} style={{ flexShrink: 0 }} />
                        <StyledSeriesRestInput
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={3600}
                          placeholder="—"
                          value={form.restBetweenRoundsSec ?? ""}
                          onChange={(e) => update({ restBetweenRoundsSec: toNumber(e.target.value) })}
                          aria-label="Descanso entre voltas em segundos"
                        />
                        <StyledSeriesInputLabel>s entre voltas</StyledSeriesInputLabel>
                      </StyledSeriesInputGroup>
                    </StyledWrapRow>
                  )}
                  <StyledHint>Exercícios com o mesmo nome de circuito são feitos em sequência, por voltas.</StyledHint>
                </StyledFieldGroup>

                <StyledFieldGroup>
                  <StyledLabel>{strings.exercises.seriesLabel}</StyledLabel>
                  {form.sets.map((set, i) => (
                    <StyledSeriesRow key={i}>
                      <StyledSeriesTopRow>
                        <StyledSeriesIndex>{i + 1}</StyledSeriesIndex>
                        <StyledSegmented>
                          {SERIES_TYPE_OPTIONS.map((t) => (
                            <StyledSegmentBtn
                              key={t.value}
                              type="button"
                              $active={set.type === t.value}
                              onClick={() => updateSet(i, { type: t.value })}
                            >
                              {t.label}
                            </StyledSegmentBtn>
                          ))}
                        </StyledSegmented>
                        <StyledRemoveBtn
                          type="button"
                          onClick={() => removeSet(i)}
                          disabled={form.sets.length === 1}
                          aria-label={strings.common.ariaRemoveSet}
                        >
                          ×
                        </StyledRemoveBtn>
                      </StyledSeriesTopRow>
                      <StyledWrapRow>
                        {usesReps && (
                          <StyledSeriesInputGroup>
                            <StyledRepsInput
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={200}
                              value={set.repsMin ?? ""}
                              onChange={(e) => updateSet(i, { repsMin: toNumber(e.target.value) })}
                              aria-label={`Série ${i + 1} mínimo de reps`}
                            />
                            <StyledSeriesInputLabel style={{ opacity: 0.5 }}>a</StyledSeriesInputLabel>
                            <StyledRepsInput
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={200}
                              value={set.repsMax ?? ""}
                              onChange={(e) => updateSet(i, { repsMax: toNumber(e.target.value) })}
                              aria-label={`Série ${i + 1} máximo de reps`}
                            />
                            <StyledSeriesInputLabel>reps</StyledSeriesInputLabel>
                          </StyledSeriesInputGroup>
                        )}
                        {form.measureType === "time" && (
                          <StyledSeriesInputGroup>
                            <StyledRepsInput
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={3600}
                              value={set.durationSec ?? ""}
                              onChange={(e) => updateSet(i, { durationSec: toNumber(e.target.value) })}
                              aria-label={`Série ${i + 1} tempo em segundos`}
                            />
                            <StyledSeriesInputLabel>s</StyledSeriesInputLabel>
                          </StyledSeriesInputGroup>
                        )}
                        {form.measureType === "distance" && (
                          <StyledSeriesInputGroup>
                            <StyledRepsInput
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={50000}
                              value={set.distanceM ?? ""}
                              onChange={(e) => updateSet(i, { distanceM: toNumber(e.target.value) })}
                              aria-label={`Série ${i + 1} distância em metros`}
                            />
                            <StyledSeriesInputLabel>m</StyledSeriesInputLabel>
                          </StyledSeriesInputGroup>
                        )}
                        {form.measureType === "load_reps" && (
                          <StyledSeriesInputGroup>
                            <StyledRepsInput
                              type="number"
                              inputMode="decimal"
                              min={0}
                              max={500}
                              step="0.5"
                              placeholder="—"
                              value={set.load ?? ""}
                              onChange={(e) => updateSet(i, { load: toNumber(e.target.value) })}
                              aria-label={`Série ${i + 1} carga em kg`}
                            />
                            <StyledSeriesInputLabel>kg</StyledSeriesInputLabel>
                          </StyledSeriesInputGroup>
                        )}
                        <StyledSeriesInputGroup>
                          <StyledSeriesInputLabel>RIR</StyledSeriesInputLabel>
                          <StyledRepsInput
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={10}
                            placeholder="—"
                            value={set.rir ?? ""}
                            onChange={(e) => updateSet(i, { rir: toNumber(e.target.value) })}
                            aria-label={`Série ${i + 1} RIR alvo`}
                          />
                        </StyledSeriesInputGroup>
                        <StyledSeriesInputGroup $primary>
                          <Timer size={13} style={{ flexShrink: 0 }} />
                          <StyledSeriesRestInput
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={3600}
                            placeholder="—"
                            value={set.restSec ?? ""}
                            onChange={(e) => updateSet(i, { restSec: toNumber(e.target.value) })}
                            aria-label={`Série ${i + 1} descanso em segundos`}
                          />
                          <StyledSeriesInputLabel>s</StyledSeriesInputLabel>
                        </StyledSeriesInputGroup>
                      </StyledWrapRow>
                    </StyledSeriesRow>
                  ))}
                  {form.sets.length < MAX_SETS && (
                    <StyledAddSeriesBtn type="button" onClick={addSet}>
                      + {strings.exercises.addSeriesButton}
                    </StyledAddSeriesBtn>
                  )}
                </StyledFieldGroup>

                {touched && error && <StyledError>{error}</StyledError>}

                {editing && (
                  <StyledFieldGroup>
                    {confirmDelete ? (
                      <StyledRow>
                        <StyledHint>Remover {exercise!.name} deste treino?</StyledHint>
                        <StyledDangerBtn type="button" disabled={busy} onClick={() => onSubmit({ kind: "delete" })}>
                          Remover
                        </StyledDangerBtn>
                      </StyledRow>
                    ) : (
                      <StyledLinkBtn type="button" $danger onClick={() => setConfirmDelete(true)}>
                        Remover do treino
                      </StyledLinkBtn>
                    )}
                  </StyledFieldGroup>
                )}

                <StyledActions>
                  <StyledCancelBtn type="button" onClick={onClose}>
                    {strings.exercises.cancelButton}
                  </StyledCancelBtn>
                  <StyledSubmitBtn type="submit" disabled={busy || (touched && !!error)}>
                    {busy ? strings.common.loading : strings.exercises.saveButton}
                  </StyledSubmitBtn>
                </StyledActions>
              </StyledForm>
            )}
          </TabContent>
        </>
      )}
    </Modal>
  );
}

const StyledWrapRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
`;

const StyledLinkBtn = styled.button<{ $danger?: boolean }>`
  min-height: 44px;
  background: none;
  border: none;
  padding: 0;
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  color: ${({ theme, $danger }) => ($danger ? theme.colors.error : theme.colors.primaryText)};
  cursor: pointer;
  text-align: left;
  flex-shrink: 0;
`;

const StyledDangerBtn = styled.button`
  border: none;
  border-radius: ${({ theme }) => theme.borderRadius.chip};
  min-height: 44px;
  padding: 0 16px;
  background: ${({ theme }) => theme.colors.error};
  color: ${({ theme }) => theme.colors.onPrimary};
  font-family: inherit;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;

  &:disabled {
    opacity: 0.5;
  }
`;
