"use client";

import styled from "styled-components";

/** Moldura das telas de entrada (design/screens/Login.html): só o fundo e o decor. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <StyledScreen>
      <StyledDecor viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <polygon points="13,48 20,48 22.3,38 15.3,38" />
        <polygon points="24,48 31,48 35.1,30 28.1,30" />
        <polygon points="35,48 42,48 48.5,20 41.5,20" />
      </StyledDecor>
      {children}
    </StyledScreen>
  );
}

const StyledScreen = styled.main`
  position: relative;
  overflow: hidden;
  box-sizing: border-box;
  max-width: 430px;
  min-height: 100dvh;
  margin: 0 auto;
  padding: max(56px, env(safe-area-inset-top)) 20px max(28px, env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  color: var(--lu-text);
`;

const StyledDecor = styled.svg`
  position: absolute;
  top: -40px;
  right: -90px;
  width: 380px;
  height: 380px;
  pointer-events: none;

  polygon {
    fill: var(--lu-surface);
  }
  /* No claro a superfície é branca: o decor usa a linha, mais suave. */
  [data-theme="light"] & polygon {
    fill: var(--lu-line);
    opacity: 0.6;
  }
`;
