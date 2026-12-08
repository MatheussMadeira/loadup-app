"use client";

import { useState } from "react";
import styled from "styled-components";
import { toast } from "sonner";

import { Button, GlassSheet } from "@/components/ui";

import { useRestAlerts } from "../../context/RestAlertsContext";

/** Pedido de alertas do descanso (som + notificação), uma vez por aparelho. */
export default function RestAlertsModal() {
  const { shouldPromptForAlerts, unlockAlerts, dismissAlertsPrompt } = useRestAlerts();
  const [isActivating, setIsActivating] = useState(false);

  const handleActivate = async () => {
    setIsActivating(true);
    try {
      const permission = await unlockAlerts();
      if (permission === "denied") {
        toast.warning("Som ativado, mas as notificações estão bloqueadas nas configurações do aparelho.");
      } else {
        toast.success("Alertas de treino ativados.");
      }
    } finally {
      setIsActivating(false);
    }
  };

  return (
    <GlassSheet open={shouldPromptForAlerts} onClose={dismissAlertsPrompt} title="Avisar o fim do descanso?">
      <StyledBody>
        <StyledMessage>
          Com a tela bloqueada, o app manda uma notificação quando o descanso acabar. Sem isso, só a tela aberta avisa.
        </StyledMessage>
        <StyledActions>
          <Button variant="secondary" onClick={dismissAlertsPrompt} disabled={isActivating}>
            Agora não
          </Button>
          <Button busy={isActivating} onClick={() => void handleActivate()}>
            Ativar
          </Button>
        </StyledActions>
      </StyledBody>
    </GlassSheet>
  );
}

const StyledBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-bottom: 8px;
`;

const StyledMessage = styled.p`
  margin: 0;
  font-size: 15px;
  line-height: 1.45;
  color: var(--lu-text-2);
`;

const StyledActions = styled.div`
  display: grid;
  grid-template-columns: 1fr 1.4fr;
  gap: 10px;
`;
