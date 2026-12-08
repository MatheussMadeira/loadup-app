"use client";

import { useMemo, useState } from "react";
import { Check, Pencil, Trash2, X } from "lucide-react";

import { GlassSheet } from "@/components/ui";
import { toast } from "sonner";

import { strings } from "@/constants/strings";
import { useUpdateRecord, useDeleteRecord } from "@/hooks/useSession";
import { recordMeasure, recordUpdatePayload, recordValueText } from "@/lib/program";
import { Exercise, LoggedSet, TrainingSession } from "@/types";
import { SERIES_ABBR, SERIES_COLOR } from "../../utils";
import { useScrollLock } from "@/hooks/useScrollLock";

import {
  EditField,
  EditFieldLabel,
  EditFieldsRow,
  EditInput,
  EmptyText,
  ExerciseGroup,
  ExerciseGroupHeader,
  ExerciseGroupName,
  IconBtn,
  RowActions,
  SeriesBadge,
  SeriesList,
  SeriesOrder,
  SeriesRow,
  SeriesStatItem,
  SeriesStats,
  SheetBody,
} from "./styles";

interface SessionEditDrawerProps {
  open: boolean;
  onClose: () => void;
  session: TrainingSession;
  exercises: Exercise[];
}

interface EditDraft {
  weight: string;
  repsCompleted: string;
  restTime: string;
  /** Tempo (s) ou distância (m), numa série que mede isso. */
  amount: string;
}

