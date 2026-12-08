"use client";

import Link from "next/link";
import styled, { css } from "styled-components";

export interface ListRowProps {
  label: string;
  value?: React.ReactNode;
  href?: string;
  onClick?: () => void;
}

const Chevron = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 6l6 6-6 6" />
  </svg>
);

/** Card com linhas de navegação (Perfil). */
export function ListCard({ rows, title }: { rows: ListRowProps[]; title?: string }) {
  return (
    <StyledCard aria-label={title}>
      {rows.map((row) => {
        const content = (
          <>
            <span>{row.label}</span>
            <StyledValue>
              {row.value}
              {(row.href || row.onClick) && <Chevron />}
            </StyledValue>
          </>
        );
        if (row.href) {
          return (
            <StyledLinkRow key={row.label} href={row.href}>
              {content}
            </StyledLinkRow>
          );
        }
        if (row.onClick) {
          return (
            <StyledButtonRow key={row.label} type="button" onClick={row.onClick}>
              {content}
            </StyledButtonRow>
          );
        }
        return <StyledStaticRow key={row.label}>{content}</StyledStaticRow>;
      })}
    </StyledCard>
  );
}

const StyledCard = styled.section`
  background: var(--lu-surface);
  border: 1px solid var(--lu-line);
  border-radius: var(--lu-radius-lg);
  padding: 4px 16px;
  display: flex;
  flex-direction: column;
`;

const row = css`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  min-height: 52px;
  color: var(--lu-text);
  text-decoration: none;
  font-size: 15px;
  background: none;
  border: 0;
  padding: 0;
  width: 100%;
  text-align: left;
  font-family: var(--lu-font-body);
  & + & {
    border-top: 1px solid var(--lu-line);
  }
`;

const StyledLinkRow = styled(Link)`
  ${row}
`;
const StyledButtonRow = styled.button`
  ${row}
  cursor: pointer;
`;
const StyledStaticRow = styled.div`
  ${row}
`;

const StyledValue = styled.span`
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--lu-text-2);
  flex-shrink: 0;
`;
