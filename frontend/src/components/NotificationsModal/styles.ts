import styled, { css } from "styled-components";

/* Notificações na sheet de vidro do sistema; cada aviso é uma linha sólida. */

export const DismissAllLink = styled.button`
  align-self: flex-end;
  min-height: 44px;
  padding: 0 4px;
  border: none;
  background: none;
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  color: var(--lu-brand-text);
  cursor: pointer;

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
  &:focus-visible {
    outline: 2px solid var(--lu-brand);
    outline-offset: 2px;
    border-radius: 6px;
  }
`;

export const NotifList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-bottom: 8px;
`;

export const NotifCard = styled.div<{ $unread: boolean }>`
  position: relative;
  display: flex;
  gap: 12px;
  padding: 14px;
  border-radius: var(--lu-radius-md);
  background: var(--lu-surface);
  border: 1px solid ${({ $unread }) => ($unread ? "var(--lu-brand)" : "var(--lu-line)")};
  cursor: ${({ $unread }) => ($unread ? "pointer" : "default")};
`;

export const NotifAvatar = styled.div`
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--lu-surface-2);
  border: 1px solid var(--lu-line);
  color: var(--lu-brand-text);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--lu-font-display);
  font-weight: 700;
  font-size: 16px;
  flex-shrink: 0;
`;

export const NotifContent = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-right: 12px;
`;

export const NotifText = styled.p`
  margin: 0;
  font-size: 14px;
  line-height: 1.4;
  color: var(--lu-text);
`;

export const NotifName = styled.span`
  font-weight: 600;
`;

export const NotifTime = styled.span`
  font-family: var(--lu-font-mono);
  font-size: 12px;
  color: var(--lu-text-3);
`;

export const NotifActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 6px;

  &:empty {
    display: none;
  }
`;

const action = css`
  min-height: 44px;
  padding: 0 16px;
  border-radius: var(--lu-radius-sm);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
  &:focus-visible {
    outline: 2px solid var(--lu-brand);
    outline-offset: 2px;
  }
`;

export const AcceptBtn = styled.button`
  ${action}
  border: none;
  background: var(--lu-brand);
  color: var(--lu-on-brand);
`;

export const RejectBtn = styled.button`
  ${action}
  border: 1px solid var(--lu-line-strong);
  background: transparent;
  color: var(--lu-text-2);
`;

export const ViewBtn = styled.button`
  ${action}
  border: 1px solid var(--lu-line-strong);
  background: transparent;
  color: var(--lu-text);
`;

export const UnreadDot = styled.span`
  position: absolute;
  top: 14px;
  right: 14px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--lu-brand);
`;

export const EmptyNotif = styled.p`
  margin: 0;
  padding: 32px 0;
  font-size: 14px;
  text-align: center;
  color: var(--lu-text-2);
`;
