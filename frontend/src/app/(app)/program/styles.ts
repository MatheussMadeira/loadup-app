import styled from "styled-components";

export const StyledPage = styled.div`
  display: flex;
  flex-direction: column;
  min-height: 100%;
  background-color: ${({ theme }) => theme.colors.background};
`;

export const StyledHeader = styled.header`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  padding: ${({ theme }) => theme.spacing.md};
  border-bottom: 1px solid ${({ theme }) => theme.colors.outlineVariant};
`;

export const StyledBackBtn = styled.button`
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border: none;
  border-radius: ${({ theme }) => theme.borderRadius.pill};
  background: transparent;
  color: ${({ theme }) => theme.colors.onSurface};
  cursor: pointer;
`;

export const StyledTitle = styled.h1`
  font-family: var(--font-barlow), sans-serif;
  font-size: ${({ theme }) => theme.typography.displayLarge.fontSize};
  font-weight: 900;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.onSurface};
`;

export const StyledBody = styled.main`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
  padding: ${({ theme }) => theme.spacing.md};
  padding-bottom: ${({ theme }) => theme.spacing.xxl};
`;

export const StyledCard = styled.section`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.sm};
  padding: ${({ theme }) => theme.spacing.lg};
  background: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.outlineVariant};
  border-radius: ${({ theme }) => theme.borderRadius.card};
`;

export const StyledRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.md};
`;

export const StyledLabel = styled.span`
  font-size: ${({ theme }) => theme.typography.titleMedium.fontSize};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.onSurface};
`;

export const StyledHint = styled.p`
  font-size: ${({ theme }) => theme.typography.bodyMedium.fontSize};
  color: ${({ theme }) => theme.colors.onSurfaceMuted};
  line-height: 1.4;
`;

export const StyledSectionTitle = styled.h2`
  font-family: var(--font-barlow), sans-serif;
  font-size: ${({ theme }) => theme.typography.labelLarge.fontSize};
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.onSurfaceMuted};
`;

export const StyledSwitch = styled.button<{ $on: boolean }>`
  position: relative;
  flex-shrink: 0;
  width: 48px;
  height: 28px;
  border: none;
  border-radius: ${({ theme }) => theme.borderRadius.pill};
  background: ${({ theme, $on }) => ($on ? theme.colors.primary : theme.colors.outlineVariant)};
  cursor: pointer;
  transition: background 0.15s;

  &::after {
    content: "";
    position: absolute;
    top: 3px;
    left: ${({ $on }) => ($on ? "23px" : "3px")};
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: #fff;
    transition: left 0.15s;
  }

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
`;

export const StyledDateInput = styled.input`
  padding: 10px 12px;
  border: 1px solid ${({ theme }) => theme.colors.outlineVariant};
  border-radius: ${({ theme }) => theme.borderRadius.inner};
  background: ${({ theme }) => theme.colors.surface};
  color: ${({ theme }) => theme.colors.onSurface};
  font: inherit;
`;

export const StyledQueue = styled.ol`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.xs};
  list-style: none;
`;

export const StyledQueueItem = styled.li`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  padding: 10px 12px;
  border: 1px solid ${({ theme }) => theme.colors.outlineVariant};
  border-radius: ${({ theme }) => theme.borderRadius.inner};
  background: ${({ theme }) => theme.colors.surface};
`;

export const StyledQueuePos = styled.span`
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: ${({ theme }) => theme.colors.primaryContainer};
  color: ${({ theme }) => theme.colors.primaryText};
  font-size: ${({ theme }) => theme.typography.labelLarge.fontSize};
  font-weight: 700;
`;

export const StyledQueueName = styled.span`
  flex: 1;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.onSurface};
`;

export const StyledIconBtn = styled.button`
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border: none;
  border-radius: ${({ theme }) => theme.borderRadius.pill};
  background: transparent;
  color: ${({ theme }) => theme.colors.onSurfaceMuted};
  cursor: pointer;

  &:disabled {
    opacity: 0.3;
    cursor: default;
  }
`;

export const StyledChips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.xs};
`;

export const StyledChip = styled.button<{ $selected?: boolean }>`
  padding: 8px 14px;
  border: 1px solid
    ${({ theme, $selected }) => ($selected ? theme.colors.primary : theme.colors.outlineVariant)};
  border-radius: ${({ theme }) => theme.borderRadius.chip};
  background: ${({ theme, $selected }) => ($selected ? theme.colors.primaryContainer : "transparent")};
  color: ${({ theme, $selected }) => ($selected ? theme.colors.primaryText : theme.colors.onSurface)};
  font: inherit;
  font-weight: 600;
  cursor: pointer;
`;

export const StyledPrimaryBtn = styled.button`
  padding: 14px;
  border: none;
  border-radius: ${({ theme }) => theme.borderRadius.pill};
  background: ${({ theme }) => theme.colors.primary};
  color: ${({ theme }) => theme.colors.onPrimary};
  font-family: var(--font-barlow), sans-serif;
  font-size: ${({ theme }) => theme.typography.titleMedium.fontSize};
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  cursor: pointer;

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
`;

export const StyledError = styled.p`
  font-size: ${({ theme }) => theme.typography.bodyMedium.fontSize};
  color: ${({ theme }) => theme.colors.error};
`;

/** Nome do treino na fila: toque abre o editor. */
export const StyledQueueNameBtn = styled.button`
  flex: 1;
  min-width: 0;
  padding: 0;
  border: none;
  background: none;
  text-align: left;
  font: inherit;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.onSurface};
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

export const StyledSmallInput = styled.input`
  width: 64px;
  padding: 8px;
  border: 1px solid ${({ theme }) => theme.colors.outlineVariant};
  border-radius: ${({ theme }) => theme.borderRadius.inner};
  background: ${({ theme }) => theme.colors.surface};
  color: ${({ theme }) => theme.colors.onSurface};
  font: inherit;
  text-align: center;
`;

export const StyledSelect = styled.select`
  flex: 1;
  min-width: 0;
  padding: 10px 8px;
  border: 1px solid ${({ theme }) => theme.colors.outlineVariant};
  border-radius: ${({ theme }) => theme.borderRadius.inner};
  background: ${({ theme }) => theme.colors.surface};
  color: ${({ theme }) => theme.colors.onSurface};
  font: inherit;
`;

export const StyledWrapRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
`;

export const StyledWeekRow = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  padding: 8px 0;
  border-top: 1px solid ${({ theme }) => theme.colors.outlineVariant};
`;

export const StyledWeekName = styled.span`
  width: 72px;
  flex-shrink: 0;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.onSurface};
`;

export const StyledMuted = styled.span`
  font-size: ${({ theme }) => theme.typography.bodyMedium.fontSize};
  color: ${({ theme }) => theme.colors.onSurfaceMuted};
`;

/** Barra de salvar que fica no rodapé enquanto há mudanças. */
export const StyledSaveBar = styled.div`
  position: sticky;
  bottom: calc(env(safe-area-inset-bottom) + 84px);
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.xs};
`;
