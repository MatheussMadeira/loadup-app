"use client";

import styled from "styled-components";

import { Button } from "./Button";

interface ConfirmCardProps {
  label?: string;
  before: React.ReactNode;
  after: React.ReactNode;
  onKeep: () => void;
  onConfirm: () => void;
  confirmLabel?: string;
  keepLabel?: string;
  busy?: boolean;
}

/** Card de confirmação da IA (SPEC): nada é escrito sem o toque em Trocar. */
export function ConfirmCard({
  label = "ALTERAR O TREINO DE HOJE?",
  before,
  after,
  onKeep,
  onConfirm,
  confirmLabel = "Trocar",
  keepLabel = "Manter",
  busy,
}: ConfirmCardProps) {
  return (
    <StyledCard>
      <StyledLabel>{label}</StyledLabel>
      <StyledDiff>
        <StyledBefore>{before}</StyledBefore>
        <StyledArrow aria-label="vira">→</StyledArrow>
        <StyledAfter>{after}</StyledAfter>
      </StyledDiff>
      <StyledActions>
        <Button variant="secondary" onClick={onKeep} disabled={busy}>
          {keepLabel}
        </Button>
        <StyledConfirm type="button" onClick={onConfirm} disabled={busy}>
          {confirmLabel}
        </StyledConfirm>
      </StyledActions>
    </StyledCard>
  );
}

const StyledCard = styled.div`
  border: 1.5px solid var(--lu-brand);
  border-radius: var(--lu-radius-lg);
  background: var(--lu-surface);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const StyledLabel = styled.div`
  font-family: var(--lu-font-mono);
  font-size: 12px;
  letter-spacing: 0.08em;
  color: var(--lu-brand-text);
`;

const StyledDiff = styled.div`
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  gap: 10px;
  align-items: center;
`;

const StyledBefore = styled.div`
  color: var(--lu-text-2);
  text-decoration: line-through;
  font-size: 15px;
`;

const StyledArrow = styled.span`
  font-family: var(--lu-font-mono);
  color: var(--lu-text-3);
`;

const StyledAfter = styled.div`
  font-weight: 600;
  font-size: 15px;
`;

const StyledActions = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
`;

const StyledConfirm = styled.button`
  height: 48px;
  border: 0;
  border-radius: var(--lu-radius-md);
  background: var(--lu-brand);
  color: var(--lu-on-brand);
  font-weight: 700;
  font-size: 15px;
  cursor: pointer;
  &:disabled {
    opacity: 0.5;
  }
`;
