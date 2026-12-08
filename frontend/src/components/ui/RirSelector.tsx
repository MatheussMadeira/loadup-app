"use client";

import { useRef } from "react";
import styled from "styled-components";

export const RIR_OPTIONS = [0, 1, 2, 3, 4] as const;

interface RirSelectorProps {
  value: number | null;
  onChange: (rir: number) => void;
  disabled?: boolean;
}

/**
 * Reps na reserva 0 · 1 · 2 · 3 · 4+ (SPEC). radiogroup com setas do
 * teclado; quem usa pré-seleciona o RIR alvo da semana.
 */
export function RirSelector({ value, onChange, disabled }: RirSelectorProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const selected = value === null ? -1 : Math.min(4, Math.max(0, value));

  const onKeyDown = (event: React.KeyboardEvent, index: number) => {
    const delta = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const next = (index + delta + RIR_OPTIONS.length) % RIR_OPTIONS.length;
    onChange(RIR_OPTIONS[next]);
    refs.current[next]?.focus();
  };

  return (
    <StyledGroup role="radiogroup" aria-label="Reps na reserva">
      <StyledLabel aria-hidden="true">RIR</StyledLabel>
      {RIR_OPTIONS.map((rir, index) => {
        const checked = selected === rir;
        return (
          <StyledOption
            key={rir}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={rir === 4 ? "4 ou mais" : String(rir)}
            tabIndex={checked || (selected === -1 && index === 0) ? 0 : -1}
            $checked={checked}
            disabled={disabled}
            onClick={() => onChange(rir)}
            onKeyDown={(e) => onKeyDown(e, index)}
          >
            {rir === 4 ? "4+" : rir}
          </StyledOption>
        );
      })}
    </StyledGroup>
  );
}

const StyledGroup = styled.div`
  display: grid;
  grid-template-columns: 48px repeat(5, minmax(0, 1fr));
  align-items: center;
  gap: 4px;
  padding: 4px;
  border-radius: var(--lu-radius-md);
  background: var(--lu-surface-2);
`;

const StyledLabel = styled.span`
  font-family: var(--lu-font-mono);
  font-size: 12px;
  color: var(--lu-text-2);
  text-align: center;
`;

const StyledOption = styled.button<{ $checked: boolean }>`
  height: 44px;
  border: 0;
  border-radius: 10px;
  background: ${({ $checked }) => ($checked ? "var(--lu-brand)" : "transparent")};
  color: ${({ $checked }) => ($checked ? "var(--lu-on-brand)" : "var(--lu-text-2)")};
  font-family: var(--lu-font-display);
  font-weight: 700;
  font-size: 22px;
  cursor: pointer;
  transition: background var(--lu-dur-tap) var(--lu-ease);
  -webkit-tap-highlight-color: transparent;
  &:focus-visible {
    outline: 2px solid var(--lu-brand-text);
    outline-offset: -2px;
  }
  &:disabled {
    opacity: 0.5;
  }
`;
