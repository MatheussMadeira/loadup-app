"use client";

import styled from "styled-components";

import { Spinner } from "@/components/ui";
import { strings } from "@/constants/strings";

export default function LoadingSpinner() {
  return (
    <StyledWrapper role="status">
      <Spinner aria-hidden="true" />
      <StyledText>{strings.common.loading}</StyledText>
    </StyledWrapper>
  );
}

const StyledWrapper = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 48px 20px;
  color: var(--lu-brand-text);
`;

const StyledText = styled.p`
  margin: 0;
  font-size: 14px;
  color: var(--lu-text-2);
`;
