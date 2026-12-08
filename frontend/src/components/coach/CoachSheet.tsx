"use client";

import styled from "styled-components";

import { Eyebrow, GlassSheet, IconButton } from "@/components/ui";

interface CoachSheetProps {
  open: boolean;
  onClose: () => void;
  /** "TREINO B · SUPINO INCLINADO". */
  context?: string;
}

const SUGGESTIONS = ["Trocar este exercício", "Estou com dor", "Diminuir o volume de hoje"];

/**
 * Coach IA (ChatIA.dc.html): por enquanto só a casca. O chat com o modelo
 * (Groq) entra na fase 4; até lá, o Claude conectado pelo MCP faz o papel,
 * com as mesmas ferramentas e a mesma confirmação antes de escrever.
 */
export function CoachSheet({ open, onClose, context }: CoachSheetProps) {
  return (
    <GlassSheet
      open={open}
      onClose={onClose}
      title="Coach"
      strong
      header={
        <StyledHeader>
          <div>
            <StyledTitle>COACH</StyledTitle>
            {context && <Eyebrow>{context}</Eyebrow>}
          </div>
          <IconButton aria-label="Fechar o Coach" onClick={onClose}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </IconButton>
        </StyledHeader>
      }
    >
      <StyledBody>
        <StyledBubble>
          O Coach no app chega na próxima fase. Até lá, converse com o Claude conectado ao Loadup
          (Perfil › Conectar ao Claude): ele lê seu histórico e só altera o treino depois da sua
          confirmação.
        </StyledBubble>
        <StyledChips aria-label="Sugestões (em breve)">
          {SUGGESTIONS.map((s) => (
            <StyledChip key={s} type="button" disabled>
              {s}
            </StyledChip>
          ))}
        </StyledChips>
        <StyledComposer>
          <StyledInput placeholder="Pergunte ao Coach (em breve)" disabled aria-label="Mensagem para o Coach" />
          <StyledSend type="button" disabled aria-label="Enviar">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </StyledSend>
        </StyledComposer>
      </StyledBody>
    </GlassSheet>
  );
}

const StyledHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 44px;
`;

const StyledTitle = styled.div`
  font-family: var(--lu-font-display);
  font-weight: 800;
  font-style: italic;
  font-size: 26px;
  line-height: 1;
`;

const StyledBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-bottom: 8px;
`;

const StyledBubble = styled.p`
  margin: 0;
  max-width: 88%;
  padding: 12px 14px;
  border-radius: 18px 18px 18px 6px;
  background: var(--lu-surface);
  border: 1px solid var(--lu-line);
  font-size: 15px;
  line-height: 1.45;
`;

const StyledChips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`;

const StyledChip = styled.button`
  height: 36px;
  padding: 0 14px;
  border-radius: 999px;
  border: 1px solid var(--lu-line-strong);
  background: transparent;
  color: var(--lu-text-2);
  font-size: 13px;
  font-weight: 600;
  &:disabled {
    opacity: 0.6;
  }
`;

const StyledComposer = styled.div`
  display: flex;
  gap: 8px;
`;

const StyledInput = styled.input`
  flex: 1;
  height: 48px;
  border-radius: var(--lu-radius-md);
  border: 1px solid var(--lu-line);
  background: var(--lu-surface);
  color: var(--lu-text);
  padding: 0 14px;
  font-size: 15px;
  &:disabled {
    opacity: 0.6;
  }
`;

const StyledSend = styled.button`
  width: 48px;
  height: 48px;
  border-radius: var(--lu-radius-md);
  border: 0;
  background: var(--lu-brand);
  color: var(--lu-on-brand);
  display: flex;
  align-items: center;
  justify-content: center;
  &:disabled {
    opacity: 0.4;
  }
`;
