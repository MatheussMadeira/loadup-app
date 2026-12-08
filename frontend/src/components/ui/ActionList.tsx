"use client";

import styled from "styled-components";

export interface ActionItem {
  label: string;
  description?: string;
  onSelect: () => void;
  tone?: "default" | "danger";
  disabled?: boolean;
  icon?: React.ReactNode;
}

/** Lista de ações dentro de um sheet (menu do treino, opções). */
export function ActionList({ items }: { items: ActionItem[] }) {
  return (
    <StyledList>
      {items.map((item) => (
        <li key={item.label}>
          <StyledAction type="button" onClick={item.onSelect} disabled={item.disabled} $danger={item.tone === "danger"}>
            {item.icon && <StyledIcon aria-hidden="true">{item.icon}</StyledIcon>}
            <span>
              <StyledLabel>{item.label}</StyledLabel>
              {item.description && <StyledDescription>{item.description}</StyledDescription>}
            </span>
          </StyledAction>
        </li>
      ))}
    </StyledList>
  );
}

const StyledList = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0 0 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const StyledAction = styled.button<{ $danger: boolean }>`
  width: 100%;
  min-height: 56px;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 10px 16px;
  border-radius: var(--lu-radius-md);
  border: 1px solid ${({ $danger }) => ($danger ? "var(--lu-danger-line)" : "var(--lu-line)")};
  background: ${({ $danger }) => ($danger ? "var(--lu-danger-bg)" : "var(--lu-surface)")};
  color: ${({ $danger }) => ($danger ? "var(--lu-danger-text)" : "var(--lu-text)")};
  text-align: left;
  cursor: pointer;
  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
`;

const StyledIcon = styled.span`
  display: flex;
  color: inherit;
`;

const StyledLabel = styled.span`
  display: block;
  font-weight: 600;
  font-size: 15px;
`;

const StyledDescription = styled.span`
  display: block;
  font-size: 13px;
  color: var(--lu-text-2);
  margin-top: 2px;
`;
