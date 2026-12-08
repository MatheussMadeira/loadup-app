import styled from "styled-components";

/* Entrar / Criar conta (design/screens/Login.html). */

export const StyledBrand = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 18px;
  margin-top: 48px;
`;

export const StyledWordmark = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;

  span {
    font-family: var(--lu-font-display);
    font-weight: 800;
    font-style: italic;
    font-size: 44px;
    line-height: 1;
    letter-spacing: -0.01em;
  }
  b {
    font-weight: 800;
    color: var(--lu-brand-text);
  }
`;

export const StyledHeadline = styled.h1`
  margin: 0;
  font-family: var(--lu-font-display);
  font-weight: 800;
  font-style: italic;
  font-size: 56px;
  line-height: 0.88;
  text-transform: uppercase;
`;

export const StyledLead = styled.p`
  margin: 0;
  max-width: 300px;
  font-size: 16px;
  line-height: 1.45;
  color: var(--lu-text-2);
`;

export const StyledForm = styled.form`
  position: relative;
  margin-top: auto;
  padding-top: 32px;
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

export const StyledField = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;

  label {
    font-family: var(--lu-font-mono);
    font-size: 12px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--lu-text-2);
  }
`;

export const StyledControl = styled.div`
  position: relative;
`;

export const StyledInput = styled.input`
  box-sizing: border-box;
  width: 100%;
  height: 52px;
  padding: 0 16px;
  border-radius: var(--lu-radius-md);
  border: 1px solid var(--lu-line-strong);
  background: var(--lu-surface-2);
  color: var(--lu-text);
  font: 500 16px var(--lu-font-body);
  outline: none;
  transition:
    border-color var(--lu-dur-tap) var(--lu-ease),
    box-shadow var(--lu-dur-tap) var(--lu-ease);

  &::placeholder {
    color: var(--lu-text-3);
  }
  &:focus-visible {
    border-color: var(--lu-brand);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--lu-brand) 25%, transparent);
  }
  &[aria-invalid="true"] {
    border-color: var(--lu-danger-text, var(--lu-danger));
  }
  ${StyledControl} & {
    padding-right: 56px;
  }
  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

export const StyledToggle = styled.button`
  position: absolute;
  top: 4px;
  right: 4px;
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--lu-text-2);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid var(--lu-brand);
  }
`;

export const StyledError = styled.p`
  margin: 0;
  font-size: 14px;
  line-height: 1.4;
  color: var(--lu-danger-text, var(--lu-danger));
`;

export const StyledNotice = styled.p`
  margin: 0;
  padding: 12px 14px;
  border-radius: var(--lu-radius-md);
  background: var(--lu-warn-bg);
  color: var(--lu-text);
  font-size: 14px;
  line-height: 1.4;
`;

export const StyledSuccess = styled(StyledNotice)`
  background: var(--lu-surface);
  border: 1px solid var(--lu-brand);
`;

export const StyledSubmit = styled.button`
  height: var(--lu-button-h, 56px);
  border: 0;
  border-radius: var(--lu-radius-md);
  background: var(--lu-brand);
  color: var(--lu-on-brand);
  cursor: pointer;
  font-family: var(--lu-font-display);
  font-weight: 800;
  font-style: italic;
  font-size: 22px;
  text-transform: uppercase;
  letter-spacing: 0.02em;
  transition: transform var(--lu-dur-tap) var(--lu-ease);

  &:active {
    transform: scale(0.98);
  }
  &:disabled {
    opacity: 0.6;
    cursor: default;
  }
  &:focus-visible {
    outline: 2px solid var(--lu-text);
    outline-offset: 3px;
  }
  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

export const StyledSwitch = styled.p`
  margin: 4px 0 0;
  text-align: center;
  font-size: 14px;
  color: var(--lu-text-2);

  button {
    min-height: 44px;
    padding: 0 4px;
    border: 0;
    background: none;
    font: inherit;
    font-weight: 600;
    color: var(--lu-brand-text);
    cursor: pointer;
  }
`;
