"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import styled, { keyframes } from "styled-components";

import { Segmented } from "@/components/ui";
import { PunchupWordmark } from "@/components/punchup/brand";
import { Chip, Display, Mono, PuPage, Row, Text } from "@/components/punchup/ui";
import { PunchDiagram } from "@/components/punchup/visuals";
import { usePunchupProgress, useUpdatePunchupSettings } from "@/hooks/usePunchup";
import { LEVEL_LABEL } from "@/lib/punchup/plan";
import type { PunchupLevel, PunchupStance } from "@/types/punchup";

import { PrimaryButton, SecondaryButton } from "../components/common";

const PUNCHES = [
  ["1", "Jab"],
  ["2", "Direto"],
  ["3", "Cruzado da frente"],
  ["4", "Cruzado de trás"],
  ["5", "Uppercut da frente"],
  ["6", "Uppercut de trás"],
] as const;

const LEVEL_HINT: Record<PunchupLevel, string> = {
  beginner: "Nunca treinou boxe ou está voltando: rounds de 2 min, base e golpes um a um.",
  intermediate: "Já treina na academia: rounds de 3 min, combinações e defesa.",
  advanced: "Treina há anos: rounds de 3 min intensos, até 8 rounds.",
};

/** Primeiros passos (PU_Onboarding): 4 cards. O 2 é o desenhado; 1, 3 e 4 seguem o mesmo padrão. */
export default function OnboardingPage() {
  const router = useRouter();
  const progress = usePunchupProgress();
  const update = useUpdatePunchupSettings();
  const [step, setStep] = useState(0);
  const [level, setLevel] = useState<PunchupLevel | null>(null);
  const [stance, setStance] = useState<PunchupStance | null>(null);
  const currentLevel = level ?? progress.data?.level ?? "beginner";
  const guard = stance ?? progress.data?.settings.stance ?? "orthodox";

  const finish = () => {
    update.mutate({
      onboardingDone: true,
      stance: guard,
      ...(progress.data && currentLevel !== progress.data.level && { level: currentLevel }),
    });
    router.replace("/punchup");
  };

  return (
    <PuPage $nav={false}>
      <Row $between style={{ height: 44 }}>
        <Dots aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={i === step ? "on" : i < step ? "done" : ""} />
          ))}
        </Dots>
        <button type="button" className="inline-link" style={{ background: "none", border: 0, padding: 0 }} onClick={finish}>
          Pular
        </button>
      </Row>
      <Mono $tone="box">Primeiros passos · {step + 1} de 4</Mono>

      {step === 0 && (
        <>
          <PunchupWordmark size={40} />
          <Display $size={48}>Boxe em casa, do jeito certo</Display>
          <Text>Shadowboxing em rounds, corda e um circuito curto de core. No máximo uma corda e um halter leve.</Text>
          <Text $muted>
            Conta como dia de boxe no Loadup. O PunchUp substitui um boxe da academia perdido: não entra a mais na semana.
          </Text>
          <Text $muted>O boxe da academia também vale XP: registre pelo Hub.</Text>
        </>
      )}

      {step === 1 && (
        <>
          <Display $size={48}>Os golpes têm número</Display>
          <Band aria-hidden="true">
            <div className="track">
              {[0, 1].map((k) => (
                <span key={k}>
                  {PUNCHES.map(([n, name]) => (
                    <b key={n}>
                      {n} {name.toUpperCase()} ·{" "}
                    </b>
                  ))}
                </span>
              ))}
            </div>
          </Band>
          <Text $muted>Ímpar é a mão da frente, par a de trás. O &quot;b&quot; no combo é golpe no corpo: 3b = cruzado no corpo.</Text>
          <PunchGrid>
            {PUNCHES.map(([n, name]) => (
              <div key={n}>
                <PunchDiagram token={n} stance={guard} size={72} />
                <span className="n">{n}</span>
                <span className="name">{name}</span>
              </div>
            ))}
          </PunchGrid>
        </>
      )}

      {step === 2 && (
        <>
          <Display $size={48}>Como o round funciona</Display>
          <Text>Celular no chão, a uns 2 m, com a tela virada para você. A tela fica acesa e cada som tem um sinal na tela.</Text>
          <Legend>
            <li>
              <Chip $tone="box">Sino</Chip> começa o round
            </li>
            <li>
              <Chip $tone="box">Bipe duplo</Chip> troca de segmento (o fundo muda)
            </li>
            <li>
              <Chip $tone="box">Tac · tac</Chip> 10 s finais (borda carmim)
            </li>
            <li>
              <Chip $tone="box">3 sinos</Chip> fim do round: descanso com fundo gelo
            </li>
            <li>
              <Chip $tone="box">Voz</Chip> chama o combo (dá para desligar)
            </li>
          </Legend>
          <Text $muted>Só existe um botão no round: &quot;Pausar · senti dor&quot;. Dor é para parar, sempre.</Text>
        </>
      )}

      {step === 3 && (
        <>
          <Display $size={48}>Seu nível e sua guarda</Display>
          <Segmented
            ariaLabel="Nível"
            options={(["beginner", "intermediate", "advanced"] as const).map((l) => ({ value: l, label: LEVEL_LABEL[l] }))}
            value={currentLevel}
            onChange={setLevel}
          />
          <Text $muted>{LEVEL_HINT[currentLevel]}</Text>
          <Mono>Guarda</Mono>
          <Segmented
            ariaLabel="Guarda"
            options={[
              { value: "orthodox", label: "Destro" },
              { value: "southpaw", label: "Canhoto" },
            ]}
            value={guard}
            onChange={setStance}
          />
          <Text $muted $size={13}>Dá para mudar depois nas configurações do PunchUp.</Text>
        </>
      )}

      <div style={{ flex: 1 }} />
      {step < 3 ? (
        <PrimaryButton onClick={() => setStep(step + 1)}>Próximo</PrimaryButton>
      ) : (
        <PrimaryButton onClick={finish}>Começar</PrimaryButton>
      )}
      {step > 0 && <SecondaryButton onClick={() => setStep(step - 1)}>Voltar</SecondaryButton>}
    </PuPage>
  );
}

