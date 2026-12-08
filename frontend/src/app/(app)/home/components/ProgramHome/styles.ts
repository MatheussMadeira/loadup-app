import styled from "styled-components";

export const StyledLabelRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.sm};
`;

export const StyledCycleLabel = styled.span`
  font-size: ${({ theme }) => theme.typography.labelLarge.fontSize};
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.primaryText};
`;

export const StyledKicker = styled.span`
  font-size: ${({ theme }) => theme.typography.labelSmall.fontSize};
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.onSurfaceMuted};
`;

export const StyledWorkoutName = styled.h2`
  font-family: var(--font-barlow), sans-serif;
  font-size: 2.6rem;
  line-height: 0.95;
  font-weight: 800;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.onSurface};
`;

export const StyledChips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.xs};
`;

export const StyledChip = styled.button<{ $selected: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 44px;
  padding: 8px 12px;
  border: 1px solid
    ${({ theme, $selected }) => ($selected ? theme.colors.primary : theme.colors.outlineVariant)};
  border-radius: ${({ theme }) => theme.borderRadius.chip};
  background: ${({ theme, $selected }) => ($selected ? theme.colors.primaryContainer : "transparent")};
  color: ${({ theme, $selected }) => ($selected ? theme.colors.primaryText : theme.colors.onSurface)};
  font: inherit;
  font-weight: 700;
  cursor: pointer;
`;

export const StyledChipNote = styled.span`
  font-size: ${({ theme }) => theme.typography.labelSmall.fontSize};
  font-weight: 500;
  color: ${({ theme }) => theme.colors.onSurfaceMuted};
`;

export const StyledWarnings = styled.ul`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.xs};
  list-style: none;
`;

export const StyledWarning = styled.li<{ $strong?: boolean }>`
  padding: 10px 12px;
  border-left: 3px solid
    ${({ theme, $strong }) => ($strong ? theme.colors.error : theme.colors.warning)};
  border-radius: ${({ theme }) => theme.borderRadius.inner};
  background: ${({ theme }) => theme.colors.surface};
  font-size: ${({ theme }) => theme.typography.bodyMedium.fontSize};
  line-height: 1.4;
  color: ${({ theme }) => theme.colors.onSurface};
`;

export const StyledList = styled.ul`
  display: flex;
  flex-direction: column;
  gap: 6px;
  list-style: none;
`;

export const StyledItem = styled.li`
  display: flex;
  align-items: baseline;
  gap: ${({ theme }) => theme.spacing.sm};
  font-size: 14px;
  color: ${({ theme }) => theme.colors.onSurface};
`;

export const StyledItemSeries = styled.span`
  margin-left: auto;
  font-size: 13px;
  white-space: nowrap;
  color: ${({ theme }) => theme.colors.onSurfaceMuted};
`;

export const StyledActions = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing.sm};
`;

export const StyledStartBtn = styled.button`
  flex: 1;
  padding: 12px 18px;
  border: none;
  border-radius: ${({ theme }) => theme.borderRadius.pill};
  background: ${({ theme }) => theme.colors.primary};
  color: ${({ theme }) => theme.colors.onPrimary};
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  box-shadow: ${({ theme }) => theme.shadows.primary};
  cursor: pointer;

  &:disabled {
    opacity: 0.6;
    cursor: default;
  }
`;

export const StyledBoxingBtn = styled.button<{ $on: boolean }>`
  padding: 12px 14px;
  border: 1.5px solid
    ${({ theme, $on }) => ($on ? theme.colors.success : theme.colors.outlineVariant)};
  border-radius: ${({ theme }) => theme.borderRadius.pill};
  background: ${({ theme, $on }) => ($on ? theme.colors.successContainer : "transparent")};
  color: ${({ theme, $on }) => ($on ? theme.colors.success : theme.colors.onSurface)};
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;

  &:disabled {
    opacity: 0.6;
    cursor: default;
  }
`;

export const StyledMuted = styled.p`
  font-size: ${({ theme }) => theme.typography.bodyMedium.fontSize};
  color: ${({ theme }) => theme.colors.onSurfaceMuted};
`;
