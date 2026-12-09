# PunchUp: especificação de design (v1)

O PunchUp é o módulo de boxe do Loadup, para treinar sem equipamento (no máximo corda e um halter leve): shadowboxing em rounds, corda, circuito de core e condicionamento. Tem trilha de níveis com XP, feedback pós-treino e conquistas, e o boxe da academia também conta.

- **Referência visual:** `design/punchup/screens/PU_*.dc.html` (cada tela tem 390×844, com estilos inline e tokens em `:root`) e a página "PunchUp" do canvas no Claude.
- **Base:** o sistema do Loadup, descrito em `design/SPEC.md` e `design/tokens.css`. Este documento traz só o que muda ou é novo.
- **Valores de exemplo:** sessões, XP, notas do treinador e nomes de conquistas nas telas são exemplos. Os valores definitivos saem do documento de metodologia (ver "Ainda não desenhado").

## Princípios

1. **Ainda é o Loadup.** O fundo carvão, as fontes, os componentes, o vidro só no que flutua e as 4 abas continuam iguais. O que muda é o destaque, que passa de limão para carmim.
2. **Ler a 2 m.** Durante o round o celular fica no chão. A tela mostra o cronômetro gigante, a fase com o fundo inteiro na cor dela e o combo em texto enorme.
3. **Nada para tocar no round.** Só existe um botão grande, "Pausar · senti dor". O formulário de feedback aparece só no fim.
4. **Todo som tem equivalente visual.** Isso vale para o sino, os toques secos, os bipes, a troca de segmento e a voz dos combos.
5. **O boxe vem primeiro.** Uma sessão do PunchUp conta como dia de boxe no plano do Loadup.

## Tipografia e espaço

**Escala fixa de 8 tamanhos:**

| px | Uso |
|---|---|
| 200 | cronômetro do round e XP ganho |
| 56 | título de tela de evento (concluído, dor, explosão) |
| 48 | título de tela e do próximo treino |
| 28 | números e subtítulos |
| 20 | destaques curtos |
| 15 | texto |
| 13 | apoio |
| 11 | só o rótulo mono |

**Espaço em três níveis:**
- 12 px dentro do card.
- 20 px entre blocos.
- 32 px entre seções.

Telas com a barra de abas têm 140 px de folga no fim da rolagem e um fade do fundo sob a navegação.

**Destaque dentro do módulo:** `--lu-brand` e `--lu-brand-text` apontam para o carmim. Isso vale para a aba ativa da navegação, que fica carmim no Hub. As telas do Loadup com entrada para o módulo (Início e Fila) continuam no limão.

## Movimento e Spell UI

**Regra:** no máximo um efeito de destaque por tela. Com o movimento reduzido ligado no celular (`prefers-reduced-motion`), nenhum efeito roda, e o app precisa checar isso porque a biblioteca não checa.

| Tela | Efeito |
|---|---|
| Hub | Rich Button em "Começar treino" |
| Antes do treino | Flow Button em "Começar aquecimento" |
| Circuito e feedback | Animated Checkbox |
| Conquistas | Tilt Card nos cards desbloqueados |
| Primeiros passos | Text Marquee na faixa de golpes |
| Fim · XP | Light Rays só quando o usuário sobe de nível; fora disso, só a barra de XP preenchendo com uma transição curta |
| Round | nada decorativo: só a troca de cor de fase e a troca do combo |

## Marca

- **Nome:** PunchUp (load up → punch up: aumentar a intensidade).
- **Sublogo:** três caminhos, todos no mesmo paralelogramo do Loadup em carmim com o desenho em branco:
  - **A · Luva (recomendado):** luva de boxe com o punho marcado pelas três barras do Loadup subindo.
  - **B · Escada até a luva:** as barras do Loadup sobem e a terceira, a mais alta, vira a luva.
  - **C · Punho fechado:** as barras viram os dedos de um punho fechado.
- **Wordmark:** "PUNCH" + "UP" em Barlow Condensed 800 itálico caixa-alta, o mesmo tratamento do LOADUP. O "UP" vai em `--lu-box-text`.
- **Convivência com o Loadup:**
  - No Início, um card com borda carmim e o símbolo, dentro da tela limão do Loadup.
  - No topo do Hub, o botão de voltar mostra o símbolo do Loadup ("‹ Loadup").
  - Na Fila, um botão abaixo da rotação A–D, separado dela.

