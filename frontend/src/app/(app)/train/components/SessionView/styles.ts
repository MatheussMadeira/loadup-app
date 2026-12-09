import styled, { css } from "styled-components";

/** Execução (fase R, Execucao.dc.html). Modo treino: sem barra de navegação. */
export const StyledPage = styled.main`
  min-height: 100%;
  max-width: 560px;
  margin: 0 auto;
  padding: 4px 20px calc(var(--safe-bottom, 0px) + 120px);
  display: flex;
  flex-direction: column;
  gap: 10px;
  color: var(--lu-text);
`;

export const StyledHeaderRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 44px;
`;

export const StyledHeaderTitle = styled.div`
  font-family: var(--lu-font-mono);
  font-size: 13px;
  letter-spacing: 0.06em;
  color: var(--lu-text-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
`;

export const StyledProgressBar = styled.div`
  display: grid;
  gap: 4px;
  margin-bottom: 8px;
`;

export const StyledProgressSegment = styled.span<{ $state: "done" | "current" | "future" }>`
  height: 4px;
  border-radius: 2px;
  background: ${({ $state }) =>
    $state === "done" ? "var(--lu-brand)" : $state === "current" ? "var(--lu-text)" : "var(--lu-line)"};
`;

export const StyledExerciseTitleRow = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  h1 {
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
`;

export const StyledNewWeight = styled.span`
  flex-shrink: 0;
  margin-top: 6px;
  padding: 4px 8px;
  border-radius: 8px;
  background: var(--lu-data-bg);
  color: var(--lu-data);
  font-family: var(--lu-font-mono);
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
`;

export const StyledStagnant = styled.span`
  flex-shrink: 0;
  margin-top: 12px;
  width: 10px;
  height: 10px;
  border-radius: 999px;
  background: var(--lu-warn);
`;

export const StyledTarget = styled.div`
  font-family: var(--lu-font-mono);
  font-size: 12px;
  letter-spacing: 0.04em;
  color: var(--lu-text-2);
`;

export const StyledLastTime = styled.div`
  font-size: 14px;
  color: var(--lu-text);
  strong {
    color: var(--lu-brand-text);
    font-weight: 600;
  }
`;

export const StyledSetList = styled.ol`
  list-style: none;
  margin: 6px 0;
  padding: 0;
  display: flex;
  flex-direction: column;
`;

export const StyledExerciseBlock = styled.section`
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px 0;
  border-bottom: 1px solid var(--lu-line);
`;

export const StyledBottomBar = styled.div`
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 40;
  padding: 12px 20px calc(var(--safe-bottom, 0px) + 20px);
  display: flex;
  gap: 12px;
  max-width: 560px;
  margin: 0 auto;
  background: linear-gradient(to top, var(--lu-bg) 55%, transparent);
`;

export const StyledDoneBanner = styled.div<{ $skipped: boolean }>`
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 14px 16px;
  border-radius: var(--lu-radius-lg);
  ${({ $skipped }) =>
    $skipped
      ? css`
          background: var(--lu-surface);
          border: 1px solid var(--lu-line);
          color: var(--lu-text-2);
        `
      : css`
          background: var(--lu-surface);
          border: 1.5px solid var(--lu-brand);
          color: var(--lu-brand-text);
        `}
  div {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  strong {
    color: var(--lu-text);
    font-size: 15px;
  }
  span {
    color: var(--lu-text-2);
    font-size: 13px;
  }
`;

/** Pular série / pular exercício: sempre à vista, abaixo das entradas. */
export const StyledSkipRow = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
`;

export const StyledSkipButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 44px;
  padding: 0 12px;
  border-radius: var(--lu-radius-md, 12px);
  border: 1px solid var(--lu-line);
  background: transparent;
  color: var(--lu-text-2);
  font-family: var(--lu-font-body);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;

  &:disabled {
    opacity: 0.4;
    cursor: default;
  }

  &:focus-visible {
    outline: 2px solid var(--lu-brand);
    outline-offset: 2px;
  }
`;
