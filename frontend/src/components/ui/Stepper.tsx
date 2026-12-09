"use client";

import styled from "styled-components";

interface StepperProps {
  label: string;
  value: string;
  unit?: string;
  onDecrement: () => void;
  onIncrement: () => void;
  /** Ex.: "2 kg", "1 rep": vira o aria-label dos botões. */
  stepLabel: string;
  /** Toque no número abre o teclado numérico. */
  onValueClick?: () => void;
  disabled?: boolean;
  decrementDisabled?: boolean;
  /** Linha baixa (rótulo · número · − +), para valores secundários como o descanso. */
  compact?: boolean;
}

/** Card de ajuste (SPEC): rótulo mono, número display 48 px tabular, − e + de 44 px. */
export function Stepper({
  label,
  value,
  unit,
  onDecrement,
  onIncrement,
  stepLabel,
  onValueClick,
  disabled,
  decrementDisabled,
  compact = false,
}: StepperProps) {
  const number = (
    <>
      {value}
      {unit && <StyledUnit> {unit}</StyledUnit>}
    </>
  );
  return (
    <StyledCard $compact={compact}>
      <StyledLabel>{label}</StyledLabel>
      {onValueClick && !disabled ? (
        <StyledValueButton type="button" onClick={onValueClick} aria-label={`${label}: ${value}${unit ? ` ${unit}` : ""}. Toque para digitar`}>
          {number}
        </StyledValueButton>
      ) : (
        <StyledValue aria-live="polite">{number}</StyledValue>
      )}
      <StyledControls>
        <StyledMinus type="button" onClick={onDecrement} disabled={disabled || decrementDisabled} aria-label={`Diminuir ${stepLabel}`}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
            <path d="M5 12h14" />
          </svg>
        </StyledMinus>
        <StyledPlus type="button" onClick={onIncrement} disabled={disabled} aria-label={`Aumentar ${stepLabel}`}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
            <path d="M5 12h14M12 5v14" />
          </svg>
        </StyledPlus>
      </StyledControls>
    </StyledCard>
  );
}

const StyledCard = styled.div<{ $compact: boolean }>`
  background: var(--lu-surface-2);
  border-radius: var(--lu-radius-md);
  padding: 14px 10px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  min-width: 0;

  ${({ $compact }) =>
    $compact &&
    `
    flex-direction: row;
    justify-content: space-between;
    padding: 6px 8px 6px 14px;
    gap: 10px;
    & > button:first-of-type, & > div:nth-of-type(1) {
      font-size: 24px;
      min-height: 44px;
    }
  `}
`;

const StyledLabel = styled.span`
  font-family: var(--lu-font-mono);
  font-size: 12px;
  letter-spacing: 0.04em;
  color: var(--lu-text-2);
  text-transform: uppercase;
`;

const valueStyle = `
  font-family: var(--lu-font-display);
  font-weight: 700;
  font-size: 48px;
  line-height: 0.95;
  font-variant-numeric: tabular-nums;
  color: var(--lu-text);
  white-space: nowrap;
`;

const StyledValue = styled.div`
  ${valueStyle}
`;

const StyledValueButton = styled.button`
  ${valueStyle}
  background: none;
  border: 0;
  padding: 0 4px;
  min-height: 44px;
  cursor: text;
  border-bottom: 1px dashed transparent;
  &:focus-visible {
    outline: 2px solid var(--lu-brand-text);
    border-radius: 8px;
  }
`;

const StyledUnit = styled.span`
  font-size: 20px;
  color: var(--lu-text-2);
`;

const StyledControls = styled.div`
  display: flex;
  gap: 12px;
  margin-top: 2px;
`;

const baseBtn = `
  width: 52px;
  height: 44px;
  border-radius: 999px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: transform 160ms ease;
  &:active:not(:disabled) { transform: scale(0.94); }
  &:disabled { opacity: 0.35; cursor: not-allowed; }
`;

const StyledMinus = styled.button`
  ${baseBtn}
  border: 1px solid var(--lu-line-strong);
  background: transparent;
  color: var(--lu-text);
`;

const StyledPlus = styled.button`
  ${baseBtn}
  border: 0;
  background: var(--lu-text);
  color: var(--lu-bg);
`;
