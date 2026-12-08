"use client";

import { useEffect, useRef } from "react";
import styled from "styled-components";

import { Button, Eyebrow, GlassSheet, IconButton, Skeleton } from "@/components/ui";
import { NextExercisePreview, useRestTimer } from "@/context/RestTimerContext";
import { formatNumberBR } from "@/lib/execution";
import { endsAtLabel, formatClock, restAriaLabel } from "@/lib/restClock";

import { useRestAlerts } from "../../context/RestAlertsContext";

interface RestTimerOverlayProps {
  visible: boolean;
  restDuration: number;
  onDismiss: () => void;
  /** Arrastar para baixo / minimizar: o descanso segue no widget. */
  onMinimize?: () => void;
  nextExercise?: NextExercisePreview | null;
  /** Preview da próxima série ainda sendo resolvido (peso vem da rede). */
  isNextLoading?: boolean;
}

const RADIUS = 104;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * Timer de descanso (fase R, Timer.dc.html): sheet de vidro sobre a
 * Execução. O tempo vem sempre do timestamp de fim (contexto), nunca de
 * contagem; −15 s / +15 s mudam o fim e o push agendado.
 */
export default function RestTimerOverlay({
  visible,
  restDuration,
  onDismiss,
  onMinimize,
  nextExercise,
  isNextLoading = false,
}: RestTimerOverlayProps) {
  const { playRestEndAlert } = useRestAlerts();
  const { isActive, timeLeft, restDuration: ctxDuration, targetTime, startRestTimer, adjustRestTimer } = useRestTimer();
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    if (!visible) return;
    const acquire = async () => {
      if ("wakeLock" in navigator) {
        try {
          wakeLockRef.current = await navigator.wakeLock.request("screen");
        } catch {}
      }
    };
    void acquire();
    return () => {
      wakeLockRef.current?.release().then(() => {
        wakeLockRef.current = null;
      });
    };
  }, [visible]);

  // Inicia no contexto só se ainda não estiver ativo (restauração: o
  // usuário voltou para /train com o descanso em andamento).
  useEffect(() => {
    if (!visible || restDuration <= 0) return;
    if (isActive) return;
    startRestTimer(restDuration, nextExercise ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, restDuration]);

  useEffect(() => {
    const handleEnd = () => {
      if (!visible) return; // o widget cuida quando o overlay não está aberto
      playRestEndAlert();
      onDismiss();
    };
    window.addEventListener("rest-timer-end", handleEnd);
    return () => window.removeEventListener("rest-timer-end", handleEnd);
  }, [visible, playRestEndAlert, onDismiss]);

  if (!visible) return null;

  const total = Math.max(1, ctxDuration || restDuration);
  const left = Math.max(0, timeLeft);
  const progress = Math.min(1, left / total);
  const notifyOn = typeof Notification !== "undefined" && Notification.permission === "granted";

  return (
    <GlassSheet
      open
      onClose={onMinimize ?? onDismiss}
      title="Descanso"
      dimmed={false}
      dismissible={false}
      maxHeight="calc(100dvh - 96px)"
      header={
        <StyledHeader>
          <Eyebrow style={{ color: "var(--lu-text)" }}>DESCANSO · {formatClock(total)}</Eyebrow>
          {onMinimize && (
            <IconButton aria-label="Minimizar descanso" onClick={onMinimize}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <path d="M6 9l6 6 6-6" />
              </svg>
            </IconButton>
          )}
        </StyledHeader>
      }
    >
      <StyledBody>
        <StyledRing>
          <svg width="232" height="232" viewBox="0 0 232 232" role="img" aria-label={restAriaLabel(left, total)}>
            <circle cx="116" cy="116" r={RADIUS} fill="none" stroke="var(--lu-line)" strokeWidth="12" />
            <circle
              cx="116"
              cy="116"
              r={RADIUS}
              fill="none"
              stroke="var(--lu-brand)"
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
              transform="rotate(-90 116 116)"
              style={{ transition: "stroke-dashoffset 0.5s linear" }}
            />
          </svg>
          <StyledRingText>
            <StyledClock>{formatClock(left)}</StyledClock>
            {targetTime && <StyledEnds>{endsAtLabel(targetTime)}</StyledEnds>}
          </StyledRingText>
        </StyledRing>

        <StyledAdjust>
          <StyledPillBtn type="button" onClick={() => adjustRestTimer(-15)} disabled={left <= 1}>
            −15 s
          </StyledPillBtn>
          <StyledPillBtn type="button" onClick={() => adjustRestTimer(15)}>
            +15 s
          </StyledPillBtn>
        </StyledAdjust>

        {nextExercise ? (
          <StyledNext>
            <Eyebrow $tone="brand">
              {nextExercise.isNewExercise ? "PRÓXIMO EXERCÍCIO" : "PRÓXIMA"}
              {nextExercise.positionLabel ? ` · ${nextExercise.positionLabel}` : ` · ${nextExercise.seriesTypeLabel}`}
            </Eyebrow>
            <StyledNextName>{nextExercise.name}</StyledNextName>
            <StyledNextLoad>
              {nextExercise.lastWeight != null && `${formatNumberBR(nextExercise.lastWeight)} kg`}
              {nextExercise.lastWeight != null && nextExercise.repsMin != null && " × "}
              {nextExercise.repsMin != null &&
                (nextExercise.repsMin === nextExercise.repsMax
                  ? nextExercise.repsMin
                  : `${nextExercise.repsMin}–${nextExercise.repsMax}`)}
              {nextExercise.rirTarget != null && <StyledNextRir> RIR {nextExercise.rirTarget}</StyledNextRir>}
            </StyledNextLoad>
          </StyledNext>
        ) : isNextLoading ? (
          <Skeleton $h={96} aria-busy="true" aria-label="Carregando a próxima série" />
        ) : null}

        {/* Disponível mesmo com o card carregando: rede travada não prende ninguém. */}
        <Button onClick={onDismiss}>Começar agora</Button>

        <StyledHint>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0" />
          </svg>
          {notifyOn ? "Aviso no fim, mesmo com a tela bloqueada" : "Aviso sonoro no fim. Ative as notificações para avisar com a tela bloqueada"}
        </StyledHint>
      </StyledBody>
    </GlassSheet>
  );
}

const StyledHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 44px;
`;

const StyledBody = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding-bottom: 8px;
  > button,
  > div:not(:first-child) {
    align-self: stretch;
  }
`;

const StyledRing = styled.div`
  position: relative;
  width: 232px;
  height: 232px;
  align-self: center !important;
  svg {
    position: absolute;
    inset: 0;
  }
`;

const StyledRingText = styled.div`
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
`;

const StyledClock = styled.div`
  font-family: var(--lu-font-display);
  font-weight: 700;
  font-size: 80px;
  line-height: 0.9;
  font-variant-numeric: tabular-nums;
`;

const StyledEnds = styled.div`
  font-family: var(--lu-font-mono);
  font-size: 12px;
  color: var(--lu-text-2);
`;

const StyledAdjust = styled.div`
  display: flex !important;
  justify-content: center;
  gap: 12px;
`;

const StyledPillBtn = styled.button`
  width: 96px;
  height: 48px;
  border-radius: 999px;
  border: 1px solid var(--lu-line-strong);
  background: var(--lu-surface);
  color: var(--lu-text);
  font-weight: 600;
  font-size: 16px;
  cursor: pointer;
  &:disabled {
    opacity: 0.4;
  }
`;

const StyledNext = styled.div`
  background: var(--lu-surface);
  border: 1px solid var(--lu-line);
  border-radius: var(--lu-radius-lg);
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const StyledNextName = styled.div`
  font-size: 16px;
  font-weight: 600;
`;

const StyledNextLoad = styled.div`
  font-family: var(--lu-font-display);
  font-weight: 700;
  font-size: 28px;
  line-height: 1;
`;

const StyledNextRir = styled.span`
  font-family: var(--lu-font-mono);
  font-weight: 500;
  font-size: 13px;
  color: var(--lu-text-2);
`;

const StyledHint = styled.div`
  display: flex !important;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-size: 13px;
  color: var(--lu-text-2);
  text-align: center;
`;
