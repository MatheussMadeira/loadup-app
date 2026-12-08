"use client";

import styled, { css } from "styled-components";

export interface CycleSegment {
  state: "done" | "current" | "future";
  deload?: boolean;
  label?: string;
}

/** Faixa do ciclo (SPEC): feitas brand-muted, atual brand, futuras line, deload listrado. */
export function CycleStrip({ segments, ariaLabel }: { segments: CycleSegment[]; ariaLabel: string }) {
  return (
    <StyledStrip role="img" aria-label={ariaLabel} style={{ gridTemplateColumns: `repeat(${segments.length}, minmax(0, 1fr))` }}>
      {segments.map((s, i) => (
        <StyledSegment key={i} $state={s.state} $deload={!!s.deload} />
      ))}
    </StyledStrip>
  );
}

const StyledStrip = styled.div`
  display: grid;
  gap: 4px;
`;

const StyledSegment = styled.span<{ $state: CycleSegment["state"]; $deload: boolean }>`
  height: 8px;
  border-radius: 4px;
  background: ${({ $state }) =>
    $state === "done" ? "var(--lu-brand-muted)" : $state === "current" ? "var(--lu-brand)" : "var(--lu-line)"};
  ${({ $deload, $state }) =>
    $deload &&
    $state !== "current" &&
    css`
      background: repeating-linear-gradient(
        -45deg,
        var(--lu-line) 0 4px,
        ${$state === "done" ? "var(--lu-brand-muted)" : "var(--lu-surface-2)"} 4px 8px
      );
    `}
`;
