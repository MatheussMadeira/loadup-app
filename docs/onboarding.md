# Onboarding e perfil de treino (conceito, não implementado)

> Status: **só conceito.** Faz sentido apenas se o Loadup abrir para outros
> usuários. Hoje o app é pessoal e a metodologia do boxe vale para todo mundo.
> Item correspondente em [backlog.md](backlog.md).

## Fluxo

### 1. Boas-vindas
Uma tela explica o método em três frases:
- **Fila de treinos:** você faz o próximo treino da fila, sem dia fixo da semana.
- **RIR em vez de falha:** você para com repetições sobrando (RIR) e só vai até a falha nos músculos pequenos.
- **Ciclos com deload:** semanas com intensidade crescente e uma semana leve (deload) para recuperar.

### 2. Perguntas iniciais (uma por tela)
1. **Objetivo:** força, estética, condicionamento ou apoio a um esporte.
2. **Pratica luta ou outro esporte?** Se sim, qual e quantas vezes por semana.
3. **Dias de musculação por semana:** de 2 a 6.
4. **Experiência:** iniciante, intermediário ou avançado.
5. **Equipamento:** academia completa, academia básica ou casa.

### 3. Escolha do plano
- **Modelos prontos**, sugeridos conforme as respostas:
  - Full body 3x
  - Upper/Lower 4x
  - ABC
  - ABCD
  - ABCDE
  - "Força para luta" (o plano atual do dono como modelo)
- **Montar do zero**, no editor do programa que já existe.
- **Converter a ficha semanal**, pelo `POST /workouts/from-sheet`, que já existe.

### 4. Mini-tutorial do treino
Três cards e pronto:
1. **O que é RIR:** quantas repetições ainda sobravam ao terminar a série.
2. **Como registrar uma série:** carga, reps, RIR e "Concluir série".
3. **Como funciona o descanso:** o timer, o botão flutuante e o aviso de fim.

### 5. Personalização da IA
- As respostas viram um **perfil de treino** do usuário: objetivo, esporte e frequência, dias por semana, experiência e equipamento.
- O Coach e o MCP passam a usar a **metodologia desse perfil**, e não a do boxe para todo mundo.
- A parte de boxe (notas de boxe, avisos, "Fiz boxe hoje") **só aparece para quem respondeu que luta**. Para outro esporte, a mesma estrutura vale com o nome do esporte.

## Checklist: o que hoje é específico do plano do dono e valeria para todos

Levantamento feito no código em 2026-12-08. Se o onboarding for implementado, cada item precisa sair do código fixo e passar a vir do perfil de treino, ou do programa do usuário.

### Metodologia do Coach e do `get_training_plan`
- [ ] `backend/src/mcp/methodology.ts`: `TRAINING_METHODOLOGY` é um texto fixo do atleta de boxe. Inclui:
  - **Perfil:** boxe 3–4x por semana, escola de combate, sem sparring, vinha de ABCDE até a falha.
  - **Princípios 1–6:** boxe como prioridade; principais com 3–6 reps e RIR 2–3; ordem da sessão; falha só nos pequenos; sem cardio extra; descanso.
  - **Organização semanal:** regras de encaixe com o boxe, perna pesada nunca na véspera do boxe principal, 48 h entre A e C, meta de 3 treinos.
  - **Periodização e progressão:** S1–S4 e incrementos. São genéricas e podem virar o padrão para todos.
  - **Monitoramento:** notas de esforço, sono e boxe; corte por duas notas de boxe ≤ 5.

  Precisa ser montado a partir do perfil, com uma parte genérica e blocos opcionais por esporte.
- [ ] `backend/src/ai/ai.context.ts`:
  - `COACH_RULES` começa com "treinador de força de um atleta de boxe";
  - o histórico do prompt lista "notas … boxe" e "Boxe: dias".
- [ ] `backend/src/mcp/mcp.server.ts`: as instruções do servidor dizem "app de treino de força para um atleta de boxe".
- [ ] `backend/src/mcp/mcp.tools.ts`: descrições das ferramentas citam boxe:
  - histórico ("notas de esforço/sono/boxe e dias de boxe");
  - resumo da semana ("dias de boxe");
  - regra de corte pelas notas de boxe.

### Padrões do Program
- [ ] `backend/src/program/program.logic.ts`, semanas padrão do ciclo:
  - S1 RIR 3, S2 RIR 2, S3 RIR 1–2, S4 deload com volume 0,6;
  - `cycleWeeks` = 4 em `program.service.ts`.

  Pode continuar como padrão, mas o modelo escolhido no onboarding define o valor.
- [ ] `DEFAULT_WEEKLY_SESSION_TARGET` (meta semanal) em `program.service.ts`: deveria vir de "dias de musculação por semana".
- [ ] `backend/src/program/seed/brief-plan.ts`:
  - fila `['A', 'B', 'C']` com D opcional;
  - regra de 48 h entre A e C;
  - descansos de 150/120/75 s;
  - os exercícios do plano.

  Vira o modelo "Força para luta"; os outros modelos precisam de arquivos equivalentes.
- [ ] Incremento padrão pelo nome do exercício (halter 2 kg, kettlebell 4 kg, resto 2,5 kg), em `backend/src/common/exercise/measure-type.ts` e `frontend/src/lib/execution.ts`. É genérico, mas "casa" pode pedir incrementos menores.

### Avisos e notas de boxe
- [ ] **Aviso `boxing_today`** (`program.logic.ts` / `program.service.ts`): avisa ao começar um treino em dia de boxe. Só para quem luta.
- [ ] **Aviso `boxing_low_ratings`** e o corte pelas notas (`program.logic.ts`, `program.insights.ts`): 2 notas ≤ 5 seguidas cortam circuitos, 3 ou mais também acessórios. Só para quem luta. Para outros esportes, generalizar como "nota do esporte".
- [ ] **Nota de boxe no check-in:**
  - campo `ratings.boxing` em `training-session.schema.ts` e no DTO;
  - rótulo "Último boxe (velocidade, footwork)" em `frontend/src/app/(app)/session/completed/page.tsx`;
  - dica "Duas notas de boxe de 5 ou menos seguidas… circuito do C…" na mesma página.
- [ ] **"Fiz boxe hoje" / "✓ Boxe hoje"** no Início (`ProgramHome`), com o registro `Activity { type: 'boxing' }` pela fila offline (`useProgram.ts`, `offlineQueue.ts`) e as mensagens de toast. O tipo de atividade precisaria aceitar outros esportes.
- [ ] **Marcador de boxe no calendário do histórico** (`CalendarGrid`, `calendarMarks.ts`) e a legenda. Seria "esporte" em geral.
- [ ] **Textos fixos:**
  - descrição do app "Treino de força para quem luta boxe" em `frontend/src/app/layout.tsx` e `frontend/src/app/manifest.ts`;
  - "…que se encaixa nos dias de boxe" no convite ao modo programa (`SheetHome`);
  - "circuito do C" nos textos do corte (o programa genérico já não amarra a "C").
- [ ] **Sequência e semana** (`backend/src/progression/week-streak.ts`, `history.service.ts`): os dias de boxe entram no resumo da semana. Isso deve aparecer só para quem pratica um esporte.
