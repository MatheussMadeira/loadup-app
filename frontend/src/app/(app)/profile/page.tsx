"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import styled from "styled-components";
import { toast } from "sonner";

import { Button, Card, Eyebrow, GlassSheet, ListCard, Screen, Segmented } from "@/components/ui";
import { CountUp } from "@/components/motion/CountUp";
import { useLogout } from "@/hooks/useAuth";
import { useCoachStatus } from "@/hooks/useCoach";
import { useFriends } from "@/hooks/useFriendship";
import { useCycle } from "@/hooks/useInsights";
import { useProgram } from "@/hooks/useProgram";
import { useProgressionSummary } from "@/hooks/useProgression";
import { API_BASE_URL } from "@/lib/authSession";
import { profileCoachValue } from "@/lib/coach";
import { profileSubtitle, initialsOf } from "@/lib/profile";
import { authService } from "@/services/authService";
import { userService } from "@/services/userService";
import { useTheme } from "@/styles/ThemeProvider";
import type { ThemePreference } from "@/styles/theme";

const THEME_OPTIONS = [
  { value: "dark", label: "Escuro" },
  { value: "light", label: "Claro" },
  { value: "system", label: "Sistema" },
] as const satisfies readonly { value: ThemePreference; label: string }[];

/** Perfil (Perfil.dc.html): aparência, treino, social e integrações, sair. */
export default function ProfilePage() {
  const { preference, setPreference } = useTheme();
  const logout = useLogout();
  const program = useProgram();
  const active = !!program.data?.active;
  const cycle = useCycle(active);
  const summary = useProgressionSummary();
  const friends = useFriends();
  const coach = useCoachStatus();
  const me = useQuery({ queryKey: ["me"], queryFn: () => userService.getMe() });

  const [name, setName] = useState(() => authService.getName() || "Atleta");
  const [editingName, setEditingName] = useState(false);
  const [sheet, setSheet] = useState<null | "units" | "mcp" | "logout">(null);

  const saveName = async () => {
    setEditingName(false);
    const trimmed = name.trim();
    if (!trimmed || trimmed === authService.getName()) return;
    try {
      await userService.updateProfile({ name: trimmed });
      toast.success("Nome salvo");
    } catch {
      toast.error("Não deu para salvar o nome agora.");
    }
  };

  const mcpUrl = `${API_BASE_URL.replace(/\/$/, "")}/mcp`;
  const friendCount = friends.data?.length ?? 0;

  return (
    <Screen>
      <StyledHeader>
        <StyledAvatar aria-hidden="true">{initialsOf(name)}</StyledAvatar>
        <StyledWho>
          {editingName ? (
            <StyledNameInput
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => void saveName()}
              onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
              maxLength={60}
              autoFocus
              aria-label="Seu nome"
            />
          ) : (
            <StyledName type="button" onClick={() => setEditingName(true)} aria-label={`${name}. Toque para editar o nome`}>
              {name}
            </StyledName>
          )}
          <StyledSub>{profileSubtitle(summary.data?.totalSessionsRecorded, me.data?.createdAt)}</StyledSub>
          {me.data?.email && <StyledSub>{me.data.email}</StyledSub>}
        </StyledWho>
      </StyledHeader>

      <Card as="section" aria-labelledby="appearance-title" style={{ display: "flex", flexDirection: "column", gap: 12, padding: 16 }}>
        <Eyebrow id="appearance-title" as="h2" style={{ margin: 0 }}>
          Aparência
        </Eyebrow>
        <Segmented ariaLabel="Tema" tone="brand" options={THEME_OPTIONS} value={preference} onChange={setPreference} />
        <StyledHint>O escuro é o padrão: cansa menos o olho no meio do treino. Salvo no perfil e neste aparelho.</StyledHint>
      </Card>

      <ListCard
        title="Treino"
        rows={[
          {
            label: "Ciclo e periodização",
            href: "/program",
            value: active && cycle.data ? `C${cycle.data.cycle} · S${cycle.data.week}` : active ? "" : "Montar programa",
          },
          { label: "Unidades e incrementos", value: "kg · por exercício", onClick: () => setSheet("units") },
          { label: "PunchUp (boxe em casa)", href: "/punchup/config", value: "Voz, sino, guarda" },
          {
            label: "Coach IA",
            value:
              coach.data?.configured ? (
                <>
                  <CountUp value={coach.data.usedToday} />/{coach.data.dailyLimit} hoje
                </>
              ) : (
                profileCoachValue(coach.data, coach.isLoading)
              ),
          },
        ]}
      />

      <ListCard
        title="Social e integrações"
        rows={[
          { label: "Amigos", href: "/friends", value: friendCount > 0 ? `${friendCount}` : "" },
          { label: "Conectar ao Claude", value: "MCP", onClick: () => setSheet("mcp") },
          { label: "Histórico de versões", href: "/history" },
        ]}
      />

      <Button variant="destructive" onClick={() => setSheet("logout")}>
        Sair da conta
      </Button>

      <GlassSheet open={sheet === "units"} onClose={() => setSheet(null)} title="Unidades e incrementos">
        <StyledSheetText>
          <p>As cargas são em quilos. O + e o − da Execução andam pelo tipo do exercício:</p>
          <ul>
            <li>halteres: 2 kg</li>
            <li>kettlebell: 4 kg</li>
            <li>barra, máquina e polia: 2,5 kg</li>
          </ul>
          <p>Toque no número para digitar qualquer valor. A progressão sugerida usa o incremento de cada exercício no treino.</p>
        </StyledSheetText>
      </GlassSheet>

      <GlassSheet open={sheet === "mcp"} onClose={() => setSheet(null)} title="Conectar ao Claude">
        <StyledSheetText>
          <ol>
            <li>
              No claude.ai, abra <strong>Configurações › Conectores</strong> e toque em <strong>Adicionar conector personalizado</strong>.
            </li>
            <li>
              Nome: <strong>Loadup</strong>. URL:
              <StyledCode>{mcpUrl}</StyledCode>
              Deixe as opções avançadas em branco.
            </li>
            <li>
              Toque em <strong>Conectar</strong> e entre com o email e a senha do app em “Entrar e permitir”.
            </li>
            <li>Numa conversa, ligue o conector e peça: “Leia meu plano do Loadup e me diga o que treino hoje.”</li>
          </ol>
          <p>Alterações no treino feitas pelo Claude sempre pedem a sua confirmação antes.</p>
          <Button
            variant="secondary"
            onClick={() => {
              void navigator.clipboard?.writeText(mcpUrl).then(
                () => toast.success("URL copiada"),
                () => toast.error("Não deu para copiar"),
              );
            }}
          >
            Copiar a URL
          </Button>
        </StyledSheetText>
      </GlassSheet>

      <GlassSheet open={sheet === "logout"} onClose={() => setSheet(null)} title="Sair da conta?">
        <StyledSheetText>
          <p>Séries guardadas sem internet que ainda não subiram ficam neste aparelho até você entrar de novo.</p>
          <StyledActions>
            <Button variant="secondary" onClick={() => setSheet(null)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={() => void logout()}>
              Sair
            </Button>
          </StyledActions>
        </StyledSheetText>
      </GlassSheet>
    </Screen>
  );
}

