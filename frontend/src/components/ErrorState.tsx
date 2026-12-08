"use client";

import styled from "styled-components";

import { Button, Card } from "@/components/ui";
import { strings } from "@/constants/strings";

interface ErrorStateProps {
  message?: string;
  onRetry?: () => void;
}

export default function ErrorState({ message, onRetry }: ErrorStateProps) {
  return (
    <StyledCard role="alert">
      <StyledMessage>{message ?? strings.common.error}</StyledMessage>
      {onRetry && (
        <Button variant="secondary" block={false} onClick={onRetry}>
          {strings.common.retry}
        </Button>
      )}
    </StyledCard>
  );
}

const StyledCard = styled(Card)`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 28px 20px;
  text-align: center;
  border-color: var(--lu-danger);
  background: var(--lu-danger-bg);
`;

const StyledMessage = styled.p`
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--lu-text);
`;
