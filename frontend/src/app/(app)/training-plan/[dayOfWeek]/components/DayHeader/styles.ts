import styled from "styled-components";

export const StyledHeader = styled.header`
  padding: calc(env(safe-area-inset-top, 0px) + 12px) 20px 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

export const StyledTopRow = styled.div`
  display: flex;
  justify-content: flex-start;
`;

export const StyledBreadcrumb = styled.button`
  width: 44px;
  height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--lu-radius-pill);
  border: 1px solid var(--lu-line);
  background: var(--lu-surface);
  color: var(--lu-text);
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid var(--lu-brand);
    outline-offset: 2px;
  }
`;

export const StyledTitle = styled.h1`
  margin: 0;
  font-family: var(--lu-font-display);
  font-size: 48px;
  font-weight: 800;
  font-style: italic;
  line-height: 0.9;
  text-transform: uppercase;
  color: var(--lu-text);
`;

export const StyledMuscleRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

export const StyledReorderBtn = styled.button<{ $active: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 48px;
  padding: 0 14px;
  border-radius: var(--lu-radius-md);
  border: 1px solid ${({ $active }) => ($active ? "var(--lu-brand)" : "var(--lu-line-strong)")};
  background: ${({ $active }) => ($active ? "var(--lu-brand)" : "transparent")};
  color: ${({ $active }) => ($active ? "var(--lu-on-brand)" : "var(--lu-text)")};
  cursor: pointer;
  font: inherit;

  &:focus-visible {
    outline: 2px solid var(--lu-brand);
    outline-offset: 2px;
  }
`;

export const StyledReorderLeft = styled.span`
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 600;
`;

export const StyledReorderStatus = styled.span<{ $active: boolean }>`
  font-family: var(--lu-font-mono);
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  opacity: ${({ $active }) => ($active ? 1 : 0.6)};
`;
