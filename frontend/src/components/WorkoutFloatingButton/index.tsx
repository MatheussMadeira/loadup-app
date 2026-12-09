"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import styled from "styled-components";

import { useRestAlerts } from "@/app/(app)/train/context/RestAlertsContext";
import { useRestTimer } from "@/context/RestTimerContext";
import { useWorkoutInProgress } from "@/hooks/useWorkoutInProgress";
import { formatMMSS } from "@/lib/formatMMSS";
import { formatElapsed, hidesFloatingWorkout, workoutElapsedSeconds } from "@/lib/workoutInProgress";

/**
 * Botão flutuante de vidro, no canto inferior direito de toda tela fora do
 * treino: mostra o tempo de treino ou, no descanso, a contagem regressiva com
 * o anel. Toque volta ao treino. Restaurado do app anterior à fase R.
 */
export default function WorkoutFloatingButton() {
  const { session, inProgress } = useWorkoutInProgress();
  const { isActive: resting, timeLeft, restDuration } = useRestTimer();
  const { playRestEndAlert } = useRestAlerts();
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const hidden = hidesFloatingWorkout(pathname);
  const [now, setNow] = useState(() => Date.now());

  const ticking = inProgress && !hidden && !resting;
  useEffect(() => {
    if (!ticking) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [ticking]);

  // Fim do descanso fora da tela do treino: o overlay não está lá para tocar.
  useEffect(() => {
    const onEnd = () => {
      if (!hidesFloatingWorkout(window.location.pathname)) playRestEndAlert();
    };
    window.addEventListener("rest-timer-end", onEnd);
    return () => window.removeEventListener("rest-timer-end", onEnd);
  }, [playRestEndAlert]);

  if (hidden || (!inProgress && !resting)) return null;

  const progress = restDuration > 0 ? Math.max(0, Math.min(1, timeLeft / restDuration)) : 0;
  const circumference = 2 * Math.PI * 15;
  const label = resting ? "Descanso" : session?.status === "active" ? "Treino" : "Continuar";
  const time = resting ? formatMMSS(Math.max(0, timeLeft)) : formatElapsed(workoutElapsedSeconds(session, now));

  return (
    <StyledButton
      type="button"
      className="lu-glass"
      onClick={() => router.push("/train")}
      aria-label={resting ? `Descanso: ${time}. Voltar ao treino` : `Treino em andamento: ${time}. Voltar ao treino`}
    >
      <StyledIcon $resting={resting} aria-hidden="true">
        {resting ? (
          <svg width="36" height="36" viewBox="0 0 36 36">
            <circle cx="18" cy="18" r="15" fill="none" stroke="var(--lu-line)" strokeWidth="3" />
            <circle
              cx="18"
              cy="18"
              r="15"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - progress)}
              transform="rotate(-90 18 18)"
              style={{ transition: "stroke-dashoffset 0.5s linear" }}
            />
          </svg>
        ) : (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6.5 6.5v11M17.5 6.5v11M3 9.5v5M21 9.5v5M6.5 12h11" />
          </svg>
        )}
      </StyledIcon>
      <StyledText>
        <StyledTime>{time}</StyledTime>
        <StyledLabel>{label}</StyledLabel>
      </StyledText>
    </StyledButton>
  );
}

const StyledButton = styled.button`
  position: fixed;
  right: 16px;
  bottom: var(--fab-bottom);
  z-index: 90;
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 52px;
  padding: 8px 16px 8px 8px;
  border-radius: 999px;
  color: var(--lu-text);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: transform 0.15s ease;

  &:active {
    transform: scale(0.96);
  }

  &:focus-visible {
    outline: 2px solid var(--lu-brand);
    outline-offset: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
    &:active {
      transform: none;
    }
  }
`;

const StyledIcon = styled.span<{ $resting: boolean }>`
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  color: var(--lu-brand-text);
  background: ${({ $resting }) => ($resting ? "transparent" : "color-mix(in srgb, var(--lu-brand) 16%, transparent)")};
`;

const StyledText = styled.span`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  line-height: 1.1;
`;

const StyledTime = styled.span`
  font-family: var(--lu-font-mono);
  font-size: 1rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
`;

const StyledLabel = styled.span`
  font-size: 0.625rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--lu-text-2);
`;
