import styled from "styled-components";

/* Card do dia da ficha (fase R): sólido, hoje com borda Faísca, descanso
   tracejado e apagado. */

export const StyledDayCard = styled.div<{
  $isToday: boolean;
  $isRest: boolean;
  $isDragging?: boolean;
}>`
  background: var(--lu-surface);
  border-radius: var(--lu-radius-lg);
  padding: 14px;
  border: ${({ $isToday, $isDragging, $isRest }) =>
    $isDragging || $isToday
      ? "1.5px solid var(--lu-brand)"
      : `1px ${$isRest ? "dashed" : "solid"} var(--lu-line)`};
  opacity: ${({ $isRest, $isDragging }) => ($isDragging ? 0.85 : $isRest ? 0.7 : 1)};
  transform: ${({ $isDragging }) => ($isDragging ? "scale(1.02)" : "scale(1)")};
  transition:
    transform var(--lu-dur-tap) var(--lu-ease),
    opacity var(--lu-dur-tap) var(--lu-ease);

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

export const StyledCardRow = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

export const StyledAbbrCol = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
`;

export const StyledArrowCol = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex-shrink: 0;
`;

export const StyledArrowBtn = styled.button`
  width: 44px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--lu-radius-sm);
  background: var(--lu-surface-2);
  border: 1px solid var(--lu-line);
  color: var(--lu-text);
  cursor: pointer;

  &:disabled {
    opacity: 0.3;
    cursor: not-allowed;
  }
  &:not(:disabled):active {
    background: var(--lu-line);
  }
  &:focus-visible {
    outline: 2px solid var(--lu-brand);
  }
`;

export const StyledAbbrPill = styled.div<{ $isToday: boolean }>`
  width: 44px;
  height: 44px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--lu-font-display);
  font-size: 18px;
  font-weight: 800;
  font-style: italic;
  text-transform: uppercase;
  background: ${({ $isToday }) => ($isToday ? "var(--lu-brand)" : "var(--lu-surface-2)")};
  color: ${({ $isToday }) => ($isToday ? "var(--lu-on-brand)" : "var(--lu-text)")};
  border: 1px solid ${({ $isToday }) => ($isToday ? "var(--lu-brand)" : "var(--lu-line)")};
`;

export const StyledTodayLabel = styled.span`
  font-family: var(--lu-font-mono);
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--lu-brand-text);
`;

export const StyledContent = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1;
  min-width: 0;
`;

export const StyledNameRow = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
`;

export const StyledDayName = styled.span`
  white-space: nowrap;
  font-family: var(--lu-font-display);
  font-size: 22px;
  font-weight: 800;
  font-style: italic;
  line-height: 1;
  text-transform: uppercase;
  color: var(--lu-text);
`;

export const StyledTodayBadge = styled.span`
  font-family: var(--lu-font-mono);
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--lu-brand-text);
`;

export const StyledChipsRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
`;

export const StyledMeta = styled.span`
  font-family: var(--lu-font-mono);
  font-size: 12px;
  color: var(--lu-text-2);
`;

export const StyledControls = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
`;

export const StyledTypeBadge = styled.span<{ $training: boolean }>`
  font-family: var(--lu-font-mono);
  font-size: 11px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  padding: 6px 10px;
  border-radius: var(--lu-radius-pill);
  border: 1px solid ${({ $training }) => ($training ? "var(--lu-brand)" : "var(--lu-line)")};
  color: ${({ $training }) => ($training ? "var(--lu-brand-text)" : "var(--lu-text-2)")};
  white-space: nowrap;
`;

export const StyledToggle = styled.button<{ disabled?: boolean }>`
  position: relative;
  width: 52px;
  height: 32px;
  border-radius: var(--lu-radius-pill);
  background: ${({ "aria-checked": c }) => (c === true ? "var(--lu-brand)" : "var(--lu-line-strong)")};
  border: none;
  cursor: ${({ disabled }) => (disabled ? "not-allowed" : "pointer")};
  padding: 4px;
  display: flex;
  align-items: center;
  transition: background var(--lu-dur-tap) var(--lu-ease);
  flex-shrink: 0;
  opacity: ${({ disabled }) => (disabled ? 0.6 : 1)};

  /* Alvo de 44 px. */
  &::before {
    content: "";
    position: absolute;
    inset: -6px;
  }
  &:focus-visible {
    outline: 2px solid var(--lu-brand);
    outline-offset: 3px;
  }
`;

export const StyledToggleThumb = styled.div<{ $on: boolean }>`
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: ${({ $on }) => ($on ? "var(--lu-on-brand)" : "var(--lu-text)")};
  transform: translateX(${({ $on }) => ($on ? "20px" : "0")});
  transition: transform var(--lu-dur-tap) var(--lu-ease);

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

export const StyledChevronBtn = styled.button`
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 1px solid var(--lu-line);
  background: var(--lu-surface-2);
  color: var(--lu-text);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;

  &:focus-visible {
    outline: 2px solid var(--lu-brand);
    outline-offset: 2px;
  }
`;
