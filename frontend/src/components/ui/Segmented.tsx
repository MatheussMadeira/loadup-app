"use client";

import { useRef } from "react";
import styled from "styled-components";

interface SegmentedProps<T extends string> {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  /** Seleção em limão (tema no Perfil). */
  tone?: "neutral" | "brand";
}

/** Controle segmentado (tema, Carga/e1RM). radiogroup com setas. */
export function Segmented<T extends string>({ options, value, onChange, ariaLabel, tone = "neutral" }: SegmentedProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (event: React.KeyboardEvent, index: number) => {
    const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const next = (index + delta + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };
  return (
    <StyledGroup role="radiogroup" aria-label={ariaLabel} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((option, index) => {
        const checked = option.value === value;
        return (
          <StyledOption
            key={option.value}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            $checked={checked}
            $brand={tone === "brand"}
            onClick={() => onChange(option.value)}
            onKeyDown={(e) => onKeyDown(e, index)}
          >
            {option.label}
          </StyledOption>
        );
      })}
    </StyledGroup>
  );
}

const StyledGroup = styled.div`
  display: grid;
  gap: 4px;
  padding: 4px;
  border-radius: var(--lu-radius-md);
  background: var(--lu-surface-2);
`;

const StyledOption = styled.button<{ $checked: boolean; $brand: boolean }>`
  height: 44px;
  min-height: 44px;
  border: 0;
  border-radius: 10px;
  background: ${({ $checked, $brand }) => ($checked ? ($brand ? "var(--lu-brand)" : "var(--lu-surface)") : "transparent")};
  box-shadow: ${({ $checked, $brand }) => ($checked && !$brand ? "inset 0 0 0 1px var(--lu-line-strong)" : "none")};
  color: ${({ $checked, $brand }) => ($checked ? ($brand ? "var(--lu-on-brand)" : "var(--lu-text)") : "var(--lu-text-2)")};
  font-family: var(--lu-font-body);
  font-weight: 600;
  font-size: 14px;
  cursor: pointer;
  &:focus-visible {
    outline: 2px solid var(--lu-brand-text);
    outline-offset: -2px;
  }
`;
