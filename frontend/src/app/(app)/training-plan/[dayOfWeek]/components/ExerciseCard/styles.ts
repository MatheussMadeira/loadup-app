import styled from "styled-components";

/* Exercício do dia da ficha (fase R): card sólido, número display,
   séries em linhas com o número mono. */

export const StyledExCard = styled.div`
  background: var(--lu-surface);
  border: 1px solid var(--lu-line);
  border-radius: var(--lu-radius-lg);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

export const StyledExHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
`;

export const StyledExNumCircle = styled.div`
  width: 36px;
  height: 36px;
  border-radius: 10px;
  border: 1.5px solid var(--lu-brand);
  color: var(--lu-brand-text);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--lu-font-display);
  font-size: 18px;
  font-weight: 800;
  font-style: italic;
  flex-shrink: 0;
`;

export const StyledExName = styled.h3`
  margin: 0;
  font-family: var(--lu-font-display);
  font-size: 22px;
  font-weight: 800;
  font-style: italic;
  line-height: 1;
  text-transform: uppercase;
  color: var(--lu-text);
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
`;

export const StyledExMuscle = styled.div`
  font-family: var(--lu-font-mono);
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--lu-text-2);
`;

const iconBtn = `
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 1px solid var(--lu-line);
  background: transparent;
  cursor: pointer;
  color: var(--lu-text-2);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  &:focus-visible {
    outline: 2px solid var(--lu-brand);
    outline-offset: 2px;
  }
`;

export const StyledEditBtn = styled.button`
  ${iconBtn}
`;

export const StyledTrashBtn = styled.button`
  ${iconBtn}
  &:active {
    color: var(--lu-danger);
    border-color: var(--lu-danger);
  }
`;

export const StyledSeriesRow = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  padding: 0 12px;
  border-radius: var(--lu-radius-sm);
  background: var(--lu-surface-2);
`;

export const StyledSeriesCircle = styled.div`
  width: 24px;
  flex-shrink: 0;
  font-family: var(--lu-font-mono);
  font-size: 13px;
  color: var(--lu-text-3);
  font-variant-numeric: tabular-nums;
`;

export const StyledSeriesReps = styled.span`
  font-family: var(--lu-font-mono);
  font-size: 14px;
  color: var(--lu-text);
  font-variant-numeric: tabular-nums;
`;

export const StyledExFooter = styled.div`
  padding-top: 8px;
  border-top: 1px solid var(--lu-line);
  font-family: var(--lu-font-mono);
  font-size: 12px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--lu-text-2);
`;

export const StyledSeriesList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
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