const StyledHeader = styled.header`
  display: flex;
  align-items: center;
  gap: 14px;
  margin: 8px 0 4px;
`;

const StyledAvatar = styled.div`
  width: 60px;
  height: 60px;
  flex-shrink: 0;
  border-radius: 999px;
  background: var(--lu-brand);
  color: var(--lu-on-brand);
  font-family: var(--lu-font-display);
  font-weight: 800;
  font-style: italic;
  font-size: 26px;
  display: flex;
  align-items: center;
  justify-content: center;
`;

const StyledWho = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
`;

const StyledName = styled.button`
  margin: 0;
  padding: 0;
  background: none;
  border: 0;
  color: var(--lu-text);
  font-family: var(--lu-font-body);
  font-size: 19px;
  font-weight: 700;
  text-align: left;
  cursor: text;
  min-height: 32px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const StyledNameInput = styled.input`
  height: 40px;
  border-radius: 10px;
  border: 1px solid var(--lu-line-strong);
  background: var(--lu-surface);
  color: var(--lu-text);
  padding: 0 10px;
  font-size: 17px;
  font-weight: 700;
`;

const StyledSub = styled.span`
  font-size: 13px;
  color: var(--lu-text-2);
`;

const StyledHint = styled.p`
  margin: 0;
  font-size: 12px;
  color: var(--lu-text-2);
`;

const StyledSheetText = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-bottom: 8px;
  font-size: 15px;
  line-height: 1.5;
  p,
  ol,
  ul {
    margin: 0;
  }
  ol,
  ul {
    padding-left: 20px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
`;

const StyledCode = styled.code`
  display: block;
  margin: 6px 0;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--lu-surface-2);
  font-family: var(--lu-font-mono);
  font-size: 13px;
  word-break: break-all;
`;

const StyledActions = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
`;