const Dots = styled.div`
  display: flex;
  gap: 6px;
  span {
    width: 8px;
    height: 8px;
    border-radius: 4px;
    background: var(--lu-line-strong);
    transition: width var(--lu-dur-tap) var(--lu-ease);
  }
  .on {
    width: 24px;
    background: var(--lu-box);
  }
  .done {
    background: var(--lu-box-muted);
  }
`;

const marquee = keyframes`
  from { transform: translateX(0); }
  to { transform: translateX(-50%); }
`;

/** Faixa inclinada dos golpes: o único efeito da tela (para com movimento reduzido). */
const Band = styled.div`
  margin: 0 -20px;
  padding: 10px 0;
  background: var(--lu-box);
  color: var(--lu-on-box);
  transform: skewY(-3deg);
  overflow: hidden;
  white-space: nowrap;
  font-family: var(--lu-font-display);
  font-style: italic;
  font-size: 22px;
  .track {
    display: inline-flex;
    animation: ${marquee} 18s linear infinite;
  }
  b {
    font-weight: 800;
    margin-right: 8px;
  }
  @media (prefers-reduced-motion: reduce) {
    .track {
      animation: none;
    }
  }
`;

const PunchGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  > div {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 10px 6px;
    border-radius: 18px;
    background: var(--lu-surface);
    border: 1px solid var(--lu-line);
    text-align: center;
  }
  .n {
    font-family: var(--lu-font-display);
    font-weight: 800;
    font-style: italic;
    font-size: 28px;
    line-height: 1;
    color: var(--lu-box-text);
  }
  .name {
    font-size: 13px;
  }
`;

const Legend = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
  li {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 15px;
  }
`;
