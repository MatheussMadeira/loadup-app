"use client";

import styled, { css } from "styled-components";

export type SetRowStatus = "done" | "current" | "future" | "skipped";

interface SetRowProps {
  /** Número da série ou "A" (aquecimento). */
  marker: string;
  markerTone?: "default" | "data";
  main: React.ReactNode;
  meta?: React.ReactNode;
  status: SetRowStatus;
  onClick?: () => void;
  ariaLabel?: string;
}

/** Linha da lista de séries (SPEC): nº · carga×reps · RIR · status. */
export function SetRow({ marker, markerTone = "default", main, meta, status, onClick, ariaLabel }: SetRowProps) {
  const content = (
    <>
      <StyledMarker $tone={markerTone} $status={status}>
        {marker}
      </StyledMarker>
      <StyledMain $status={status}>{main}</StyledMain>
      <StyledMeta>{meta}</StyledMeta>
      <StyledStatus>
        {status === "done" && (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--lu-brand-text)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="Feita">
            <path d="M5 12l5 5 9-10" />
          </svg>
        )}
        {status === "current" && <StyledDot aria-hidden="true" />}
        {status === "skipped" && <StyledSkipped aria-label="Pulada">–</StyledSkipped>}
      </StyledStatus>
    </>
  );
  return (
    <StyledRow aria-current={status === "current" ? "step" : undefined} $status={status}>
      {onClick ? (
        <StyledRowButton type="button" onClick={onClick} aria-label={ariaLabel}>
          {content}
        </StyledRowButton>
      ) : (
        <StyledGrid>{content}</StyledGrid>
      )}
    </StyledRow>
  );
}

const grid = css`
  display: grid;
  grid-template-columns: 22px 1fr auto 24px;
  align-items: center;
  gap: 10px;
  min-height: 40px;
  padding: 0 10px;
  width: 100%;
`;

const StyledRow = styled.li<{ $status: SetRowStatus }>`
  list-style: none;
  border-radius: 10px;
  color: ${({ $status }) => ($status === "future" || $status === "skipped" ? "var(--lu-text-3)" : "var(--lu-text)")};
  ${({ $status }) =>
    $status === "current" &&
    css`
      background: var(--lu-surface);
      box-shadow: inset 0 0 0 1.5px var(--lu-brand);
    `}
`;

const StyledGrid = styled.div`
  ${grid}
`;

const StyledRowButton = styled.button`
  ${grid}
  background: none;
  border: 0;
  color: inherit;
  text-align: left;
  cursor: pointer;
  min-height: 44px;
  border-radius: 10px;
  &:focus-visible {
    outline: 2px solid var(--lu-brand-text);
  }
`;

const StyledMarker = styled.span<{ $tone: "default" | "data"; $status: SetRowStatus }>`
  font-family: var(--lu-font-mono);
  font-size: 12px;
  color: ${({ $tone, $status }) =>
    $tone === "data" ? "var(--lu-data)" : $status === "current" ? "var(--lu-brand-text)" : "var(--lu-text-3)"};
`;

const StyledMain = styled.span<{ $status: SetRowStatus }>`
  font-family: var(--lu-font-display);
  font-weight: 700;
  font-size: 20px;
  font-variant-numeric: tabular-nums;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const StyledMeta = styled.span`
  font-family: var(--lu-font-mono);
  font-size: 12px;
  color: var(--lu-text-2);
  white-space: nowrap;
`;

const StyledStatus = styled.span`
  display: flex;
  justify-content: center;
`;

const StyledDot = styled.span`
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: var(--lu-brand);
`;

const StyledSkipped = styled.span`
  font-family: var(--lu-font-mono);
  color: var(--lu-text-3);
`;