export default function SessionEditDrawer({
  open,
  onClose,
  session,
  exercises,
}: SessionEditDrawerProps) {
  const updateRecord = useUpdateRecord(session._id);
  const deleteRecord = useDeleteRecord(session._id);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<EditDraft>({
    weight: "0",
    repsCompleted: "0",
    restTime: "0",
    amount: "0",
  });
  // Modo programa: carga 0 = peso do corpo.
  const minWeight = session.workoutId ? 0 : 0.5;
  const [busyId, setBusyId] = useState<string | null>(null);
  useScrollLock(open);

  const groups = useMemo(() => {
    const byName = new Map<string, LoggedSet[]>();
    (session.records ?? []).forEach((record) => {
      const list = byName.get(record.exerciseName) ?? [];
      list.push(record);
      byName.set(record.exerciseName, list);
    });
    byName.forEach((list) => list.sort((a, b) => a.seriesOrder - b.seriesOrder));

    const knownNames = exercises
      .map((ex) => ex.name)
      .filter((name) => byName.has(name));
    const extraNames = Array.from(byName.keys()).filter(
      (name) => !knownNames.includes(name),
    );

    return [...knownNames, ...extraNames].map((name) => ({
      name,
      muscleGroup: exercises.find((ex) => ex.name === name)?.muscleGroup,
      records: byName.get(name)!,
    }));
  }, [session.records, exercises]);

  const handleEditClick = (record: LoggedSet) => {
    setEditingId(record._id);
    setDraft({
      weight: String(record.weight ?? 0),
      repsCompleted: String(record.repsCompleted ?? 0),
      restTime: String(record.restTime),
      amount: String(record.durationSec ?? record.distanceM ?? 0),
    });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
  };

  // Série ainda na fila offline: o servidor não conhece esse id.
  const notSyncedYet = (recordId: string) => {
    if (!recordId.startsWith("optimistic-")) return false;
    toast.info("Essa série ainda está sendo enviada. Tente de novo quando ela sincronizar.");
    return true;
  };

  const handleConfirmEdit = (record: LoggedSet) => {
    const recordId = record._id;
    // Série ainda na fila também pode ser editada: a edição vai para a fila
    // depois dela (só excluir espera a sincronização).
    // Mesmos limites do backend (I6).
    const payload = recordUpdatePayload(
      record,
      { weight: draft.weight, reps: draft.repsCompleted, rest: draft.restTime, amount: draft.amount },
      minWeight,
    );

    setBusyId(recordId);
    updateRecord.mutate(
      { record, payload },
      {
        onSuccess: (outcome) => {
          if (outcome.kind === "queued") {
            toast.info("Sem conexão: edição salva no aparelho. Ela será enviada quando o sinal voltar.", {
              id: "edit-queued",
              duration: 5000,
            });
          }
          setEditingId(null);
        },
        onError: () => toast.error("Erro ao salvar. Tente novamente."),
        onSettled: () => setBusyId(null),
      },
    );
  };

  const handleDelete = (recordId: string) => {
    if (notSyncedYet(recordId)) return;
    setBusyId(recordId);
    deleteRecord.mutate(recordId, {
      onError: () => toast.error("Erro ao excluir. Tente novamente."),
      onSettled: () => setBusyId(null),
    });
  };

  return (
    <GlassSheet open={open} onClose={onClose} title={strings.workout.loggedSetsTitle} maxHeight="85dvh">
        <SheetBody>
          {groups.length === 0 ? (
            <EmptyText>{strings.workout.emptyLogTitle}</EmptyText>
          ) : (
            groups.map((group) => (
              <ExerciseGroup key={group.name}>
                <ExerciseGroupHeader>
                  <ExerciseGroupName>{group.name}</ExerciseGroupName>
                </ExerciseGroupHeader>
                <SeriesList>
                  {group.records.map((record) => {
                    const isEditing = editingId === record._id;
                    const isBusy = busyId === record._id;
                    const color = SERIES_COLOR[record.seriesType];

                    return (
                      <SeriesRow key={record._id}>
                        <SeriesBadge $bg={color.bg} $text={color.text}>
                          {SERIES_ABBR[record.seriesType]}
                        </SeriesBadge>
                        <SeriesOrder>{record.seriesOrder}</SeriesOrder>

                        {isEditing ? (
                          <EditFieldsRow>
                            <EditField>
                              <EditFieldLabel>
                                {strings.workout.weightShort}
                              </EditFieldLabel>
                              <EditInput
                                type="number"
                                step={0.5}
                                min={minWeight}
                                value={draft.weight}
                                onChange={(e) =>
                                  setDraft((d) => ({
                                    ...d,
                                    weight: e.target.value,
                                  }))
                                }
                              />
                            </EditField>
                            {recordMeasure(record) === "reps" ? (
                            <EditField>
                              <EditFieldLabel>
                                {strings.workout.repsShort}
                              </EditFieldLabel>
                              <EditInput
                                type="number"
                                step={1}
                                min={0}
                                value={draft.repsCompleted}
                                onChange={(e) =>
                                  setDraft((d) => ({
                                    ...d,
                                    repsCompleted: e.target.value,
                                  }))
                                }
                              />
                            </EditField>
                            ) : (
                            <EditField>
                              <EditFieldLabel>
                                {recordMeasure(record) === "time" ? "Tempo (s)" : "Distância (m)"}
                              </EditFieldLabel>
                              <EditInput
                                type="number"
                                step={recordMeasure(record) === "time" ? 5 : 1}
                                min={1}
                                value={draft.amount}
                                onChange={(e) =>
                                  setDraft((d) => ({
                                    ...d,
                                    amount: e.target.value,
                                  }))
                                }
                              />
                            </EditField>
                            )}
                            <EditField>
                              <EditFieldLabel>
                                {strings.workout.restShort}
                              </EditFieldLabel>
                              <EditInput
                                type="number"
                                step={5}
                                min={0}
                                value={draft.restTime}
                                onChange={(e) =>
                                  setDraft((d) => ({
                                    ...d,
                                    restTime: e.target.value,
                                  }))
                                }
                              />
                            </EditField>
                          </EditFieldsRow>
                        ) : (
                          <SeriesStats>
                            <SeriesStatItem>{recordValueText(record)}</SeriesStatItem>
                            <SeriesStatItem>
                              {record.restTime}s
                            </SeriesStatItem>
                          </SeriesStats>
                        )}

                        <RowActions>
                          {isEditing ? (
                            <>
                              <IconBtn
                                type="button"
                                onClick={handleCancelEdit}
                                disabled={isBusy}
                                aria-label={strings.common.ariaCancelEdit}
                              >
                                <X size={15} />
                              </IconBtn>
                              <IconBtn
                                type="button"
                                $variant="primary"
                                onClick={() => handleConfirmEdit(record)}
                                disabled={isBusy}
                                aria-label={strings.common.ariaConfirmEdit}
                              >
                                <Check size={15} />
                              </IconBtn>
                            </>
                          ) : (
                            <>
                              <IconBtn
                                type="button"
                                onClick={() => handleEditClick(record)}
                                disabled={isBusy}
                                aria-label={strings.common.ariaEditSet}
                              >
                                <Pencil size={14} />
                              </IconBtn>
                              <IconBtn
                                type="button"
                                $variant="danger"
                                onClick={() => handleDelete(record._id)}
                                disabled={isBusy}
                                aria-label={strings.common.ariaDeleteSet}
                              >
                                <Trash2 size={14} />
                              </IconBtn>
                            </>
                          )}
                        </RowActions>
                      </SeriesRow>
                    );
                  })}
                </SeriesList>
              </ExerciseGroup>
            ))
          )}
        </SheetBody>
    </GlassSheet>
  );
}
