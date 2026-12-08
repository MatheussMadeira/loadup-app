import styled from "styled-components";

export const StyledHeader = styled.header`
  padding: calc(env(safe-area-inset-top, 0px) + 16px) 20px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

export const StyledHeaderSub = styled.span`
  font-family: var(--lu-font-mono);
  font-size: 12px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--lu-brand-text);
`;

export const StyledTitle = styled.h1`
  margin: 0;
  font-family: var(--lu-font-display);
  font-size: 44px;
  font-weight: 800;
  font-style: italic;
  line-height: 0.92;
  text-transform: uppercase;
  color: var(--lu-text);
`;

export const StyledSummaryRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 4px;
`;

export const StyledSummaryBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border-radius: var(--lu-radius-pill);
  background: var(--lu-surface);
  border: 1px solid var(--lu-line);
  color: var(--lu-text-2);
  font-family: var(--lu-font-mono);
  font-size: 12px;
`;

export const StyledReorderBtn = styled.button<{ $active: boolean }>`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 48px;
  margin-top: 4px;
  padding: 0 14px;
  border-radius: var(--lu-radius-md);
  border: 1px solid ${({ $active }) => ($active ? "var(--lu-brand)" : "var(--lu-line-strong)")};
  background: ${({ $active }) => ($active ? "var(--lu-brand)" : "transparent")};
  color: ${({ $active }) => ($active ? "var(--lu-on-brand)" : "var(--lu-text)")};
  cursor: pointer;
  font: inherit;
  transition:
    background var(--lu-dur-tap) var(--lu-ease),
    color var(--lu-dur-tap) var(--lu-ease);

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
