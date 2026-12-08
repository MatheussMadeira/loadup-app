# Loadup — especificação do redesign (v1)

Referência visual: as telas em `design/screens/*.dc.html` (cada arquivo é uma tela 390×844, com estilos inline: leia os valores direto dali) e o canvas original no Claude.
Os valores de exemplo nas telas (cargas, notas, contagens) são fictícios: tudo vem da API.

## Princípios

1. **Leitura em 1 segundo.** Número grande, rótulo pequeno, uma ação principal por tela.
2. **O boxe vem primeiro.** Ciclo, RIR e notas de boxe aparecem antes de recordes e social.
3. **Vidro só no que flutua.** Barra de navegação, sheets, timer e Coach. Cards e inputs são sólidos.
4. **Movimento só em conquistas.** Durante a série, só transições de 160 ms. Animações do Spell UI só na tela de treino concluído.
5. **Português, curto.** Verbos no imperativo nos botões ("Iniciar treino B", "Concluir série 3").

## Navegação

- 4 abas na barra de vidro flutuante: **Início · Fila · Progresso · Perfil**. A antiga aba "Treinar" sai: o treino começa pelo Início ou pela Fila.
- **Modo treino** (Execução, Timer, Coach, Concluído) esconde a barra de navegação.
- A barra fica a 24 px do fundo, 16 px das laterais, 68 px de altura. O conteúdo rola por baixo dela (padding-bottom ≥ 110 px).

## Componentes

| Componente | Especificação |
|---|---|
| Botão principal | 56 px, raio 14, fundo `brand`, texto `on-brand`, fonte display 800 itálico 22 px caixa-alta. Um por tela. |
| Botão secundário | 48 px, contorno `line-strong`, texto `text`, Inter 600 15 px. |
| Botão destrutivo | 48 px, fundo `danger-bg`, borda `danger-line`, texto `danger-text`. Sempre pede confirmação. |
| Botão de ícone | 44×44, redondo, `surface` + borda `line`. Sempre com `aria-label`. |
| Chip de tipo de série | 28–32 px, raio 8, mono 12 px 600 caixa-alta. **Aquecimento**: contorno `data`. **Adaptação**: fundo `line`. **Trabalho**: fundo `brand`. **Drop set**: contorno `brand` + seta para baixo. **Até a falha**: contorno tracejado `text`. A forma diferencia, não só a cor. |
| Stepper | Card `surface-2` raio 14; rótulo mono 12 px; valor display 700 48 px tabular; botões − (contorno) e + (preenchido) de 44 px. Passo vem do exercício (2 kg halter, 2,5 kg barra, 1 rep, 5 m). |
| Entrada por medida | Escolhida pelo `measureType` do exercício: **carga+reps** (2 steppers), **peso corporal+reps** (reps + carga extra opcional), **tempo** (valor + botão Iniciar contagem, com marcadores por direção no isométrico de pescoço), **distância** (stepper em m + carga por mão), **por lado** (dois campos ESQ/DIR; a série só fecha com os dois), **voltas** (Volta N/total + chips dos exercícios do circuito). |
| Seletor de RIR | Segmentado 0 · 1 · 2 · 3 · 4+, botões de 44–48 px, selecionado em `brand`. Pré-selecionado com o RIR alvo da semana. `role="radiogroup"`. |
| Linha de série | Grade: nº · tipo · carga×reps · RIR · status. Atual: borda `brand` 1,5 px. Feitas: check `brand`. Futuras: `text-3`. |
| Faixa do ciclo | 4 segmentos de 8 px: feitas `brand-muted`, atual `brand`, futuras `line`, deload listrado. |
| Status de sincronização | Pílula 32–36 px: **Salvo** (check), **Sem internet · N séries na fila** (`warn`), **Sincronizando N séries** (`data`), **Falhou · toque para tentar de novo** (`danger`, clicável). Sempre visível no topo da Execução. |
| Sheet de vidro | Raio 32 no topo, alça 40×5, `--lu-glass-bg` (Timer) ou `--lu-glass-bg-strong` (Coach). Fecha arrastando para baixo e com botão. |
| Card de confirmação da IA | Borda `brand` 1,5 px, rótulo mono "ALTERAR O TREINO DE HOJE?", antes → depois, botões Manter / Trocar. Nada é escrito sem o toque em Trocar. |

## Telas

### Início (`Home.dc.html`, claro: `HomeClaro.dc.html`)
- **Dados:** próximo da fila (`getNextInQueue`), ciclo atual (`getCurrentCycle`), resumo da semana (`getWeekSummary`), última sessão + check-in.
- **Blocos:** cabeçalho (símbolo, data, "Olá, nome", sino) → ciclo (semana N de 4, RIR alvo, dias até o deload) → card "Próximo na fila" (letra, nome, nº de exercícios, duração estimada, 3 primeiros exercícios, "Ver os outros N", botão Iniciar) → Semana (N/meta) + Fila (A B C D com estados) → última sessão com notas de boxe e sono.
- **Estados:** sem histórico (card de boas-vindas que leva a montar a fila); treino em andamento (o card vira "Continuar treino B · série 3 de 4 no exercício 3"); próximo bloqueado (mostra o motivo e oferece o próximo liberado ou o D).
- O sino só ganha ponto quando há novidade. Sem contador de sequência de dias.

