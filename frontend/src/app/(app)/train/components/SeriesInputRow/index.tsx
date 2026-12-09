"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import styled from "styled-components";
import { toast } from "sonner";

import { RirSelector, Stepper } from "@/components/ui";
import { useProgressionChart } from "@/hooks/useProgression";
import { newClientId, useAddRecord } from "@/hooks/useSession";
import { recordDroppedToastId } from "@/hooks/useOfflineSync";
import {
  formatNumberBR,
  initialWeightValue,
  loggedSummary,
  minWeightFor,
  weightReady,
  weightStepFor,
} from "@/lib/execution";
import { RecordQueuedError } from "@/lib/offlineQueue";
import { measureOf } from "@/lib/program";
import { resolveDisplayValue } from "@/lib/resolveDisplayValue";
import { trainingSheetService } from "@/services/trainingSheetService";
import { AddRecordResponse, DayOfWeek, Exercise, LoggedSet, Series } from "@/types";

import NumPad from "../NumPad";
import { formatMMSS } from "@/lib/formatMMSS";

export interface SeriesInputRowHandle {
  check: () => Promise<boolean>;
  getRestTime: () => number;
  getWeight: () => number;
  /**
   * Promise do registro de série que acabou de ser disparado por `check()`,
   * pra quem precisar saber o resultado da rede (ex.: se veio um alerta de
   * platô) sem reintroduzir a espera de round-trip que `check()` evita.
   * Só não-nula logo após `check()` registrar uma série nova.
   */
  getPendingRecordResult: () => Promise<AddRecordResponse | null> | null;
}

interface SeriesInputRowProps {
  exercise: Exercise;
  series: Series;
  seriesIndex: number;
  sessionId: string;
  loggedSet: LoggedSet | undefined;
  resolvedWeight?: number | null;
  previousWeight?: number | null;
  previousReps?: number | null;
  previousRestTime?: number | null;
  dayOfWeek?: DayOfWeek;
  /**
   * Avisa se a carga atual permite concluir a série (carga × reps sem carga
   * anterior começa vazia e precisa ser preenchida).
   */
  onReadyChange?: (ready: boolean) => void;
  /** RIR alvo da semana (programa), pré-selecionado no seletor. */
  weekRirTarget?: number | null;
}

/**
 * Entrada da série atual (Execução, fase R): steppers de carga e reps (ou
 * tempo/distância) e o seletor de RIR. Registrar grava primeiro no aparelho
 * (fila offline) e segue sem esperar a rede.
 */
