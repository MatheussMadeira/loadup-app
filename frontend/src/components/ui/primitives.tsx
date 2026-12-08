"use client";

import styled from "styled-components";

/** Card sólido (SPEC: cards e inputs nunca são de vidro). */
export const Card = styled.section<{ $accent?: boolean; $dashed?: boolean }>`
  background: var(--lu-surface);
  border: ${({ $accent, $dashed }) =>
    $accent ? "1.5px solid var(--lu-brand)" : `1px ${$dashed ? "dashed" : "solid"} var(--lu-line)`};
  border-radius: var(--lu-radius-lg);
  padding: 18px;
`;

/** Rótulo mono pequeno em caixa-alta. */
export const Eyebrow = styled.div<{ $tone?: "muted" | "brand" | "warn" | "data" }>`
  font-family: var(--lu-font-mono);
  font-size: 12px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ $tone }) =>
    $tone === "brand"
      ? "var(--lu-brand-text)"
      : $tone === "warn"
        ? "var(--lu-warn)"
        : $tone === "data"
          ? "var(--lu-data)"
          : "var(--lu-text-3)"};
`;

/** Título display itálico caixa-alta. */
export const DisplayTitle = styled.h1<{ $size?: number }>`
  margin: 0;
  font-family: var(--lu-font-display);
  font-weight: 800;
  font-style: italic;
  font-size: ${({ $size }) => $size ?? 44}px;
  line-height: 0.92;
  text-transform: uppercase;
  color: var(--lu-text);
  overflow-wrap: anywhere;
`;

/** Número grande tabular. */
export const BigNumber = styled.span<{ $size?: number }>`
  font-family: var(--lu-font-display);
  font-weight: 700;
  font-size: ${({ $size }) => $size ?? 40}px;
  line-height: 0.95;
  font-variant-numeric: tabular-nums;
  color: var(--lu-text);
`;

/** Tela padrão: margens de 20 px e espaço para a barra flutuante. */
export const Screen = styled.main<{ $withNav?: boolean }>`
  padding: 12px 20px ${({ $withNav = true }) => ($withNav ? "120px" : "32px")};
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: var(--lu-text);
  max-width: 560px;
  margin: 0 auto;
  width: 100%;
`;

/** Esqueleto de carregamento. */
export const Skeleton = styled.div<{ $h?: number; $radius?: number }>`
  height: ${({ $h }) => $h ?? 80}px;
  border-radius: ${({ $radius }) => $radius ?? 22}px;
  background: linear-gradient(90deg, var(--lu-surface) 0%, var(--lu-surface-2) 50%, var(--lu-surface) 100%);
  background-size: 200% 100%;
  animation: lu-shimmer 1.4s ease-in-out infinite;
  @keyframes lu-shimmer {
    from {
      background-position: 200% 0;
    }
    to {
      background-position: -200% 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

export const SrOnly = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
`;
