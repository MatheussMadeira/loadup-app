"use client";

import styled from "styled-components";

import { LogoSymbol } from "@/components/brand/LogoSymbol";
import { IconButton } from "@/components/ui";
import { useUnreadCount } from "@/hooks/useNotification";
import { dateLabel } from "@/lib/homeView";

/** Cabeçalho do Início: símbolo, data, "Olá, nome" e o sino (ponto só com novidade). */
export default function HomeHeader({ userName, onBellClick }: { userName: string; onBellClick: () => void }) {
  const unread = useUnreadCount().data?.count ?? 0;
  const first = userName.trim().split(/\s+/)[0] || userName;
  return (
    <StyledHeader>
      <StyledLeft>
        <LogoSymbol />
        <div>
          <StyledDate>{dateLabel(new Date())}</StyledDate>
          <StyledHello>Olá, {first}</StyledHello>
        </div>
      </StyledLeft>
      <StyledBell>
        <IconButton aria-label={unread > 0 ? `Notificações: ${unread} novas` : "Notificações"} onClick={onBellClick}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0" />
          </svg>
        </IconButton>
        {unread > 0 && <StyledDot aria-hidden="true" />}
      </StyledBell>
    </StyledHeader>
  );
}

const StyledHeader = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 44px;
  margin: 4px 0 2px;
`;

const StyledLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
`;

const StyledDate = styled.span`
  display: block;
  font-size: 13px;
  color: var(--lu-text-2);
`;

const StyledHello = styled.h1`
  margin: 0;
  font-family: var(--lu-font-body);
  font-size: 20px;
  font-weight: 700;
  font-style: normal;
  text-transform: none;
  color: var(--lu-text);
`;

const StyledBell = styled.div`
  position: relative;
`;

const StyledDot = styled.span`
  position: absolute;
  top: 9px;
  right: 10px;
  width: 9px;
  height: 9px;
  border-radius: 999px;
  background: var(--lu-brand);
  box-shadow: 0 0 0 2px var(--lu-surface);
  pointer-events: none;
`;