const SeriesInputRow = forwardRef<SeriesInputRowHandle, SeriesInputRowProps>(function SeriesInputRow(
  {
    exercise,
    series,
    seriesIndex,
    sessionId,
    loggedSet,
    resolvedWeight,
    previousWeight,
    previousReps,
    previousRestTime,
    dayOfWeek,
    onReadyChange,
    weekRirTarget,
  },
  ref,
) {
  const measure = measureOf(series);
  const measureType = exercise.measureType;
  const minWeight = minWeightFor(measureType, measure);
  const weightStep = weightStepFor(exercise);
  const addRecord = useAddRecord(sessionId);
  const chart = useProgressionChart(exercise.name, series.type);
  const pendingRecordRef = useRef<Promise<AddRecordResponse | null> | null>(null);

  const weightInitialized = useRef(false);
  // Sem carga anterior nem sugestão: vazio em carga × reps (nada de 0,5 kg
  // inventado), 0 em peso do corpo / tempo / distância.
  const [weight, setWeight] = useState<string>(() => initialWeightValue(null, measureType, measure));
  useEffect(() => {
    if (weightInitialized.current) return;
    const chartLast = chart.data?.chartData[chart.data.chartData.length - 1]?.weight ?? null;
    const resolved = resolveDisplayValue({
      logged: resolvedWeight,
      suggested: series.suggestedWeight,
      chartLast,
      previousInSession: previousWeight,
    });
    if (resolved != null) {
      setWeight(initialWeightValue(resolved, measureType, measure));
      weightInitialized.current = true;
    }
  }, [chart.data, series.suggestedWeight, previousWeight, resolvedWeight, measureType, measure]);

  const ready = weightReady(weight, measureType, measure);
  useEffect(() => {
    onReadyChange?.(ready || !!loggedSet);
  }, [ready, loggedSet, onReadyChange]);

  const repsInitialized = useRef(false);
  const [reps, setReps] = useState<string>(String(series.repsMax ?? series.repsMin ?? 10));
  useEffect(() => {
    if (repsInitialized.current) return;
    const chartLast = chart.data?.chartData[chart.data.chartData.length - 1]?.reps ?? null;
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

  // Descanso: o do plano (ou o sugerido); o ajuste fino é no Timer (±15 s).
  const restInitialized = useRef(false);
  const [rest, setRest] = useState<string>(String(series.restTime ?? "0"));
  useEffect(() => {
    if (restInitialized.current) return;
    const resolved = resolveDisplayValue({
      suggested: series.suggestedRestTime,
      previousInSession: previousRestTime,
    });
    if (resolved != null) {
      setRest(String(resolved));
      restInitialized.current = true;
    }
  }, [series.suggestedRestTime, previousRestTime]);

  const [amount, setAmount] = useState<string>(
    String(measure === "time" ? (series.durationSec ?? 30) : (series.distanceM ?? 100)),
  );
  const amountStep = measure === "time" ? 5 : 5;
  const amountLabel = measure === "time" ? "Tempo" : "Distância";
  const amountUnit = measure === "time" ? "s" : "m";

  const showRir = series.type !== "warmup" && measure === "reps";
  const defaultRir = series.rirTarget ?? weekRirTarget ?? null;
  const [rir, setRir] = useState<number | null>(defaultRir);

  const [numpadTarget, setNumpadTarget] = useState<"weight" | "reps" | "amount" | "rest" | null>(null);

  const adjust = (value: string, delta: number, min = 0) =>
    String(Math.round(Math.max(min, (parseFloat(value) || 0) + delta) * 100) / 100);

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
    if (addRecord.isPending) return Promise.resolve(false);
    // Já registrada (voltou a ela): segue; correções pelo menu de edição.
    if (loggedSet) return Promise.resolve(true);
    // Carga obrigatória vazia ou inválida: não grava nada (o botão já fica desativado).
    if (!ready) return Promise.resolve(false);

    const parsedWeight = parseFloat(weight) || 0;
    const safeWeight = Math.min(500, Math.max(minWeight, parsedWeight));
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
    const payload =
      measure === "reps"
        ? {
            ...base,
            weight: safeWeight,
            repsCompleted: safeReps,
            ...(showRir && rir !== null && { rirActual: rir }),
          }
        : {
            ...base,
            // Tempo/distância: carga só se houver (ex.: farmer walk com halteres).
            ...(safeWeight > 0 && { weight: safeWeight }),
            ...(measure === "time" ? { durationSec: safeAmount } : { distanceM: safeAmount }),
          };

    // A série vai para a fila offline (IndexedDB) com um clientId e aparece
    // no cache na hora; o envio termina em background e o backend descarta
    // repetidos pelo clientId.
    const clientId = newClientId();
    const pending = new Promise<AddRecordResponse | null>((resolveRecord) => {
      addRecord.mutate(
        { ...payload, clientId },
        {
          onSuccess: (data) => {
            persistSeriesSuggestions({ weight: safeWeight, reps: safeReps, restTime: safeRest });
            resolveRecord(data);
          },
          onError: (error) => {
            if (error instanceof RecordQueuedError) {
              // A pílula de sincronização já mostra "Sem internet · N séries na fila".
              resolveRecord(null);
              return;
            }
            toast.error(
              `Série ${seriesIndex + 1} de ${exercise.name} não foi salva` +
                `${error.message ? ` (${error.message})` : ""}. ` +
                `Refaça o registro pelo menu de edição do treino.`,
              { id: recordDroppedToastId(clientId), duration: 8000 },
            );
            resolveRecord(null);
          },
        },
      );
    });
    pendingRecordRef.current = pending;
    return Promise.resolve(true);
  }, [
    addRecord,
    loggedSet,
    ready,
    weight,
    reps,
    rest,
    amount,
    measure,
    minWeight,
    exercise.name,
    series.type,
    seriesIndex,
    showRir,
    rir,
    persistSeriesSuggestions,
  ]);

  useImperativeHandle(
    ref,
    () => ({
      check: handleCheck,
      getRestTime: () => Math.max(0, parseInt(rest, 10) || series.restTime || 0),
      getWeight: () => parseFloat(weight) || 0,
      getPendingRecordResult: () => pendingRecordRef.current,
    }),
    [handleCheck, rest, series.restTime, weight],
  );

  if (loggedSet) {
    return (
      <StyledLogged>
        Série já registrada: <strong>{loggedSummary(loggedSet)}</strong>. Para corrigir, use o lápis no topo (editar séries).
      </StyledLogged>
    );
  }

  const weightEmpty = weight.trim() === "";
  const weightValue = parseFloat(weight) || 0;
  const weightLabel = measure === "reps" ? "Peso" : "Carga";

  return (
    <StyledInputs>
      <StyledGrid>
        <Stepper
          label={weightLabel}
          value={weightEmpty ? "—" : formatNumberBR(weightValue)}
          unit="kg"
          stepLabel={`${formatNumberBR(weightStep)} kg`}
          onDecrement={() => setWeight(adjust(weight, -weightStep, minWeight))}
          onIncrement={() => setWeight(adjust(weight, weightStep, minWeight))}
          decrementDisabled={weightEmpty || weightValue <= minWeight}
          onValueClick={() => setNumpadTarget("weight")}
        />
        {measure === "reps" ? (
          <Stepper
            label={series.perSide ? "Reps / lado" : "Reps"}
            value={String(parseInt(reps, 10) || 0)}
            stepLabel="uma rep"
            onDecrement={() => setReps(adjust(reps, -1, 0))}
            onIncrement={() => setReps(adjust(reps, 1, 0))}
            decrementDisabled={(parseInt(reps, 10) || 0) <= 0}
            onValueClick={() => setNumpadTarget("reps")}
          />
        ) : (
          <Stepper
            label={amountLabel}
            value={formatNumberBR(parseFloat(amount) || 0)}
            unit={amountUnit}
            stepLabel={`${amountStep} ${amountUnit}`}
            onDecrement={() => setAmount(adjust(amount, -amountStep, 1))}
            onIncrement={() => setAmount(adjust(amount, amountStep, 1))}
            onValueClick={() => setNumpadTarget("amount")}
          />
        )}
      </StyledGrid>
      {!ready && (
        <StyledHint role="status">
          {weightEmpty ? "Informe a carga para concluir a série." : `Carga mínima: ${formatNumberBR(minWeight)} kg.`}
        </StyledHint>
      )}

      {/* Descanso desta série, ajustável antes de concluir (restaurado do app anterior). */}
      <Stepper
        label="Descanso"
        value={formatMMSS(Math.max(0, parseInt(rest, 10) || 0))}
        stepLabel="15 segundos"
        onDecrement={() => setRest(adjust(rest, -REST_STEP_SEC, 0))}
        onIncrement={() => setRest(adjust(rest, REST_STEP_SEC, 0))}
        decrementDisabled={(parseInt(rest, 10) || 0) <= 0}
        onValueClick={() => setNumpadTarget("rest")}
        compact
      />

      {showRir && <RirSelector value={rir} onChange={setRir} />}

      {numpadTarget && (
        <NumPad
          value={numpadTarget === "weight" ? weight : numpadTarget === "reps" ? reps : numpadTarget === "rest" ? rest : amount}
          label={
            numpadTarget === "weight" ? weightLabel : numpadTarget === "reps" ? "Reps" : numpadTarget === "rest" ? "Descanso (segundos)" : amountLabel
          }
          allowDecimal={numpadTarget === "weight" || (numpadTarget === "amount" && measure === "distance")}
          onConfirm={(val) => {
            if (numpadTarget === "weight") setWeight(val);
            else if (numpadTarget === "reps") setReps(val);
            else if (numpadTarget === "rest") setRest(String(Math.min(3600, parseInt(val, 10) || 0)));
            else setAmount(val);
          }}
          onClose={() => setNumpadTarget(null)}
        />
      )}
    </StyledInputs>
  );
});

export default SeriesInputRow;

const REST_STEP_SEC = 15;

const StyledInputs = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const StyledGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
`;

const StyledHint = styled.p`
  margin: 0;
  color: var(--lu-text-2);
  font-size: 13px;
`;

const StyledLogged = styled.p`
  margin: 0;
  padding: 14px;
  border-radius: var(--lu-radius-md);
  background: var(--lu-surface-2);
  color: var(--lu-text-2);
  font-size: 14px;
  strong {
    color: var(--lu-text);
  }
`;