### Fila (`Fila.dc.html`)
- Lista ordenada A → B → C → D. Estados: **feito** (opaco 70%, check), **próximo** (borda `brand`, botão Iniciar), **bloqueado** (cadeado + motivo em `warn`, ex.: "Liberado quinta · 48 h depois do A"), **opcional** (tracejado).
- Card "Regras do encaixe com o boxe" com as regras do plano.
- "Editar" abre a edição dos treinos (tela ainda não desenhada: seguir o sistema).

### Execução (`Execucao.dc.html`)
- Topo: voltar, "TREINO B · 3/8", status de sincronização. Barra de progresso com um segmento por exercício.
- Chip "TRABALHO · SÉRIE 3 DE 4", nome do exercício (display 44 px, até 3 linhas), alvo em mono ("ALVO 5–6 · RIR 2 · DESCANSO 2–3 MIN"), referência "Última vez: 24 kg × 6 · subir para 26" (sugestão vem da progressão).
- Lista de séries, entrada por medida, seletor de RIR.
- Rodapé fixo: botão do Coach (vidro, 56 px) + "Concluir série N".
- Concluir série: grava localmente primeiro (fila offline da Fase 1), abre o Timer.
- Pular / reordenar / trocar exercício: menu do botão voltar ou gesto (não desenhado).

### Timer de descanso (`Timer.dc.html`)
- Sheet de vidro sobre a Execução. Anel com o tempo restante, "termina às HH:MM" (cálculo por timestamp de fim, nunca por contagem).
- −15 s / +15 s, card da próxima série, "Começar agora", aviso "Aviso no fim, mesmo com a tela bloqueada".
- Descanso padrão pela categoria do exercício: força 2–3 min (usar 150 s), resto 60–90 s (usar 75 s); o valor do plano vence.

### Coach IA (`ChatIA.dc.html`)
- Sheet de vidro aberta pelo botão na Execução. Cabeçalho: "COACH", contexto (treino · exercício · uso "12/20 HOJE"), fechar.
- Mensagens: usuário à direita (`line`), Coach à esquerda (`surface` + borda), indicador de ferramenta lida ("leu seu histórico de 14 dias"), alerta de dor em `warn`.
- Ações de escrita só pelo card de confirmação. Sugestões rápidas em pílulas. Campo de texto sólido + enviar.
- Estados: respondendo (streaming, spinner pequeno), limite do Groq atingido ("Limite de perguntas por agora, tente em alguns minutos"), limite diário do app, offline (campo desativado com aviso).

### Treino concluído + check-in (`Concluido.dc.html`)
- Título "TREINO B CONCLUÍDO", 3 números (duração, séries de trabalho, RIR médio), card de recorde novo (se houver), formulário "Como foi?" com 3 sliders 0–10 (esforço, sono, último boxe), nota da regra de corte, "Finalizar treino".
- **Único lugar com Spell UI:** Animated Gradient no fundo, Shimmer Text em "NOVO RECORDE", Blur Reveal no número do recorde, Rich Button em "Finalizar treino", Animated Checkbox na confirmação do check-in. Respeitar `prefers-reduced-motion`.
- Se a regra disparar (duas notas de boxe ≤ 5 seguidas), mostrar a sugestão de corte antes de fechar.

### Progresso (`Progresso.dc.html`)
- Pílulas de exercício (principais primeiro). Card "Melhor série de trabalho" com alternância Carga / e1RM, valor atual, ganho desde o ciclo 1, gráfico de linha por sessão com faixas de deload e rótulos de ciclo.
- Só séries de trabalho (e até a falha) entram. Aquecimento e adaptação ficam fora.
- "Séries na semana" por grupo muscular, com a faixa da meta 10–12 tracejada; abaixo da meta em `data`.
- O calendário de histórico do app antigo entra aqui, abaixo dos cards (não desenhado).

### Perfil (`Perfil.dc.html`)
- Avatar com iniciais, nome, "N sessões · desde mês".
- **Aparência:** Escuro (padrão) · Claro · Sistema. Salva no perfil e no localStorage; aplicada antes da primeira pintura.
- Treino: Ciclo e periodização, Unidades e incrementos, Coach IA (uso do dia).
- Social e integrações: Amigos (pílula com pedidos pendentes), Conectar ao Claude (MCP: passo a passo da Fase 3), Histórico de versões.
- Sair da conta (destrutivo, com confirmação).
- Os 5 temas de cor antigos saem.

## Ainda não desenhado (construir no sistema e me mostrar)
Login e primeiro acesso · edição da fila e dos treinos · troca de exercício · visão do treino antes de começar · menu de pausa/pular · amigos e notificações · calendário de histórico · estados vazios, de carregamento e de erro em todas as telas.

## Acessibilidade
- Contraste mínimo 4,5:1 para texto (os tokens já passam nos dois temas). No claro, destaque em texto usa `brand-text` (Oliva), nunca o limão.
- Alvos de toque ≥ 44 px. Botões reais (`<button>`, `<a>`), `aria-label` em botões só de ícone, `aria-current` na aba ativa, `role="radiogroup"` no RIR e no tema.
