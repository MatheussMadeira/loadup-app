"use client";

import styled, { css } from "styled-components";

import { SERIES_LABEL } from "@/lib/seriesTypes";
import type { SeriesType } from "@/types";

interface SeriesChipProps {
  type: SeriesType;
  /** Texto do chip; padrão: nome do tipo em caixa-alta. */
  children?: React.ReactNode;
  size?: "sm" | "md";
}

/**
 * Chip do tipo de série (SPEC): a forma diferencia, não só a cor.
 * Aquecimento contorno azul; adaptação fundo neutro; trabalho fundo limão;
 * drop set contorno limão com seta para baixo; até a falha tracejado.
 */
export function SeriesChip({ type, children, size = "md" }: SeriesChipProps) {
  return (
    <StyledChip $type={type} $size={size}>
      {type === "drop" && (
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 5v14M6 13l6 6 6-6" />
        </svg>
      )}
      {children ?? SERIES_LABEL[type].toUpperCase()}
    </StyledChip>
  );
}

const shapes: Record<SeriesType, ReturnType<typeof css>> = {
  warmup: css`
    border: 1.5px solid var(--lu-data);
    color: var(--lu-data);
    background: transparent;
  `,
  adaptation: css`
    border: 1.5px solid var(--lu-line);
    background: var(--lu-line);
    color: var(--lu-text);
  `,
  work: css`
    border: 1.5px solid var(--lu-brand);
    background: var(--lu-brand);
    color: var(--lu-on-brand);
  `,
  drop: css`
    border: 1.5px solid var(--lu-brand-text);
    background: transparent;
    color: var(--lu-brand-text);
  `,
  failure: css`
    border: 1.5px dashed var(--lu-text);
    background: transparent;
    color: var(--lu-text);
  `,
};

const StyledChip = styled.span<{ $type: SeriesType; $size: "sm" | "md" }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  align-self: flex-start;
  height: ${({ $size }) => ($size === "sm" ? "24px" : "28px")};
  padding: 0 ${({ $size }) => ($size === "sm" ? "8px" : "10px")};
  border-radius: 8px;
  font-family: var(--lu-font-mono);
  font-size: ${({ $size }) => ($size === "sm" ? "11px" : "12px")};
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  white-space: nowrap;
  ${({ $type }) => shapes[$type]}
`;
