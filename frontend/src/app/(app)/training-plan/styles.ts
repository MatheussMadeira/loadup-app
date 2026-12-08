import styled from "styled-components";

import { Skeleton } from "@/components/ui";

/* Ficha semanal no sistema da fase R. */

export const StyledPage = styled.div`
  display: flex;
  flex-direction: column;
  min-height: 100%;
  max-width: 560px;
  width: 100%;
  margin: 0 auto;
  color: var(--lu-text);
`;

export const StyledBody = styled.main`
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 4px 20px 24px;
`;

export const StyledSection = styled.section`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

export const StyledSectionTitle = styled.h2`
  margin: 0;
  font-family: var(--lu-font-mono);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--lu-text-3);
`;

export const StyledMuscleRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

export const StyledSkeletonCard = styled(Skeleton).attrs({ $h: 84 })``;

export const StyledErrorText = styled.p`
  margin: 0;
  font-size: 14px;
  color: var(--lu-danger-text, var(--lu-danger));
  text-align: center;
`;

/** Barra de "Concluir" ao reordenar os dias: vidro, acima das abas. */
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

  &:focus-visible {
    outline: 2px solid var(--lu-text);
    outline-offset: 3px;
  }
`;
