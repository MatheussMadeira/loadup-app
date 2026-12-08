"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

import { toast } from "sonner";

import { strings } from "@/constants/strings";
import { useProgressionChart } from "@/hooks/useProgression";
import { newClientId, useAddRecord, useUpdateRecord } from "@/hooks/useSession";
import { recordDroppedToastId } from "@/hooks/useOfflineSync";
import { RecordQueuedError } from "@/lib/offlineQueue";
import { measureOf, recordUpdatePayload, seriesGoalLabel } from "@/lib/program";
import { resolveDisplayValue } from "@/lib/resolveDisplayValue";
import { trainingSheetService } from "@/services/trainingSheetService";
import {
  AddRecordResponse,
  DayOfWeek,
  Exercise,
  LoggedSet,
  Series,
  SeriesType,
} from "@/types";

import { SERIES_ABBR, SERIES_COLOR } from "../../utils";

import NumPad from "../NumPad";

import {
  StyledActionRow,
  StyledCardControls,
  StyledCardLabel,
  StyledCardTopRow,
  StyledCardValue,
  StyledCheckBtn,
  StyledControlBtn,
  StyledCounterCard,
  StyledEditPencilBtn,
  StyledFieldLabel,
  StyledInput,
  StyledInputField,
  StyledLoggedLabel,
  StyledLoggedSummary,
  StyledLoggedValue,
  StyledNumPadTrigger,
  StyledSeriesDot,
  StyledSeriesDots,
  StyledSeriesGoal,
  StyledSeriesInputsRow,
  StyledSeriesMetaLabel,
  StyledSeriesName,
  StyledSeriesRow,
  StyledSeriesTopRow,
  StyledSeriesTypeBadge,
} from "./styles";

const SERIES_TYPE_LABEL: Record<SeriesType, string> = {
  warmup: "AQUECIMENTO",
  adaptation: "ADAPTAÇÃO",
  work: "TRABALHO",
  drop: "DROP SET",
  failure: "ATÉ A FALHA",
};

const EDIT_QUEUED =
  "Sem conexão: edição salva no aparelho. Ela será enviada quando o sinal voltar.";

export interface SeriesInputRowHandle {
  check: () => Promise<boolean>;
  getRestTime: () => number;
  getWeight: () => number;
  /**
   * Promise do registro de série que acabou de ser disparado por `check()`,
   * pra quem precisar saber o resultado da rede (ex.: se veio um alerta de
   * platô) sem reintroduzir a espera de round-trip que `check()` evita.
   * Só não-nula logo após `check()` registrar uma série de trabalho nova.
   */
  getPendingRecordResult: () => Promise<AddRecordResponse | null> | null;
}

interface SeriesInputRowProps {
  exercise: Exercise;
  series: Series;
  seriesIndex: number;
  sessionId: string;
  loggedSet: LoggedSet | undefined;
  isReadOnly: boolean;
  inputsOnly?: boolean;
  resolvedWeight?: number | null;
  previousWeight?: number | null;
  previousReps?: number | null;
  previousRestTime?: number | null;
  dayOfWeek?: DayOfWeek;
  /**
   * Modo programa: carga mínima 0 (peso do corpo) em vez de 0,5 kg. As
   * sugestões do treino são sincronizadas pelo backend ao concluir.
   */
  allowBodyweight?: boolean;
}

function KeypadIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
      <path d="M20 3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-9 3h2v2h-2V6zm0 4h2v2h-2v-2zM8 6h2v2H8V6zm0 4h2v2H8v-2zm-2 8H4v-2h2v2zm0-4H4v-2h2v2zm0-4H4V8h2v2zm0-4H4V6h2v2zm10 12H8v-2h8v2zm2-4h-2v-2h2v2zm0-4h-2v-2h2v2zm0-4h-2V6h2v2zm2 12h-2v-2h2v2zm0-4h-2v-2h2v2zm0-4h-2V8h2v2zm0-4h-2V6h2v2z" />
    </svg>
  );
}

