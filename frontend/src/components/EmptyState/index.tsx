"use client";

import styled from "styled-components";

import { Button, Card } from "@/components/ui";

interface EmptyStateProps {
  title: string;
  description?: string;
  ctaLabel?: string;
  onCta?: () => void;
}

/** Estado vazio do sistema: card tracejado, título display e ação secundária. */
export default function EmptyState({ title, description, ctaLabel, onCta }: EmptyStateProps) {
  return (
    <StyledCard $dashed>
      <StyledTitle>{title}</StyledTitle>
      {description && <StyledDescription>{description}</StyledDescription>}
      {ctaLabel && onCta && (
        <Button variant="secondary" block={false} onClick={onCta}>
          {ctaLabel}
        </Button>
      )}
    </StyledCard>
  );
}

const StyledCard = styled(Card)`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 32px 20px;
  text-align: center;
`;

const StyledTitle = styled.h3`
  margin: 0;
  font-family: var(--lu-font-display);
  font-weight: 800;
  font-style: italic;
  font-size: 26px;
  line-height: 0.95;
  text-transform: uppercase;
  color: var(--lu-text);
`;

const StyledDescription = styled.p`
  margin: 0 0 6px;
  font-size: 14px;
  line-height: 1.45;
  color: var(--lu-text-2);
  max-width: 36ch;
`;
