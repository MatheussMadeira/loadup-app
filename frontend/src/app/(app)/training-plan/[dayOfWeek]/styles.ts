import styled from "styled-components";

import { Skeleton } from "@/components/ui";

/* Dia da ficha semanal no sistema da fase R. */

export const StyledPage = styled.div`
  display: flex;
  flex-direction: column;
  min-height: 100%;
  max-width: 560px;
  width: 100%;
  margin: 0 auto;
  color: var(--lu-text);
  /* Espaço para a barra de edição / botão de começar, fixos nesta tela. */
  padding-bottom: 100px;
`;

export const StyledStatsRow = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  padding: 0 20px 12px;
`;

export const StyledSectionHeading = styled.h2`
  margin: 0;
  padding: 12px 20px 4px;
  font-family: var(--lu-font-mono);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--lu-text-3);
`;

export const StyledStatCard = styled.div`
  background: var(--lu-surface);
  border: 1px solid var(--lu-line);
  border-radius: var(--lu-radius-md);
  padding: 14px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
`;

/* O anel antigo some: o número grande já basta (SPEC: números display). */
export const StyledStatRing = styled.div`
  display: contents;
`;

export const StyledStatRingInner = styled.div`
  display: contents;
`;

export const StyledStatNum = styled.span`
  font-family: var(--lu-font-display);
  font-size: 34px;
  font-weight: 700;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  color: var(--lu-text);
`;

export const StyledStatTitle = styled.span`
  font-size: 12px;
  color: var(--lu-text-2);
`;

export const StyledBody = styled.main`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 8px 20px;
`;

export const StyledSkeletonCard = styled(Skeleton).attrs({ $h: 120 })``;

export const StyledFab = styled.button`
  position: fixed;
  bottom: var(--fab-bottom);
  right: 20px;
  width: 56px;
  height: 56px;
  border-radius: var(--lu-radius-pill);
  border: 1px solid var(--lu-glass-border, var(--lu-line));
  color: var(--lu-text);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10;

  &:focus-visible {
    outline: 2px solid var(--lu-brand);
    outline-offset: 2px;
  }
`;

export const StyledEditBar = styled.div<{ $visible: boolean }>`
  position: fixed;
  left: 12px;
  right: 12px;
  bottom: calc(var(--bottom-nav-height) + 8px);
  z-index: 90;
  max-width: 536px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 12px 12px 16px;
  border-radius: var(--lu-radius-lg);
  pointer-events: ${({ $visible }) => ($visible ? "auto" : "none")};
  opacity: ${({ $visible }) => ($visible ? 1 : 0)};
  transform: translateY(${({ $visible }) => ($visible ? "0" : "24px")});
  transition:
    opacity var(--lu-dur-sheet) var(--lu-ease),
    transform var(--lu-dur-sheet) var(--lu-ease);

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

export const StyledEditHint = styled.p`
  flex: 1;
  margin: 0;
  font-size: 13px;
  line-height: 1.45;
  color: var(--lu-text-2);
`;

export const StyledConcluirBtn = styled.button`
  height: 48px;
  padding: 0 20px;
  border: none;
  border-radius: var(--lu-radius-md);
  background: var(--lu-brand);
  color: var(--lu-on-brand);
  cursor: pointer;
  font-family: var(--lu-font-display);
  font-size: 18px;
  font-weight: 800;
  font-style: italic;
  text-transform: uppercase;
  display: flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  flex-shrink: 0;
`;

export const StyledStartBtn = styled.button`
  position: fixed;
  bottom: var(--fab-bottom);
  left: 20px;
  right: 88px;
  height: var(--lu-button-h, 56px);
  border-radius: var(--lu-radius-md);
  background: var(--lu-brand);
  color: var(--lu-on-brand);
  border: none;
  cursor: pointer;
  font-family: var(--lu-font-display);
  font-size: 22px;
  font-weight: 800;
  font-style: italic;
  text-transform: uppercase;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  z-index: 10;
  transition: transform var(--lu-dur-tap) var(--lu-ease);

  &:active {
    transform: scale(0.98);
  }
  &:focus-visible {
    outline: 2px solid var(--lu-text);
    outline-offset: 3px;
  }
`;
