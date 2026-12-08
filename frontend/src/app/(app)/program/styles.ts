import styled from "styled-components";

/* Editor do programa e dos treinos no sistema da fase R: cards sólidos,
   rótulos mono, display itálico, alvos de toque de 44 px. */

export const StyledPage = styled.div`
  display: flex;
  flex-direction: column;
  min-height: 100%;
  max-width: 560px;
  width: 100%;
  margin: 0 auto;
  color: var(--lu-text);
`;

export const StyledHeader = styled.header`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: calc(env(safe-area-inset-top, 0px) + 12px) 12px 4px;
`;

export const StyledBackBtn = styled.button`
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border: 1px solid var(--lu-line);
  border-radius: var(--lu-radius-pill);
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
  font-size: 32px;
  font-weight: 800;
  font-style: italic;
  line-height: 0.95;
  text-transform: uppercase;
  color: var(--lu-text);
  overflow-wrap: anywhere;
`;

export const StyledBody = styled.main`
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 12px 20px 48px;
`;

export const StyledCard = styled.section`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 18px;
  background: var(--lu-surface);
  border: 1px solid var(--lu-line);
  border-radius: var(--lu-radius-lg);
`;

export const StyledRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
`;

export const StyledLabel = styled.span`
  font-size: 15px;
  font-weight: 600;
  color: var(--lu-text);
`;

export const StyledHint = styled.p`
  margin: 0;
  font-size: 13px;
  line-height: 1.45;
  color: var(--lu-text-2);
`;

export const StyledSectionTitle = styled.h2`
  margin: 0;
  font-family: var(--lu-font-mono);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--lu-text-3);
`;

export const StyledSwitch = styled.button<{ $on: boolean }>`
  position: relative;
  flex-shrink: 0;
  width: 52px;
  height: 32px;
  border: none;
  border-radius: var(--lu-radius-pill);
  background: ${({ $on }) => ($on ? "var(--lu-brand)" : "var(--lu-line-strong)")};
  cursor: pointer;
  transition: background var(--lu-dur-tap) var(--lu-ease);

  /* Alvo de toque de 44 px sem mudar o desenho. */
  &::before {
    content: "";
    position: absolute;
    inset: -6px;
  }
  &::after {
    content: "";
    position: absolute;
    top: 4px;
    left: ${({ $on }) => ($on ? "24px" : "4px")};
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: ${({ $on }) => ($on ? "var(--lu-on-brand)" : "var(--lu-text)")};
    transition: left var(--lu-dur-tap) var(--lu-ease);
  }
  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
  &:focus-visible {
    outline: 2px solid var(--lu-brand);
    outline-offset: 3px;
  }
  @media (prefers-reduced-motion: reduce) {
    transition: none;
    &::after {
      transition: none;
    }
  }
`;

const field = `
  min-height: 44px;
  box-sizing: border-box;
  border: 1px solid var(--lu-line-strong);
  border-radius: var(--lu-radius-sm);
  background: var(--lu-surface-2);
  color: var(--lu-text);
  font: 500 16px var(--lu-font-body);
  &:focus-visible {
    outline: none;
    border-color: var(--lu-brand);
  }
`;

export const StyledDateInput = styled.input`
  ${field}
  padding: 0 12px;
`;

export const StyledQueue = styled.ol`
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
`;

export const StyledQueueItem = styled.li`
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 56px;
  padding: 6px 6px 6px 12px;
  border: 1px solid var(--lu-line);
  border-radius: var(--lu-radius-md);
  background: var(--lu-surface-2);
`;

export const StyledQueuePos = styled.span`
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  border-radius: 10px;
  border: 1.5px solid var(--lu-brand);
  color: var(--lu-brand-text);
  font-family: var(--lu-font-display);
  font-size: 18px;
  font-weight: 800;
  font-style: italic;
`;

export const StyledQueueName = styled.span`
  flex: 1;
  font-weight: 600;
  color: var(--lu-text);
`;

export const StyledIconBtn = styled.button`
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  border: none;
  border-radius: var(--lu-radius-pill);
  background: transparent;
  color: var(--lu-text-2);
  cursor: pointer;

  &:disabled {
    opacity: 0.3;
    cursor: default;
  }
  &:focus-visible {
    outline: 2px solid var(--lu-brand);
  }
`;

export const StyledChips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`;

export const StyledChip = styled.button<{ $selected?: boolean }>`
  min-height: 44px;
  padding: 0 16px;
  border: 1px solid ${({ $selected }) => ($selected ? "var(--lu-brand)" : "var(--lu-line-strong)")};
  border-radius: var(--lu-radius-pill);
  background: ${({ $selected }) => ($selected ? "var(--lu-brand)" : "transparent")};
  color: ${({ $selected }) => ($selected ? "var(--lu-on-brand)" : "var(--lu-text)")};
  font: inherit;
  font-weight: 600;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid var(--lu-brand);
    outline-offset: 2px;
  }
`;

export const StyledPrimaryBtn = styled.button`
  height: var(--lu-button-h, 56px);
  padding: 0 20px;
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
  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
  &:focus-visible {
    outline: 2px solid var(--lu-text);
    outline-offset: 3px;
  }
`;

export const StyledError = styled.p`
  margin: 0;
  font-size: 14px;
  color: var(--lu-danger-text, var(--lu-danger));
`;

/** Nome do treino na fila: toque abre o editor. */
export const StyledQueueNameBtn = styled.button`
  flex: 1;
  min-width: 0;
  min-height: 44px;
  padding: 0;
  border: none;
  background: none;
  text-align: left;
  font: inherit;
  font-weight: 600;
  color: var(--lu-text);
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

export const StyledSmallInput = styled.input`
  ${field}
  width: 72px;
  padding: 0 8px;
  text-align: center;
  font-family: var(--lu-font-mono);
  font-variant-numeric: tabular-nums;
`;

export const StyledSelect = styled.select`
  ${field}
  flex: 1;
  min-width: 0;
  padding: 0 8px;
`;

export const StyledWrapRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
`;

export const StyledWeekRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 0;
  border-top: 1px solid var(--lu-line);
`;

export const StyledWeekName = styled.span`
  width: 72px;
  flex-shrink: 0;
  font-family: var(--lu-font-mono);
  font-size: 13px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--lu-text);
`;

export const StyledMuted = styled.span`
  font-size: 13px;
  color: var(--lu-text-2);
`;

/** Barra de salvar que fica no rodapé enquanto há mudanças (acima da barra de abas). */
export const StyledSaveBar = styled.div`
  position: sticky;
  bottom: calc(var(--bottom-nav-height) + 12px);
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border-radius: var(--lu-radius-lg);
`;
