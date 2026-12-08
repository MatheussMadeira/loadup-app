# Loadup: adendo ao brief (redesign) · v2

Continuação do brief original. Esta versão substitui a v1 do pacote de handoff: ela foi reconciliada com o que já foi entregue na fase 2 (lotes 2a, 2b e 2c) e com a stack real do front.
Os arquivos de design estão em `design/` (leia `design/SPEC.md` antes de começar). Continue com as regras de push da fase 1 e parando ao fim de cada fase para eu revisar.

## Nova ordem

0. **Terminar a fase 2 em andamento:** preview do 2c na branch `fase-2c`, seed do meu plano, meu teste no celular, merge. Depois, o resto do 2d (platô com deload, M5, alertas de faixa como notificação).
1. **Fase 2e: extensões do domínio para o redesign** (abaixo). Só o que ainda falta; boa parte já existe desde o 2b.
2. **Fase 3: servidor MCP**, como no brief, com os ajustes abaixo.
3. **Fase R: redesign do front.**
4. **Fase 4: IA no app (Groq)**, com o Coach já no visual novo.

> Na v1 deste adendo, a fase 2e se chamava "Fase 2b". O nome mudou porque "2b" já é o lote de API entregue.

---

## Fase 2e: extensões do domínio

Antes de escrever código, compare cada item abaixo com o que já existe (Workout, Program, Activity, notas, `docs/domain-service.md`) e me entregue uma tabela **item → já existe / existe com diferença / falta**, com as migrações propostas. Só aplique depois que eu aprovar.

1. **Tipo de medida explícito por exercício:** `measureType: 'load_reps' | 'bodyweight_reps' | 'time' | 'distance'` e `perSide: boolean`. Hoje a medida é deduzida das séries: passe a gravar no exercício (migração preenche pelo que já é deduzido). `bodyweight_reps` aceita carga extra opcional (barra fixa).
2. **Tipos de série:** `'warmup' | 'adaptation' | 'work' | 'drop' | 'failure'`. Mapeie os atuais (`warm-up` → `warmup`, `adjustment` → `adaptation`, `working` → `work`) com migração, e acrescente `drop` e `failure` (o design tem chips para eles). Campos `side: 'left' | 'right' | null` e `completedAt` nos registros, se ainda não existirem. Reaproveite o `clientId` da fila offline.
3. **Circuito:** já existe com `groupId` + `rounds`. Acrescente `restBetweenRoundsSec`. Não reescreva como outro modelo de bloco se o atual atende.
4. **Fila:** `getNextInQueue(userId, now)` → `{ workout, blockedUntil?, reason? }` e `getQueue(userId)` com o estado de cada treino: feito, próximo, bloqueado ou opcional. **Decisão:** a regra das 48 h entre A e C é um aviso forte, não uma trava. O treino aparece como "bloqueado" com o motivo e a data ("Liberado quinta · 48 h depois do A"), mas o usuário pode iniciar mesmo assim, com confirmação. O boxe muda a semana e a decisão final é de quem treina.
5. **Ciclo:** `getCurrentCycle(userId, date)` no fuso America/Sao_Paulo, sobre o Program que já existe. **Decisão:** no deload, mantenha a fórmula já implementada, `ceil(séries × 0,6)` (não `round`), para não derrubar 2 séries para 1. A carga não muda. Novo: o ciclo seguinte sugere +1 incremento de carga nos exercícios principais.
6. **Check-in pós-treino e regra de corte:** as notas já existem. Exponha `getCutRecommendation(userId)` com o comportamento atual (2 notas de boxe ≤ 5 seguidas → `'cut_circuit_c'`; se continuar → `'cut_accessories'`).
7. **Semana:** `weeklySessionTarget` (padrão 3) no Program e `getWeekSummary(userId, date)`, semana de segunda a domingo em São Paulo, com treinos, dias de boxe e dias livres.
8. **Progresso:** `getProgress` só com séries `work` e `failure`, melhor série por sessão, marcação das semanas de deload e rótulo de ciclo. **Decisão sobre o e1RM:** Epley ajustado pelo RIR, `carga × (1 + (reps + RIR) / 30)`, só quando `reps + RIR ≤ 12`. Sem RIR registrado, use Epley simples com `reps ≤ 10`. Assim um 4×5 com RIR 3 e um 4×5 com RIR 1 aparecem como forças diferentes, que é o que o método mede. Novo: `getWeeklySetsByMuscle(userId, week)` contando `work`, `failure` e `drop`, com a meta 10–12.
9. **Sugestão de carga:** `getSuggestion(userId, exerciseId)` → última série de trabalho e próxima carga ("Última vez: 24 kg × 6 · subir para 26"). Regra: bateu o topo da faixa de reps no RIR alvo da semana, sobe 1 incremento. Incremento por exercício (2 kg halter, 2,5 kg barra, 1 rep, 5 m), configurável.
10. **Seed:** ajuste o seed do plano (feito no 2c) para gravar os tipos de medida:
    - **A:** salto na caixa `bodyweight_reps`; agachamento `load_reps`; barra fixa `bodyweight_reps` com carga extra; búlgaro `load_reps` por lado; stiff `load_reps`; pallof press `load_reps` por lado; pescoço isométrico `time` (4 direções × 20 s).
    - **B:** arremesso de medicine ball, landmine e remada unilateral `load_reps` por lado; flexão pliométrica `bodyweight_reps`; os demais `load_reps`.
    - **C:** kettlebell swing e terra com trap bar `load_reps`; circuito de 3 voltas; farmer walk `distance` com carga por mão; ab wheel `bodyweight_reps`.
    - **D:** todos `load_reps`.
