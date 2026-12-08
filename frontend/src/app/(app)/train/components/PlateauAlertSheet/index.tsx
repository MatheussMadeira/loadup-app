"use client";

import { useEffect, useState } from "react";
import styled from "styled-components";

import { Button, Eyebrow, GlassSheet, Stepper } from "@/components/ui";
import { useScrollLock } from "@/hooks/useScrollLock";
import { formatNumberBR, weightStepFor } from "@/lib/execution";
import { markPresented } from "@/services/plateauService";
import { PlateauAlert } from "@/types";

interface PlateauAlertSheetProps {
  alert: PlateauAlert;
  currentWeight: number;
  onConfirm: (newWeight: number) => void;
  onDismiss: () => void;
  /** Incremento do exercício no treino (fase 2e); vazio, o passo sai do nome. */
  increment?: number | null;
  measureType?: string;
}

/** Estagnação de carga: sugere a carga nova para o próximo treino. */
export default function PlateauAlertSheet({ alert, currentWeight, onConfirm, onDismiss, increment, measureType }: PlateauAlertSheetProps) {
  useScrollLock();
  const step = weightStepFor({ name: alert.exerciseName, increment, measureType });
  const [weight, setWeight] = useState(currentWeight + step);

  useEffect(() => {
    markPresented(alert._id).catch(() => {});
  }, [alert._id]);

  return (
    <GlassSheet open onClose={onDismiss} title="Carga estagnada">
      <StyledBody>
        <Eyebrow $tone="warn">{alert.exerciseName}</Eyebrow>
        <StyledMessage>
          {alert.suggestion ?? `${alert.exerciseName} está sem evolução de carga há ${alert.sessionCount} treinos.`}
        </StyledMessage>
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
          <Button onClick={() => onConfirm(weight)}>Salvar carga</Button>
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