## Cor

Os tokens estão em `tokens-punchup.css`.

| Token | Escuro | Claro | Uso |
|---|---|---|---|
| `--lu-box` | #E0193F | #C8102E | preenchimento de ação principal, chips de combo, XP |
| `--lu-on-box` | #FFFFFF | #FFFFFF | texto sobre o carmim (4,8:1 / 5,9:1) |
| `--lu-box-text` | #FF5C7A | #A50E2A | texto e ícone de destaque sobre o fundo (6,7:1 / 6,9:1) |
| `--lu-box-muted` | #4A1220 | #F6D3DA | trilhos, segmentos feitos, fundo de chip |

- **Troca do destaque:** com `data-module="punchup"`, `--lu-brand` e `--lu-brand-text` passam a apontar para os tokens de boxe. A troca leva 280 ms ao entrar e o caminho inverso ao sair. As variáveis registradas com `@property` permitem a transição.
- **Conflito com `danger`:**
  - O carmim é frio, puxado para o rosa. O perigo (#FF5A4E) é quente, puxado para o laranja.
  - No módulo, perigo e erro sempre vêm com triângulo de alerta, contorno tracejado e verbo de perda ("Apagar", "Encerrar").
  - O carmim aparece só preenchido, em ações para seguir em frente.
- **Dor:** usa o âmbar de aviso (#FFB020) com triângulo, nunca vermelho.
- **Fases do round (fundo da tela inteira):**

  | Fase | Fundo e indicação |
  |---|---|
  | Trabalho | carvão |
  | Explosão | carmim chapado (a barra de segmentos usa carmim listrado) |
  | Descanso | gelo #7CC8FF com texto preto |
  | Últimos 10 s | borda carmim de 10 px na tela |
  | Pausado | superfície 2 |
  | Dor | fundo de aviso |

## Navegação e entradas

- **Sem aba nova:** as entradas ficam no card do Início ("Sem boxe hoje? Treine em casa") e no botão da Fila.
- **Hub:** tela empurrada, com "‹ Loadup" no topo e a barra de navegação de 4 abas mantida.
- **Modo treino:** Antes do treino → blocos → round → fim. Esconde a barra de navegação.

## Telas

| Tela | Arquivo | Pontos-chave |
|---|---|---|
| Entrada no Início | `PU_EntradaInicio` | O card do PunchUp fica abaixo do "Próximo na fila". As metas da semana aparecem lado a lado e separadas: Força 1/3 (limão) e Boxe 2/3 (carmim). |
| Entrada na Fila | `PU_EntradaFila` | Separador "Boxe" e botão com o sublogo. A nota explica que a sessão conta como dia de boxe e não empurra a fila A–D. |
| Hub ☀ | `PU_Hub`, `PU_HubClaro` | <ul><li>**Cabeçalho leve, sem caixa:** wordmark de 28 px, nível, sessão 5 de 7 e barra de XP fina.</li><li>**Destaque da tela, o card do próximo treino:** etiqueta inclinada "Próximo treino", título de 48 px, linha do tempo dos blocos (o shadow listrado como a explosão), nota do treinador e botão de largura total "Começar treino".</li><li>**Embaixo:** boxe na semana 2/3 com o atalho "+ Boxe na academia" e a última conquista.</li><li>**Configurações:** ícone de engrenagem.</li></ul> |
| Trilha | `PU_Trilha` | 6 a 8 sessões por nível. Estados: feita (check, "Repetir"), próxima (borda, "Começar"), bloqueada (cadeado), prova (troféu). O nível nunca desce sozinho. |
| Antes do treino ☀ | `PU_Antes`, `PU_AntesClaro` | <ul><li>linha do tempo em blocos proporcionais aos minutos, com a duração total</li><li>equipamento (Corda / Halter / Nada) que adapta a sessão</li><li>versão curta (~25 min)</li><li>glossário</li><li>aviso de dia de boxe</li><li>"Começar aquecimento"</li></ul> |
| Round · preparar | `PU_RoundPreparar` | Contagem de 5 s, instrução de posicionar o celular e indicação dos sons que virão. |
| Round · trabalho | `PU_RoundTrabalho` | "Round 3/6" + tema, cronômetro de 190 px, barra de segmentos com o marcador "agora", combo chamado em blocos de 88 px e aviso da voz. |
| Round · explosão | `PU_RoundExplosao` | Fundo carmim. Faixa "Troca de segmento · bipe duplo agudo" e "EXPLOSÃO" em 64 px. |
| Round · últimos 10 s | `PU_RoundUltimos10` | Borda carmim, tempo em `box-text` e chip "TAC · TAC" para os dois toques secos. |
| Round · descanso | `PU_RoundDescanso` | Fundo gelo e prévia do próximo round (tema + combos). Bipes em 3, 2, 1. |
| Round · pausado | `PU_RoundPausado` | Opções: Continuar, Senti dor (âmbar) e Encerrar (tracejado de perigo). |
| Round · dor | `PU_RoundDor` | "Pare agora", orientação para procurar um profissional se persistir e "Encerrar treino" ou "Foi só desconforto". O treino fica salvo e marcado com dor. |
| Troca de bloco | `PU_RoundTrocaBloco` | Bloco concluído, progresso da sessão, próximo bloco e início automático em 0:45. |
| Som suspenso | `PU_RoundSom` | Faixa âmbar grande "Som pausado pelo celular · toque para reativar". O tempo segue contando. |
| Bloco fora do round | `PU_Circuito` | "Volta 2/3", checklist grande, item com tempo (botão de 20 s), botão de vídeo de exemplo por exercício e "Concluir volta". |
| Editor de round | `PU_Editor` | <ul><li>modelos prontos: 2:30 + 0:30, 30 s × 6, Tabata 20/10, 3:00 livre</li><li>prévia</li><li>segmentos com tipo (Livre, Combo, Explosão), duração e intensidade 1–3</li><li>adicionar segmento</li><li>a que rounds se aplica e o descanso</li><li>quem editou por último (o treinador via Claude)</li></ul> |
| Fim · feedback | `PU_FimForm` | Resumo (duração, rounds, tempo de trabalho), caixa "Completei todos os rounds", fôlego, técnica e esforço (0–10) e campo livre. |
| Fim · XP | `PU_FimXP` | XP ganho, barra de nível com o ganho listrado (`aria-valuenow` = total depois do ganho), nova conquista com a medalha desbloqueada e aviso de dia de boxe. Light Rays só quando sobe de nível. |
| Registrar academia ☀ | `PU_Academia`, `PU_AcademiaClaro` | Duração, o que fez (Técnica, Manopla, Saco, Sparring, Condicionamento), "mais intenso que o normal?", "sentiu progresso?", notas, XP que vale e limite diário. |
| Primeiros passos | `PU_Onboarding` | 4 cards. Desenhado o 2 ("Os golpes têm número"), com a grade dos 6 golpes. |
| Glossário · golpes | `PU_Glossario` | Abas Golpes, Defesas e Exercícios. Guarda Destro/Canhoto (espelha os diagramas). Golpes de 1 a 6 com diagrama e explicação. Além do 6, quem define é o treinador. |
| Glossário · exercícios ☀ | `PU_GlossarioClaro` | Exercícios do circuito com o espaço reservado "Vídeo de exemplo" (abre o YouTube fora do app). |
| Conquistas | `PU_Conquistas` | Filtros (Sequência, Rounds, Níveis, Academia) e grade de cards: desbloqueadas em carmim inclinado, bloqueadas tracejadas com a meta escrita. Nomes de boxeadores, se usados, só como texto de homenagem, sem imagem nem semelhança. |
| Configurações | `PU_Config` | Voz dos combos, frequência (10/7/4 s), volume do sino, guarda, equipamento padrão, golpes além do 6 e rever os primeiros passos. Entra pelo Perfil. |

## Componentes novos

- **Cronômetro de round:** dígitos em Barlow Condensed 700 tabular, de 170 a 260 px. A cor e o fundo vêm da fase.
- **Barra de segmentos:**
  - livre: cinza `--lu-line-strong`;
  - combo: `box-muted` com contorno `box-text`;
  - explosão: carmim listrado;
  - descanso: gelo.
  - O marcador "agora" é uma barra de 3 px na cor do texto. Os tipos se distinguem pela forma, não só pela cor.
- **Chip de combo:** blocos numerados em carmim, ligados por um traço. Grande no round, pequeno em listas. As defesas entram por nome ("SLIP · 2").
- **Barra de XP:** carmim sobre `surface-2`. O ganho aparece listrado e só depois se funde à barra.
- **Card de nível:** mostra os estados atual, bloqueado e concluído.
- **Card de conquista:** desbloqueada com medalha carmim inclinada; bloqueada tracejada com cadeado.
- **Diagrama de golpe:**
  - silhueta original vista de cima: cabeça, ombros e as duas luvas;
  - seta cheia para golpes retos e curvos;
  - seta tracejada com círculo para uppercut;
  - na guarda canhota, o desenho é espelhado.

## Motor do round (para o front)

- **Tempo:** calculado pela hora de fim de cada segmento (`endAt`), nunca por contagem, como no protótipo `Boxe_em_casa.html`. Ao voltar ao app, a contagem recupera o atraso e toca só o último aviso.
- **Tela acesa:** usar a Wake Lock API e mostrar a indicação "Tela acesa" discreta no topo.
- **Áudio:** Web Audio. O celular suspende o áudio quando o app sai de cena. Para reativar, criar um contexto novo dentro de um toque. Enquanto o som não volta, mostrar a faixa de som suspenso.
- **Sons e equivalentes visuais:**

  | Momento | Som | Equivalente visual |
  |---|---|---|
  | Início do round | sino | troca para a fase de trabalho |
  | Fim do round | 3 sinos | fundo gelo do descanso |
  | 10 s finais | dois toques secos | chip "TAC · TAC" + borda |
  | Contagem do descanso | bipes em 3, 2, 1 | números grandes |
  | Troca de segmento | bipe duplo agudo | faixa "Troca de segmento" + mudança de fundo |
  | Combo chamado | voz (opcional) | chip de combo + "Voz chama o próximo em N s" |

- **Modelo de dados sugerido:**
  - `Session { level, order, isTest, title, blocks[] }`
  - `Block { kind: warmup|rope|shadow|circuit|cooldown, rounds?, roundTemplateId?, items? }`
  - `RoundTemplate { segments: [{ type: free|combo|burst|rest, durationSec, intensity: 1..3, combos?: string[] }], restBetweenRoundsSec }`
  - `Feedback { completedAll, breath, technique, effort, note }`
  - `GymBoxing { durationMin, activities[], moreIntense, progress, notes }`
  - `CoachNote { text, author: 'coach', via: 'claude', createdAt }`
- **MCP (para o treinador via Claude):**
  - leitura: `list_punchup_sessions`, `get_punchup_session`, `get_punchup_history`;
  - escrita: `upsert_round_template`, `update_punchup_session`, `set_coach_note`.

  As ferramentas que apagam pedem confirmação (`destructiveHint`).
- **Regras do Loadup:**
  - A sessão conta como dia de boxe: alimenta a nota de boxe e os avisos de intervalo com a musculação.
  - Não há limite de um treino por dia no módulo.
  - O aquecimento é sempre o primeiro bloco.
  - O botão de dor interrompe o treino e mostra a orientação.

## Ainda não desenhado

- Aba Defesas do glossário (mesmo padrão dos golpes).
- Cards 1, 3 e 4 dos primeiros passos.
- Intermediário e Avançado abertos na trilha.
- Antes do treino com a versão curta ligada.
- Nota do treinador em tela cheia.
- Estados vazios (primeira vez no Hub, nenhuma conquista).
- Sem internet durante o round.
- Configuração dos golpes além do 6.
- Versão clara das telas sem ☀.
- Ícone do app e notificações do PunchUp.
- Documento de metodologia do módulo, com as fontes do brief: manuais da AIBA/IBA, England Boxing (Coaching Handbook), Boxing Canada (Physical Preparation Manual), USA Boxing (Grassroots Manual) e a literatura de time-motion do boxe amador. É ele que fixa sessões, XP, limites e progressão por nível.
