"use client";

import { useState } from "react";
import styled from "styled-components";

import { Button, Eyebrow, GlassSheet, Stepper } from "@/components/ui";
import { useScrollLock } from "@/hooks/useScrollLock";
import { formatNumberBR, weightStepFor } from "@/lib/execution";
import { RepRangeAlert } from "@/types";

interface RepRangeAlertSheetProps {
  alert: RepRangeAlert;
  currentWeight: number;
  onConfirm: (newWeight: number) => void;
  onDismiss: () => void;
  /** Incremento do exercício no treino (fase 2e); vazio, o passo sai do nome. */
  increment?: number | null;
  measureType?: string;
  /** Ex.: "2 de 3" — quando há mais de um alerta na fila de fim de sessão. */
  queueLabel?: string;
}

/** Faixa de reps estourada (ou não alcançada) em todas as séries: sugere a carga nova. */
export default function RepRangeAlertSheet({ alert, currentWeight, onConfirm, onDismiss, increment, measureType, queueLabel }: RepRangeAlertSheetProps) {
  useScrollLock();
  const step = weightStepFor({ name: alert.exerciseName, increment, measureType });
  const isExceeded = alert.alertType === "exceeded";
  const [weight, setWeight] = useState(Math.max(step, currentWeight + (isExceeded ? step : -step)));

  const title = isExceeded ? "Aumente o peso" : "Revise o peso";
  const message = isExceeded
    ? `Você passou de ${alert.repsMax} reps em todas as séries de trabalho. Considere aumentar a carga.`
    : `Você ficou abaixo de ${alert.repsMin} reps em todas as séries de trabalho. Considere diminuir a carga.`;

  return (
    <GlassSheet open onClose={onDismiss} title={title}>
      <StyledBody>
        <Eyebrow $tone={isExceeded ? "brand" : "warn"}>
          {alert.exerciseName}
          {queueLabel ? ` · ${queueLabel}` : ""}
        </Eyebrow>
        <StyledMessage>{message}</StyledMessage>
        <Stepper
          label="Carga da próxima vez"
          value={formatNumberBR(weight)}
          unit="kg"
          stepLabel={`${formatNumberBR(step)} kg`}
          onDecrement={() => setWeight((w) => Math.max(step, Math.round((w - step) * 100) / 100))}
          onIncrement={() => setWeight((w) => Math.round((w + step) * 100) / 100)}
          decrementDisabled={weight <= step}
        />
        <StyledActions>
          <Button variant="secondary" onClick={onDismiss}>
            Agora não
          </Button>
          <Button onClick={() => onConfirm(weight)}>Salvar sugestão</Button>
        </StyledActions>
      </StyledBody>
    </GlassSheet>
  );
}

const StyledBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-bottom: 8px;
`;

const StyledMessage = styled.p`
  margin: 0;
  font-size: 15px;
  line-height: 1.45;
  color: var(--lu-text-2);
`;

const StyledActions = styled.div`
  display: grid;
  grid-template-columns: 1fr 1.4fr;
  gap: 10px;
`;
