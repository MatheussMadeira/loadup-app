import styled, { keyframes } from "styled-components";

/* Teclado numérico (SPEC: sheet de vidro, teclas sólidas, número display). */

const slideUp = keyframes`
  from { transform: translateY(100%); }
  to { transform: translateY(0); }
`;

export const StyledNumPadBackdrop = styled.div`
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  z-index: 999;
`;

export const StyledNumPadSheet = styled.div.attrs({ className: "lu-glass" })`
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  max-width: 480px;
  margin: 0 auto;
  border-radius: var(--lu-radius-sheet) var(--lu-radius-sheet) 0 0;
  padding: 10px 16px calc(env(safe-area-inset-bottom, 0px) + 20px);
  z-index: 1000;
  display: flex;
  flex-direction: column;
  gap: 12px;
  animation: ${slideUp} var(--lu-dur-sheet) var(--lu-ease);

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

export const StyledNumPadHandle = styled.div`
  width: 40px;
  height: 5px;
  border-radius: 999px;
  background: var(--lu-line-strong);
  margin: 0 auto 4px;
`;

export const StyledNumPadHeader = styled.span`
  font-family: var(--lu-font-mono);
  font-size: 12px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--lu-text-2);
  text-align: center;
`;

export const StyledNumPadDisplay = styled.div`
  background: var(--lu-surface);
  border: 1px solid var(--lu-line);
  border-radius: var(--lu-radius-md);
  padding: 12px 20px;
  min-height: 76px;
  display: flex;
  align-items: center;
  justify-content: center;
`;

export const StyledNumPadDisplayValue = styled.span`
  font-family: var(--lu-font-display);
  font-size: 56px;
  font-weight: 700;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  color: var(--lu-text);
`;

export const StyledNumPadGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
`;

export const StyledNumPadKey = styled.button<{
  $isBackspace?: boolean;
  $isEmpty?: boolean;
}>`
  height: 56px;
  border-radius: var(--lu-radius-md);
  border: 1px solid var(--lu-line);
  background: var(--lu-surface);
  color: ${({ $isBackspace }) => ($isBackspace ? "var(--lu-text-2)" : "var(--lu-text)")};
  font-family: var(--lu-font-display);
  font-size: 28px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  display: grid;
  place-items: center;
  cursor: pointer;
  opacity: ${({ $isEmpty }) => ($isEmpty ? 0 : 1)};
  pointer-events: ${({ $isEmpty }) => ($isEmpty ? "none" : "auto")};
  transition:
    background var(--lu-dur-tap) var(--lu-ease),
    transform var(--lu-dur-tap) var(--lu-ease);

  &:active {
    background: var(--lu-surface-2);
    transform: scale(0.96);
  }
  &:focus-visible {
    outline: 2px solid var(--lu-brand);
  }
  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

export const StyledNumPadConfirmBtn = styled.button`
  height: var(--lu-button-h, 56px);
  margin-top: 4px;
  border: none;
  border-radius: var(--lu-radius-md);
  background: var(--lu-brand);
  color: var(--lu-on-brand);
  font-family: var(--lu-font-display);
  font-size: 22px;
  font-weight: 800;
  font-style: italic;
  text-transform: uppercase;
  cursor: pointer;
  transition: transform var(--lu-dur-tap) var(--lu-ease);

  &:active {
    transform: scale(0.98);
  }
  &:focus-visible {
    outline: 2px solid var(--lu-text);
    outline-offset: 3px;
  }
`;
