"use client";

import { useRouter } from "next/navigation";
import styled from "styled-components";

import { DisplayTitle, IconButton, Screen } from "@/components/ui";

import FriendsTab from "./FriendsTab";

/** Amigos (antes uma aba do Perfil antigo): agora pelo Perfil › Amigos. */
export default function FriendsPage() {
  const router = useRouter();
  return (
    <Screen>
      <StyledTop>
        <IconButton aria-label="Voltar" onClick={() => router.push("/profile")}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </IconButton>
        <DisplayTitle $size={36}>Amigos</DisplayTitle>
      </StyledTop>
      <FriendsTab />
    </Screen>
  );
}

const StyledTop = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;