11. Rotas REST para as funções novas, testes (fuso, 48 h, deload, regra de corte, e1RM, sugestão) e atualização do `docs/domain-service.md`.

## Ajustes na Fase 3 (MCP)

- `add_exercise_to_workout`: séries com os campos novos (`type`, `load`, `reps`, `rir`, `durationSec`, `distanceM`, `side`, `restSec`); exercício com `measureType` e `perSide`.
- Novas ferramentas só de leitura: `get_queue`, `get_current_cycle`, `get_week_summary`, `get_suggestion`.
- OAuth reaproveitando `backend/src/auth/tokens` com `client: 'mcp:<clientId>'`, como anotado na fase 1.

## Fase R: redesign do front

**Stack real:** Next.js 14 (App Router) + React 18 + **styled-components**, sem Tailwind. Adapte o pacote de design a isso:

- Use `design/tokens.css` como CSS global (variáveis `--lu-*`) e consuma as variáveis nos styled-components. **Não migre para Tailwind** e ignore `tailwind-v4.css` e `tailwind.preset.js`.
- **Spell UI não entra** (exige Tailwind/shadcn). Na tela Treino concluído, faça os 5 efeitos com CSS e React equivalentes (gradiente animado no fundo, shimmer em "NOVO RECORDE", blur reveal no número do recorde, botão com brilho em "Finalizar treino", checkbox animado), todos desligados com `prefers-reduced-motion`.

Me mostre primeiro o plano de arquivos. Pare para revisão depois da etapa 3 e de novo no fim. Publique cada etapa numa branch com preview da Vercel antes do merge.

1. **Tokens e fontes.** `design/tokens.css` global. Fontes no próprio app (Barlow Condensed 600/700/800 com itálico em 700 e 800; Inter; JetBrains Mono 500/600) via `next/font/local` ou `@fontsource`, sem Google Fonts em tempo de execução: o PWA precisa delas offline e a CSP só permite `font-src 'self'`. Tire os 5 temas de cor antigos.
2. **Tema.** Escuro (padrão), Claro e Sistema no Perfil, salvos no perfil e no localStorage. Aplique `data-theme` antes da primeira pintura com um script inline no `<head>` do `app/layout.tsx`. **Esse script precisa levar o nonce da CSP** (o mesmo do middleware), senão a política bloqueia quando `CSP_ENFORCE=true`.
3. **Base.** Componentes da tabela "Componentes" do SPEC numa pasta de UI, com `.lu-glass` e fallback sólido (`@supports not (backdrop-filter: blur())`). Depois, **Execução + Timer**, as telas mais usadas, ligadas à fila offline e ao timer por timestamp que já existem. Pare aqui.
4. **Resto das telas:** Início, Fila, Treino concluído + check-in, Progresso, Perfil, e o Coach como casca da sheet (conteúdo na fase 4). Navegação com 4 abas; o modo treino esconde a barra.
5. **Compatibilidade:** quem não ativou o modo programa continua com a ficha semanal. A ficha semanal ganha o visual novo, mas mantém o comportamento. O Início para esses usuários mostra o treino do dia da ficha no lugar do "Próximo na fila".
6. **PWA.** Ícones de `design/brand/` (192, 512, maskable 512, apple-touch-icon, favicon.svg), `theme_color` e `background_color` `#0A0A0B`. Suba a versão do service worker, mantendo a regra do lote 9 (HTML guardado junto com o cabeçalho CSP).
7. **Telas não desenhadas** (lista no fim do SPEC): construa no mesmo sistema e me liste para revisão.
8. **Verificação.** Compare cada tela em 390×844 com `design/screens/`, nos dois temas. Teste instalado no iPhone e no Android: vidro, fontes offline, alvos de 44 px, timer com a tela bloqueada e o app abrindo sem rede.