function formatNumber(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

const SeriesInputRow = forwardRef<SeriesInputRowHandle, SeriesInputRowProps>(
  function SeriesInputRow(
    {
      exercise,
      series,
      seriesIndex,
      sessionId,
      loggedSet,
      isReadOnly,
      inputsOnly = false,
      resolvedWeight,
      previousWeight,
      previousReps,
      previousRestTime,
      dayOfWeek,
      allowBodyweight = false,
    },
    ref,
  ) {
    const measure = measureOf(series);
    const minWeight = allowBodyweight ? 0 : 0.5;
    const addRecord = useAddRecord(sessionId);
    const updateRecord = useUpdateRecord(sessionId);
    const chart = useProgressionChart(exercise.name, series.type);
    const pendingRecordRef = useRef<Promise<AddRecordResponse | null> | null>(null);
    const weightInitialized = useRef(false);
    const [isEditing, setIsEditing] = useState(false);
    const [weight, setWeight] = useState<string>(allowBodyweight ? "0" : "0.5");

    useEffect(() => {
      if (weightInitialized.current) return;
      const chartLast =
        chart.data?.chartData[chart.data.chartData.length - 1]?.weight ?? null;
      const resolved = resolveDisplayValue({
        logged: resolvedWeight,
        suggested: series.suggestedWeight,
        chartLast,
        previousInSession: previousWeight,
      });
      if (resolved != null) {
        setWeight(String(resolved));
        weightInitialized.current = true;
      }
    }, [chart.data, series.suggestedWeight, previousWeight, resolvedWeight]);

    const repsInitialized = useRef(false);
    const [reps, setReps] = useState<string>(
      String(series.repsMax ?? series.repsMin ?? 10),
    );

    useEffect(() => {
      if (repsInitialized.current) return;
      const chartLast =
        chart.data?.chartData[chart.data.chartData.length - 1]?.reps ?? null;
      const resolved = resolveDisplayValue({
        suggested: series.suggestedReps,
        chartLast,
        previousInSession: previousReps,
      });
      if (resolved != null) {
        setReps(String(resolved));
        repsInitialized.current = true;
      }
    }, [chart.data, series.suggestedReps, previousReps]);

    const restInitialized = useRef(false);
    const [rest, setRest] = useState<string>(String(series.restTime ?? "0"));

    useEffect(() => {
      if (restInitialized.current) return;
      // Sem dado de restTime no gráfico de progressão — só suggestedRestTime
      // (sincronizado ao concluir o treino) e o fallback da sessão atual.
      const resolved = resolveDisplayValue({
        suggested: series.suggestedRestTime,
        previousInSession: previousRestTime,
      });
      if (resolved != null) {
        setRest(String(resolved));
        restInitialized.current = true;
      }
    }, [series.suggestedRestTime, previousRestTime]);
    // Série por tempo (s) ou distância (m): a meta do plano é o ponto de partida.
    const [amount, setAmount] = useState<string>(
      String(measure === "time" ? (series.durationSec ?? 30) : (series.distanceM ?? 100)),
    );
    const amountStep = measure === "time" ? 5 : 10;
    const amountLabel = measure === "time" ? "Tempo (s)" : "Distância (m)";

    const [numpadTarget, setNumpadTarget] = useState<"weight" | "rest" | "amount" | null>(
      null,
    );

    const showInputs = !loggedSet || isEditing;
    const color = SERIES_COLOR[series.type];
    const isBusy = addRecord.isPending || updateRecord.isPending;

    const adjustValue = (value: string, delta: number, min = 0) => {
      const parsed = parseFloat(value) || 0;
      const nextValue = Math.max(min, parsed + delta);
      return String(nextValue);
    };

    const persistSeriesSuggestions = useCallback(
      (values: { weight: number; reps: number; restTime: number }) => {
        if (!dayOfWeek) return;
        trainingSheetService
          .updateSeriesSuggestions(dayOfWeek, exercise._id, seriesIndex + 1, {
            suggestedWeight: values.weight,
            suggestedReps: values.reps,
            suggestedRestTime: values.restTime,
          })
          .catch(() => {});
      },
      [dayOfWeek, exercise._id, seriesIndex],
    );

    const handleCheck = useCallback((): Promise<boolean> => {
      pendingRecordRef.current = null;
      if (isBusy || isReadOnly) return Promise.resolve(false);
      if (loggedSet && !isEditing) return Promise.resolve(true);

      const parsedWeight = parseFloat(weight);
      const safeWeight = Math.min(500, parsedWeight >= minWeight ? parsedWeight : minWeight);
      // Mesmos limites do backend (I6): fora deles a série seria recusada.
      const safeReps = Math.min(200, Math.max(0, parseInt(reps, 10) || 0));
      const safeRest = Math.min(3600, Math.max(0, parseInt(rest, 10) || 0));
      const safeAmount =
        measure === "time"
          ? Math.min(3600, Math.max(1, parseInt(amount, 10) || 1))
          : Math.min(50000, Math.max(1, parseFloat(amount) || 1));

      const base = {
        exerciseName: exercise.name,
        seriesType: series.type,
        seriesOrder: seriesIndex + 1,
        restTime: safeRest,
      };
      // Tempo/distância: carga só se houver (ex.: farmer walk com halteres).
      const payload =
        measure === "reps"
          ? { ...base, weight: safeWeight, repsCompleted: safeReps }
          : {
              ...base,
              ...(safeWeight > 0 && { weight: safeWeight }),
              ...(measure === "time" ? { durationSec: safeAmount } : { distanceM: safeAmount }),
            };

      if (isEditing && loggedSet) {
        // Vale também para a série que ainda está na fila: a edição vai para
        // a fila depois dela.
        return new Promise((resolve) => {
          updateRecord.mutate(
            {
              record: loggedSet,
              // Só o que pode mudar numa série já registrada (I5); tempo ou
              // distância numa série que mede isso.
              payload: recordUpdatePayload(loggedSet, { weight, reps, rest, amount }, minWeight),
            },
            {
              onSuccess: (outcome) => {
                if (outcome.kind === "queued") toast.info(EDIT_QUEUED, { id: "edit-queued", duration: 5000 });
                setIsEditing(false);
                if (measure === "reps") persistSeriesSuggestions({
                  weight: safeWeight,
                  reps: safeReps,
                  restTime: safeRest,
                });
                resolve(true);
              },
              onError: () => {
                toast.error("Erro ao salvar. Tente novamente.");
                resolve(false);
              },
            },
          );
        });
      }

      // Registro novo: a serie vai para a fila offline (IndexedDB) com um
      // clientId e aparece no cache na hora (`onMutate`), entao a UI segue sem
      // esperar o round-trip. O envio termina em background; se a rede cair,
      // a fila reenvia depois e o backend descarta repetidos pelo clientId.
      //
      // `pendingRecordRef` guarda essa mesma resposta separadamente, pra quem
      // precisa saber se veio um alerta de platô (SessionView) poder esperar
      // só por isso, sem reintroduzir a espera de round-trip aqui.
      const clientId = newClientId();
      const pending = new Promise<AddRecordResponse | null>((resolveRecord) => {
        addRecord.mutate(
          { ...payload, clientId },
          {
            onSuccess: (data) => {
              persistSeriesSuggestions({
                weight: safeWeight,
                reps: safeReps,
                restTime: safeRest,
              });
              resolveRecord(data);
            },
            onError: (error) => {
              if (error instanceof RecordQueuedError) {
                toast.info(
                  "Sem conexão: série salva no aparelho. Ela será enviada quando o sinal voltar.",
                  { id: "record-queued", duration: 5000 },
                );
              } else {
                // O servidor recusou de vez e o useAddRecord ja tirou a serie
                // do cache; avisa qual precisa refazer, ja que o usuario
                // seguiu em frente enquanto isso.
                toast.error(
                  `Série ${seriesIndex + 1} de ${exercise.name} não foi salva` +
                    `${error.message ? ` (${error.message})` : ""}. ` +
                    `Refaça o registro pelo menu de edição do treino.`,
                  // Mesmo id do aviso do useOfflineSync: um só toast.
                  { id: recordDroppedToastId(clientId), duration: 8000 },
                );
              }
              resolveRecord(null);
            },
          },
        );
      });
      pendingRecordRef.current = pending;

      return Promise.resolve(true);
    }, [
      isBusy,
      isReadOnly,
      loggedSet,
      isEditing,
      weight,
      reps,
      rest,
      amount,
      measure,
      minWeight,
      exercise.name,
      series.type,
      seriesIndex,
      updateRecord,
      addRecord,
      persistSeriesSuggestions,
    ]);

    useImperativeHandle(
      ref,
      () => ({
        check: handleCheck,
        getRestTime: () =>
          Math.max(0, parseInt(rest, 10) || series.restTime || 0),
        getWeight: () => parseFloat(weight) || minWeight,
        getPendingRecordResult: () => pendingRecordRef.current,
      }),
      [handleCheck, rest, series.restTime, weight, minWeight],
    );

    const handleEditClick = () => {
      if (!loggedSet) return;
      setWeight(String(loggedSet.weight ?? minWeight));
      setReps(String(loggedSet.repsCompleted ?? 0));
      setRest(String(loggedSet.restTime));
      const loggedAmount = loggedSet.durationSec ?? loggedSet.distanceM;
      if (loggedAmount !== undefined) setAmount(String(loggedAmount));
      setIsEditing(true);
    };

    return (
      <StyledSeriesRow
        $logged={!!loggedSet && !isEditing}
        $inputsOnly={inputsOnly}
      >
        {!inputsOnly && (
          <StyledSeriesTopRow>
            <StyledSeriesTypeBadge $bg={color.bg} $text={color.text}>
              {SERIES_ABBR[series.type]}
            </StyledSeriesTypeBadge>
            <StyledSeriesName>
              {strings.workout.seriesLabel(seriesIndex + 1)}
            </StyledSeriesName>
            <StyledSeriesGoal>
              {measure !== "reps" || series.perSide
                ? seriesGoalLabel(series)
                : series.repsMin === series.repsMax
                  ? strings.workout.goalLabel(series.repsMin)
                  : strings.workout.goalRangeLabel(
                      series.repsMin,
                      series.repsMax,
                    )}
            </StyledSeriesGoal>
          </StyledSeriesTopRow>
        )}

        {showInputs ? (
          <>
            {inputsOnly && (
              <StyledSeriesMetaLabel $bg={color.bg}>
                {SERIES_TYPE_LABEL[series.type]}
                {" · "}
                {seriesGoalLabel(series)}
                {series.rirTarget !== undefined && ` · RIR ${series.rirTarget}`}
              </StyledSeriesMetaLabel>
            )}
            <StyledSeriesInputsRow>
              <StyledCounterCard>
                <StyledCardTopRow>
                  <StyledCardLabel>
                    {strings.workout.weightShort}
                  </StyledCardLabel>
                  {!isReadOnly && (
                    <StyledNumPadTrigger
                      type="button"
                      aria-label="Digitar peso"
                      onClick={() => setNumpadTarget("weight")}
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                      >
                        <path d="M20 3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-9 3h2v2h-2V6zm0 4h2v2h-2v-2zM8 6h2v2H8V6zm0 4h2v2H8v-2zm-2 8H4v-2h2v2zm0-4H4v-2h2v2zm0-4H4V8h2v2zm0-4H4V6h2v2zm10 12H8v-2h8v2zm2-4h-2v-2h2v2zm0-4h-2v-2h2v2zm0-4h-2V6h2v2zm2 12h-2v-2h2v2zm0-4h-2v-2h2v2zm0-4h-2V8h2v2zm0-4h-2V6h2v2z" />
                      </svg>
                    </StyledNumPadTrigger>
                  )}
                </StyledCardTopRow>
                <StyledCardValue>
                  {formatNumber(parseFloat(weight) || minWeight)}
                </StyledCardValue>
                <StyledCardControls>
                  <StyledControlBtn
                    type="button"
                    onClick={() => setWeight(adjustValue(weight, -0.5, minWeight))}
                    disabled={isReadOnly}
                  >
                    -
                  </StyledControlBtn>
                  <StyledControlBtn
                    type="button"
                    $filled
                    onClick={() => setWeight(adjustValue(weight, 0.5, minWeight))}
                    disabled={isReadOnly}
                  >
                    +
                  </StyledControlBtn>
                </StyledCardControls>
              </StyledCounterCard>

              {measure !== "reps" ? (
                <StyledCounterCard>
                  <StyledCardTopRow>
                    <StyledCardLabel>{amountLabel}</StyledCardLabel>
                    {!isReadOnly && (
                      <StyledNumPadTrigger
                        type="button"
                        aria-label={`Digitar ${amountLabel.toLowerCase()}`}
                        onClick={() => setNumpadTarget("amount")}
                      >
                        <KeypadIcon />
                      </StyledNumPadTrigger>
                    )}
                  </StyledCardTopRow>
                  <StyledCardValue>{formatNumber(parseFloat(amount) || 0)}</StyledCardValue>
                  <StyledCardControls>
                    <StyledControlBtn
                      type="button"
                      onClick={() => setAmount(adjustValue(amount, -amountStep, 1))}
                      disabled={isReadOnly}
                    >
                      -
                    </StyledControlBtn>
                    <StyledControlBtn
                      type="button"
                      $filled
                      onClick={() => setAmount(adjustValue(amount, amountStep, 1))}
                      disabled={isReadOnly}
                    >
                      +
                    </StyledControlBtn>
                  </StyledCardControls>
                </StyledCounterCard>
              ) : (
              <StyledCounterCard>
                <StyledCardLabel>
                  {strings.workout.repsShort}
                  {series.perSide ? " / lado" : ""}
                </StyledCardLabel>
                <StyledCardValue>
                  {formatNumber(
                    parseFloat(reps) || series.repsMax || series.repsMin || 0,
                  )}
                </StyledCardValue>
                <StyledCardControls>
                  <StyledControlBtn
                    type="button"
                    onClick={() => setReps(adjustValue(reps, -1, 0))}
                    disabled={isReadOnly}
                  >
                    -
                  </StyledControlBtn>
                  <StyledControlBtn
                    type="button"
                    $filled
                    onClick={() => setReps(adjustValue(reps, 1, 0))}
                    disabled={isReadOnly}
                  >
                    +
                  </StyledControlBtn>
                </StyledCardControls>
              </StyledCounterCard>
              )}

              <StyledCounterCard>
                <StyledCardTopRow>
                  <StyledCardLabel>{strings.workout.restShort}</StyledCardLabel>
                  {!isReadOnly && (
                    <StyledNumPadTrigger
                      type="button"
                      aria-label="Digitar descanso"
                      onClick={() => setNumpadTarget("rest")}
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                      >
                        <path d="M20 3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-9 3h2v2h-2V6zm0 4h2v2h-2v-2zM8 6h2v2H8V6zm0 4h2v2H8v-2zm-2 8H4v-2h2v2zm0-4H4v-2h2v2zm0-4H4V8h2v2zm0-4H4V6h2v2zm10 12H8v-2h8v2zm2-4h-2v-2h2v2zm0-4h-2v-2h2v2zm0-4h-2V6h2v2zm2 12h-2v-2h2v2zm0-4h-2v-2h2v2zm0-4h-2V8h2v2zm0-4h-2V6h2v2z" />
                      </svg>
                    </StyledNumPadTrigger>
                  )}
                </StyledCardTopRow>
                <StyledCardValue>
                  {formatNumber(parseFloat(rest) || series.restTime || 0)}
                </StyledCardValue>
                <StyledCardControls>
                  <StyledControlBtn
                    type="button"
                    onClick={() => setRest(adjustValue(rest, -5, 0))}
                    disabled={isReadOnly}
                  >
                    -
                  </StyledControlBtn>
                  <StyledControlBtn
                    type="button"
                    $filled
                    onClick={() => setRest(adjustValue(rest, 5, 0))}
                    disabled={isReadOnly}
                  >
                    +
                  </StyledControlBtn>
                </StyledCardControls>
              </StyledCounterCard>
            </StyledSeriesInputsRow>
          </>
        ) : (
          <StyledLoggedSummary>
            {loggedSet!.weight !== undefined && (
              <div>
                <StyledLoggedLabel>
                  {strings.workout.weightShort}
                </StyledLoggedLabel>
                <StyledLoggedValue>{loggedSet!.weight}</StyledLoggedValue>
              </div>
            )}
            {loggedSet!.repsCompleted !== undefined && (
              <div>
                <StyledLoggedLabel>{strings.workout.repsShort}</StyledLoggedLabel>
                <StyledLoggedValue>{loggedSet!.repsCompleted}</StyledLoggedValue>
              </div>
            )}
            {loggedSet!.durationSec !== undefined && (
              <div>
                <StyledLoggedLabel>Tempo (s)</StyledLoggedLabel>
                <StyledLoggedValue>{loggedSet!.durationSec}</StyledLoggedValue>
              </div>
            )}
            {loggedSet!.distanceM !== undefined && (
              <div>
                <StyledLoggedLabel>Distância (m)</StyledLoggedLabel>
                <StyledLoggedValue>{loggedSet!.distanceM}</StyledLoggedValue>
              </div>
            )}
            <div>
              <StyledLoggedLabel>{strings.workout.restShort}</StyledLoggedLabel>
              <StyledLoggedValue>{loggedSet!.restTime}</StyledLoggedValue>
            </div>
          </StyledLoggedSummary>
        )}

        {!inputsOnly && (
          <StyledActionRow>
            {!isReadOnly && (
              <StyledCheckBtn
                $logged={!!loggedSet && !isEditing}
                onClick={() => {
                  void handleCheck();
                }}
                disabled={isBusy}
              >
                {isBusy ? (
                  <span style={{ fontSize: 11 }}>...</span>
                ) : (
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                  >
                    <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z" />
                  </svg>
                )}
              </StyledCheckBtn>
            )}

            {!isReadOnly && loggedSet && !isEditing && (
              <StyledEditPencilBtn
                type="button"
                onClick={handleEditClick}
                aria-label={strings.common.ariaEditSet}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zm17.71-10.21c.39-.39.39-1.02 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" />
                </svg>
              </StyledEditPencilBtn>
            )}
          </StyledActionRow>
        )}

        {!inputsOnly && (
          <StyledSeriesDots>
            {Array.from({ length: exercise.series.length }).map((_, index) => (
              <StyledSeriesDot key={index} $active={index === seriesIndex} />
            ))}
          </StyledSeriesDots>
        )}

        {numpadTarget && (
          <NumPad
            value={numpadTarget === "weight" ? weight : numpadTarget === "amount" ? amount : rest}
            label={
              numpadTarget === "weight"
                ? strings.workout.weightShort
                : numpadTarget === "amount"
                  ? amountLabel
                  : strings.workout.restShort
            }
            allowDecimal={numpadTarget === "weight" || (numpadTarget === "amount" && measure === "distance")}
            onConfirm={(val) => {
              if (numpadTarget === "weight") setWeight(val);
              else if (numpadTarget === "amount") setAmount(val);
              else setRest(val);
            }}
            onClose={() => setNumpadTarget(null)}
          />
        )}
      </StyledSeriesRow>
    );
  },
);

export default SeriesInputRow;
