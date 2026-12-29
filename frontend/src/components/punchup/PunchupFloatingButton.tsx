"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import styled from "styled-components";

import { isStaleRun, loadRun, PunchupRun, RUN_CHANGED_EVENT } from "@/lib/punchup/run";
import { isWorkoutMode } from "@/lib/navigation";
import { tokenStorage } from "@/lib/tokenStorage";

/** Treino do PunchUp que dá para retomar (o mesmo critério do "Antes do treino"). */
export function resumableRun(run: PunchupRun | null, now: number): PunchupRun | null {
  return run && run.stage !== "finish" && !isStaleRun(run, now) ? run : null;
}

/**
 * Botão flutuante do PunchUp, como o da musculação: com um treino de boxe em
 * andamento, aparece em toda tela fora do treino. Fica no canto esquerdo
 * para não cobrir o da musculação (direita). Toque volta ao treino.
 */
export default function PunchupFloatingButton() {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const [run, setRun] = useState<PunchupRun | null>(null);
  const hidden = isWorkoutMode(pathname);

  // Relê a cada troca de tela e quando o treino é salvo (a pausa ao sair vem logo depois).
  useEffect(() => {
    const read = () => setRun(resumableRun(loadRun(tokenStorage.getUserId()), Date.now()));
    read();
    window.addEventListener(RUN_CHANGED_EVENT, read);
    return () => window.removeEventListener(RUN_CHANGED_EVENT, read);
  }, [pathname]);

  if (hidden || !run) return null;

  const paused = !!run.clock && run.clock.pausedAt !== null;
  const status = paused ? "Pausado" : run.stage === "transition" ? "Troca de bloco" : "Em andamento";

  return (
    <StyledButton
      type="button"
      className="lu-glass"
      onClick={() => router.push("/punchup/treino")}
      aria-label={`Treino de boxe ${status.toLowerCase()}: ${run.title}. Voltar ao treino`}
    >
      <StyledIcon aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          {paused ? <path d="M7 5l12 7-12 7z" /> : <path d="M9 5v14M15 5v14" />}
        </svg>
      </StyledIcon>
      <StyledText>
        <StyledTitle>PunchUp</StyledTitle>
        <StyledLabel>{status}</StyledLabel>
      </StyledText>
    </StyledButton>
  );
}

const StyledButton = styled.button`
  position: fixed;
  left: 16px;
  bottom: var(--fab-bottom);
  z-index: 90;
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 52px;
  max-width: calc(50% - 24px);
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
    outline: 2px solid var(--lu-box);
    outline-offset: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
    &:active {
      transform: none;
    }
  }
`;

const StyledIcon = styled.span`
  flex: none;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  color: var(--lu-on-box);
  background: var(--lu-box);
`;

const StyledText = styled.span`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-width: 0;
  line-height: 1.1;
`;

const StyledTitle = styled.span`
  font-family: var(--lu-font-display);
  font-weight: 800;
  font-style: italic;
  font-size: 1rem;
  text-transform: uppercase;
`;

const StyledLabel = styled.span`
  font-size: 0.625rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--lu-text-2);
  white-space: nowrap;
`;
