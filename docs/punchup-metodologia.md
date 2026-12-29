# PunchUp: metodologia, progressão e conteúdo

> Etapa P0 do [BRIEF-PUNCHUP.md](../BRIEF-PUNCHUP.md). Este documento fixa a
> estrutura das sessões, os formatos de round, a progressão por nível, as
> regras de recuperação e o sistema de XP. O conteúdo das sessões está como
> dados em [`backend/src/punchup/content/`](../backend/src/punchup/content/),
> e os números das tabelas abaixo saem desses dados (teste
> `backend/test/punchup-content.spec.ts`).
>
> **Para revisar com o treinador.** O PunchUp complementa o boxe na academia:
> ele não substitui o treino com treinador, sparring ou manopla.

## 1. Fontes e o que cada uma sustenta

Cada fonte vem com link. Onde só consegui ler o resumo, o índice ou uma citação de terceiros, a linha diz isso.

| # | Fonte | O que usamos |
|---|---|---|
| F1 | IBA, *Technical & Competition Rules* (2026), regra 3, "Duration and Number of Rounds": [PDF](https://www.iba.sport/wp-content/uploads/2026/06/20260415-IBA-Technical-Competition-Rules.pdf) | Referência do formato de competição. Só consegui ler o índice. O número 3 × 3 min com 1 min de descanso, para elite e youth, vem da regra amadora de Ontário, que segue o mesmo padrão: [Ontario, Amateur combative sport rules: boxing, parte IV](https://www.ontario.ca/document/amateur-combative-sport-rules-boxing/part-iv-competition-requirements). |
| F2 | AIBA, *Coach Regulations Manual*: [PDF](https://www.iba.sport/wp-content/uploads/2018/07/AIBA-Coach-Regulations-Manual_WEB.pdf) | Referência geral de formação de treinadores da federação internacional. Não foi lido por inteiro. |
| F3 | England Boxing, *Coaching Handbook Part 1*: [PDF](https://www.englandboxing.org/wp-content/uploads/2022/03/EB_Boxing-Coaching-Handbook-Part-1_v8-002.pdf) | O índice cobre aquecimento e desaquecimento, técnica e circuitos, e o shadowboxing aparece entre os pilares do treino. Li só o índice e os resumos. |
| F4 | England Boxing, modelo de plano de sessão: [PDF](https://englandboxing.org/wp-content/uploads/2019/06/T7-Sample-Session-Plan.pdf) | Estrutura aquecimento (com tempo) → atividades principais em ordem → desaquecimento. |
| F5 | England Boxing, *Club Boxing Matrix* 2020: [PDF](https://www.englandboxing.org/wp-content/uploads/2020/01/2020-Club-Boxing-Matrix-FINAL.pdf) | Categorias de base lutam rounds mais curtos (1 a 2 min). Isso sustenta o round de 2 min do Iniciante. |
| F6 | England Boxing, drills de shadowboxing (2020): [artigo](https://www.englandboxing.org/news_articles/shadow-boxing-drills-with-mick-driscoll/) | Shadow com foco em distância, posição, forma, ritmo e equilíbrio. Base dos temas de round. |
| F7 | Boxing Canada, *Physical Preparation Manual* (2016): [PDF](https://www.fqbo.qc.ca/modules/publications/Boxing%20Physical%20Prep%20Manual%20-%20June%2015,%202016.pdf) | Capacidades físicas do boxe (velocidade, resistência). Li só o índice. |
| F8 | Boxing Canada, *LTAD* (modelo de Balyi): [PDF](https://boxingontario.com/wp-content/uploads/Boxing-Canada-LTAD.pdf) | Progressão por estágios: o que treinar e quando, do básico ao avançado. Base dos três níveis. |
| F9 | USA Boxing, manual 2022: [PDF](https://archive.teamusa.com/-/media/usa_boxing/2020-refresh/2022---jan/usa%20boxing%20manual%202022.pdf) | Referência de regras e formação nos EUA. **Não achei** a numeração dos golpes no texto da USA Boxing. A numeração 1–6 usada aqui é a mais comum nas academias, e quem confirma é o treinador. |
| F10 | Davis et al. (2018), atividade do boxe amador masculino de elite depois das regras de 2013: [resumo](https://read.qxmd.com/read/30480653/the-activity-profile-of-elite-male-amateur-boxing-after-the-2013-rule-changes) | ~1,55 ações por segundo: ~21 golpes, ~3,6 defesas e ~56 movimentos de quadril por minuto, em 3 × 3 min. |
| F11 | Davis et al., *Amateur boxing: activity profile of winners and losers*: [PDF](https://www.researchgate.net/profile/Philip-Davis-4/publication/234097867_Amateur_Boxing_Activity_Profile_of_Winners_and_Losers/links/00b7d5297287230f0d000000/Amateur-Boxing-Activity-Profile-of-Winners-and-Losers.pdf) | Novatos em 3 × 2 min: perfil de atividade e diferenças entre quem vence e quem perde. Usado no conceito, sem números. |
| F12 | Martusciello et al. (2025), finais do Mundial feminino de 2023: [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC12197034/) | Relação atividade:interrupção de 6,6:1 dentro do round (sem contar o intervalo). O round efetivo é intermitente. |
| F13 | Slimani et al. (2017), revisão sobre o boxe amador masculino: [PubMed](https://www.pubmed.gov/28081033/) | Esforço intermitente de alta intensidade. Frequência cardíaca e VO₂ mais altos no 3º round, e lactato alto já depois do 1º round em novatos. Li só o resumo. |
| F14 | Respostas cardiorrespiratórias a uma luta simulada de 3 × 3 min (2018): [PMC](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC6315673/) | Pico de FC de pelo menos 90% da máxima em todos os rounds: o formato é muito exigente. |
| F15 | Luta simulada em boxeadores olímpicos: [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC3871409) | A FC fica a maior parte do tempo acima do segundo limiar ventilatório. |
| F16 | Ruddock et al. (2021), *High-intensity conditioning for combat athletes*: [MDPI](https://mdpi.com/2076-3417/11/22/10658) | Perfil de alta intensidade do boxe em 1:1 a 1:3 (esforço:pausa). O condicionamento deve imitar essa estrutura intermitente. |
| F17 | Franchini (2020), prescrição de HIIT para esportes de combate: [registro](https://www.iat.uni-leipzig.de/datenbanken/iks/dbv/Record/4062480) | A relação esforço:pausa é a variável principal do HIIT e deve ser individualizada. Li só a citação. |
| F18 | Revisão sistemática com meta-análise sobre HIIT em esportes de combate (2020): [PubMed](https://pubmed.ncbi.nlm.nih.gov/31904713/) | O HIIT mantém e melhora a aptidão física de atletas de combate. |
| F19 | Estudo com boxeadores profissionais (aquecimento padronizado): [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC10858063) | 3 rounds de 3 min de shadow com 1 min de descanso como aquecimento padrão antes da sessão. |
| F20 | Plano do dono e do treinador: [`Boxe_em_casa.html`](../Boxe_em_casa.html) | Base do Intermediário 1 (sem mudanças), da versão leve, da regra de progressão e dos sinais de alerta. |
| F21 | Numeração dos golpes em sites de academia: [FightCamp, *The Punch Number System 1–6*](https://blog.joinfightcamp.com/training/the-punch-number-system-1-6-explained/), [Straight2Boxing, *Punch Numbering System*](https://straight2boxing.com/2018/01/17/punch-numbering-system-in-boxing), [FightCamp, combos de 3 golpes](https://blog.joinfightcamp.com/training/boxing-101-3-punch-combos/) | 1 jab, 2 direto, 3 e 4 cruzados, 5 e 6 uppercuts (ímpar = mão da frente) e o "b" para golpe no corpo (Straight2Boxing). Combos de 2 e 3 golpes como base do Iniciante. São blogs de academia, não federação: o treinador confirma. |
| F22 | Jeffreys, *Warm-up revisited: the RAMP method of optimizing performance preparation*: [registro, Univ. de South Wales](https://pure.southwales.ac.uk/en/publications/warm-up-revisited-the-ramp-method-of-optimizing-performance-prepa/); resumo das fases em [Science for Sport](https://www.scienceforsport.com/warm-ups/) | Aquecimento em fases: elevar (corda), ativar e mobilizar (lista de mobilidade), potencializar (shadow leve). Li só o registro e resumos; o ano aparece como 2006 ou 2007 conforme a fonte. |
| F23 | Drills de footwork: [Boxing News, *Three essential footwork drills for boxing*](https://boxingnewsonline.net/features/three-essential-footwork-drills-for-boxing/), [ExpertBoxing, *Basic boxing footwork drills*](https://expertboxing.com/basic-boxing-footwork-drills); o manual da England Boxing (F3) lista base, guarda e footwork entre os fundamentos | Entrar e sair, passo lateral sem cruzar os pés, pivô, ângulos e corte de ringue como drills com nome. |
| F24 | Esquiva e contra-ataque: [ExpertBoxing, *How to slip punches*](https://expertboxing.com/how-to-slip-punches), [Dynamic Striking, *Slip and rip* com Teddy Atlas](https://dynamicstriking.com/blogs/news/slip-and-rip-with-teddy-atlas), [Wikipedia, *Counterpunch*](https://en.wikipedia.org/wiki/Counterpunch_(boxing)) | Cada defesa termina em golpe: esquiva por fora e direto ou cruzado, esquiva por dentro e resposta curta, pêndulo e cruzado, abaixar e golpe no corpo; esquivar a cabeça e bloquear o corpo. |
| F26 | **Treinador** (orientações enviadas pelo dono em 2026-12-09) | Rounds Potência de tronco e Sombra com peso, footwork (pivô entrando e saindo, passo lateral, "macaco", passo em L, Z-step), combos prioritários por nível, fintas e os princípios da seção 13. Tudo que vem dele tem a fonte "treinador" no conteúdo e peso maior no sorteio. |
| F25 | Tempo de reação em boxeadores: [PubMed 25385452, *What boxing-related stimuli reveal about response behaviour*](https://pubmed.ncbi.nlm.nih.gov/25385452/); revisão de tempo de reação em esportes de combate ([PMC, *Scientific Reports*](https://www.nature.com/articles/s41598-024-53652-6.pdf)) | Mais experiência = resposta mais rápida, e a mão dominante reage antes. Sustenta a cadência mais lenta no Iniciante e mais rápida no Avançado. Os números de cadência (2–5 s) são decisão de produto. Li só os resumos. |

**O que as fontes não fixam e decidimos aqui:** número exato de rounds por nível, XP, limites e conquistas. São escolhas de produto, coerentes com as fontes, e o treinador pode mudar.

## 2. Princípios

1. **O boxe da academia vem primeiro.** Uma sessão do PunchUp conta como dia de boxe no Loadup. Se a velocidade ou o footwork caírem no boxe da academia, reduza o PunchUp primeiro (F20).
2. **Imitar o round real.** O boxe amador é intermitente e de alta intensidade, com rounds de 3 min e 1 min de descanso (F1, F10, F12–F15). Os rounds do PunchUp têm esse formato, e as explosões imitam as trocas de golpes.
3. **Técnica antes de volume.** Combos curtos no começo, longos no fim, sempre terminando fora da linha (F6, F20).
4. **Uma mudança por vez.** Dentro do nível, só uma das duas mudanças por vez: +1 round de shadow ou −15 s de descanso (F20).
5. **Dor para tudo.** O botão "Senti dor" interrompe o treino e orienta a procurar um profissional se a dor persistir.

## 3. Estrutura da sessão

O aquecimento é sempre o primeiro bloco (F3, F4, F19).

| Bloco | O que é | Iniciante | Intermediário | Avançado |
|---|---|---|---|---|
| 1. Aquecimento | corda leve, mobilidade, shadow leve | 8 min | 8 min | 10 min (+ footwork) |
| 2. Corda | rounds com o sino | 3 × 2:00 / 1:00 | 4 × 3:00 / 1:00 (o 4º intervalado 20/10) | 3 × 3:00 / 0:45 (o 3º intervalado ou Tabata) |
| 3. Shadowboxing | rounds temáticos com combos chamados | 4–5 × 2:00 | 6–8 × 3:00 | 8–9 × 3:00 com explosões |
| 4. Circuito | core e condicionamento, fora do round | 2 voltas | 3 voltas | 3 voltas, 45 s entre voltas |
| 5. Desaquecimento | shadow bem leve, alongamento, respiração | 5 min | 5 min | 5 min |

**Versão curta (~25 min):**
- aquecimento curto de 5 min;
- 1 ou 2 rounds de corda;
- 4 rounds de shadow escolhidos;
- sem circuito;
- desaquecimento de 3 min.

Todas as sessões ficam entre 25 e 28 min nessa versão.

> **Para o treinador:** o plano Boxe em casa descreve a versão leve como "25 min: aquecimento, 2 rounds de corda e 4 rounds de shadow". Somando os tempos (8 + 7 + 15 + 5), dá cerca de 35 min. Para chegar perto dos 25, a versão curta do Intermediário usa aquecimento de 5 min, **1 round de corda** e desaquecimento de 3 min, e mantém os 4 rounds de shadow (temas 1, 2, 4 e 5): cerca de 28 min. Se preferir 2 rounds de corda, ela passa a ~32 min.

**Equipamento** (chips Corda / Halter / Nada):
- **Sem corda:** os rounds de corda viram "corda imaginária" (o mesmo ritmo, sem a corda), e o duplo vira joelho alto rápido.
- **Com halter:** alguns itens do circuito trocam por versões com carga:
  - agachamento → goblet;
  - russian twist com halter;
  - afundo com halter;
  - prancha com toque → remada renegada.
- **Halter só no round Sombra com peso, por orientação do treinador (P5):** fora desse round, nada de carga nas mãos durante os socos (sobrecarrega ombro e cotovelo). No Sombra com peso: halter leve (0,5 a 2 kg), golpes curtos e separados, sem estalar o cotovelo no fim do golpe e guarda sempre alta (F26). Sem halter, o mesmo round sem peso.

## 4. Formatos de round

Os modelos estão em `round-templates.ts`. Segmentos: **livre**, **combo** (a voz chama), **explosão** e **descanso**, com intensidade de 1 a 3.

| Modelo | Formato | Onde |
|---|---|---|
| 2:00 livre / com combos | 30 s livre + 90 s de combos, 1:00 de descanso (0:45 a partir da sessão 5) | Iniciante |
| 2:00 com 20 s finais | 1:40 de combos + 20 s de explosão | Iniciante, sessão 6 e prova |
| 3:00 com combos | 30 s livre + 2:30 de combos, 1:00 ou 0:45 | Intermediário |
| **2:30 + 0:30 explosão** (pronto) | 2:30 de volume + 30 s de retos rápidos | round 6 do plano; todos os rounds do Avançado 1 |
| 3:00 com 3 explosões de 10 s | explosões aos 0:50, 1:50 e 2:50 | Avançado 2–prova |
| **30 s × 6** (pronto) | 30 s forte / 30 s leve × 6 | fim do shadow no Avançado 4 |
| **Tabata 20/10** (pronto) | 8 × (20 s máximo + 10 s parado) = 4 min | corda do Avançado 4 em diante |
| **3:00 livre** (pronto) | 3 min sem combos | disponível no editor |
| Corda 2:00 / 3:00 / intervalada 20/10 | sino de round | bloco de corda |

## 5. Progressão por nível

O nível cresce em três frentes (F8): **duração do round** (2 → 3 min), **número de rounds** (4 → 9) e **densidade** (mais tempo de explosão dentro do round e descanso menor).

| | Iniciante | Intermediário | Avançado |
|---|---|---|---|
| Round de shadow | 2:00 | 3:00 | 3:00 |
| Rounds de shadow | 4 → 5 | 6 → 8 | 8 → 9 (+ sprint 30 × 6) |
| Descanso | 1:00 → 0:45 | 1:00 → 0:45 | 1:00 → 0:45 |
| Explosão por round | só no último round (20 s) | só no round de pressão (30 s) | 30 s em todo round, depois 3 × 10 s |
| Combos | 1 a 4 golpes; bloqueio, slip, passo lateral, roll | 3 a 6 golpes, corpo e cabeça, ângulos, contra-ataque | 4 a 6 golpes com defesa e saída, curta distância, fintas |
| Duração da sessão completa | 41–44 min | 65–73 min | 72–80 min |

**Dentro do nível**, uma mudança por vez:

| Nível | Passos |
|---|---|
| Iniciante | S1–S2: 4 rounds com 1:00 → S3–S4: 5 rounds → S5–S6: descanso de 0:45 → prova |
| Intermediário | S1–S3: 6 rounds com 1:00 (S1 = Boxe em casa) → S4–S5: 7 rounds → S6: descanso de 0:45 → S7: 8 rounds → prova (8 × 3:00 / 0:45) |
| Avançado | S1–S3: 8 rounds, a densidade sobe (explosão final → 3 explosões) → S4: + Tabata, com o sprint como 8º round → S5: pressão → S6: descanso de 0:45 → S7: ensaio → prova (9 × 3:00 / 0:45). **No máximo 8 rounds nas sessões normais (~70 min); 9 só na prova.** |

O plano diz "a cada 2 semanas". No app, a sessão seguinte da trilha só aparece depois de completar a atual. Com 2 a 3 sessões por semana, cada passo leva mais ou menos o mesmo tempo.

## 6. Recuperação e encaixe na semana

**O PunchUp substitui um boxe de academia perdido, não entra a mais.** A meta é a mesma semana de boxe de sempre (3 dias); o PunchUp cobre o dia em que a academia não deu.

Valem as regras do Loadup, porque o PunchUp conta como boxe (F20):
- **Musculação:** nunca antes no mesmo dia, ou com 6 h ou mais de intervalo.
- **Quando evitar:** na véspera do treino A (perna pesada) e no dia seguinte a um boxe pesado.
- **Sem limite técnico** de sessões por dia no módulo (SPEC). O Hub sugere 24 h entre duas sessões completas; no mesmo dia, só a versão curta.
- **Deload do Loadup** (semana 4 do ciclo): o Hub sugere a versão curta.
- **Meta semanal de boxe:** 3, separada da meta de força. Conta boxe na academia e sessões do PunchUp (um dia com os dois conta uma vez).

### Avisos no app

Nenhum aviso trava. Quando algum se aplica, o "Antes do treino" mostra o aviso e sugere a versão curta.

| Aviso | Quando |
|---|---|
| Mais de 4 dias de boxe na semana | O dia de hoje seria o 5º dia de boxe da semana (seg–dom), somando academia e PunchUp. |
| Véspera de perna pesada | Sessão do **Avançado** (completa ou curta) ou do **Intermediário completo**, e o próximo treino de musculação é de perna pesada. No modo programa, é o próximo treino da fila (não há dia fixo); na ficha semanal, o treino de amanhã. "Perna pesada" = os treinos marcados nas configurações do PunchUp; sem marcação, os que têm exercício principal de perna ou glúteo. |
| Duas sessões no mesmo dia | Já houve uma sessão do PunchUp hoje. A segunda, só na versão curta. |

## 7. Quando reduzir

| Sinal | O que fazer |
|---|---|
| Dor ou suspeita de lesão | Parar na hora ("Senti dor"). O treino fica salvo e marcado com dor. Procure um profissional se persistir. |
| Velocidade ou footwork caíram no boxe da academia | Reduzir o PunchUp primeiro (F20): versão curta ou pular a sessão. |
| Duas notas de boxe ≤ 5 seguidas (regra do Loadup) | Cortar primeiro o circuito do PunchUp, como o circuito do treino C. Depois, a versão curta. |
| Não completou todos os rounds 2 vezes seguidas na mesma sessão | Repetir a sessão, e o Hub sugere a versão curta. O nível **nunca desce sozinho**. |
| Fôlego ou técnica ≤ 4 no feedback | Repetir a sessão antes de avançar. |
| Panturrilha cansada (agachamento no mesmo dia) | Corda com 1 round a menos (F20). |
| Semana pesada | O circuito é a primeira coisa a cortar (F20). |

## 8. Sistema de progressão (XP, níveis e conquistas)

As regras estão em `backend/src/punchup/content/progression.ts`.

### XP por sessão

`XP = base do nível × fator + 2 × minutos de trabalho`

| | Iniciante | Intermediário | Avançado |
|---|---|---|---|
| Base (sessão completa) | 80 | 100 | 120 |
| XP típico de uma sessão completa | ~114–118 | ~172–190 | ~202–212 |

- **Fator:** 1 na sessão completa, 0,6 na versão curta e 0,5 quando encerrou o treino antes do fim (inclui parar por dor: não há punição, só ganha menos).
- **Round pulado:** no descanso dá para pular o próximo round ou ir direto ao próximo bloco; no menu de pausa, pular o round atual (com "Desfazer" por alguns segundos). Round pulado só deixa de somar o trabalho dele (2 XP/min); a sessão não cai para 0,5. Conta como "não completou todos os rounds"; a sessão marca como feita na trilha se a pessoa fez pelo menos 75% dos rounds (corda + shadow) e não encerrou antes do fim (abaixo disso, não marca, mas o XP entra normalmente). Na prova, pulou, reprovou (o app avisa antes). Os rounds pulados ficam registrados (corda/shadow e número) para o Coach e o treinador verem o padrão.
- **Minutos de trabalho:** tempo nos segmentos de round (corda e shadow) e nos itens do circuito. Descansos, aquecimento e desaquecimento não contam. O motor do round mede o tempo de verdade.
- **Prova aprovada:** +100 XP.

### XP do boxe na academia

| Registro | XP |
|---|---|
| Toque em "Fiz boxe hoje" (sem detalhes) | 30 |
| Com duração | 1 XP por minuto (mínimo 30, até 120 min) |
| "Mais intenso que o normal" | +15 |
| **Limite diário** (somando registros do dia) | **120 XP** |

O formulário completa o mesmo registro do toque rápido (a mesma Activity de boxe), sem duplicar.

### Subida de nível

A **prova fica liberada** quando as três condições valem:
1. todas as sessões do nível foram concluídas ao menos uma vez com "Completei todos os rounds";
2. o XP do nível atingiu a meta: **Iniciante 700, Intermediário 1.200, Avançado 1.500** (fazer cada sessão uma vez dá ~95–105% da meta, e a academia ou uma repetição completam);
3. a média de fôlego e técnica nas últimas 3 sessões é 6 ou mais.

**Aprovação na prova:** completar todos os rounds, sem dor, técnica 6 ou mais e fôlego 5 ou mais. Quem reprova repete quando quiser, sem penalidade.

O nível nunca desce sozinho. Depois do Avançado, a trilha fica livre para repetir, e o XP continua contando para as conquistas.

### Conquistas

Nomes próprios do app. Boxeadores aparecem só como texto de homenagem, sem imagem nem semelhança. A sequência é em semanas, como no Loadup.

| Categoria | Conquistas (meta) |
|---|---|
| Sequência | Constância (2 semanas seguidas com boxe) · Um mês no ringue (4) · Galo de ouro (8; homenagem a Éder Jofre) · Temporada inteira (12) |
| Rounds | Primeiro sino (1ª sessão) · Primeiros rounds (10 rounds de shadow) · Cinquenta (50) · Mão pesada (100; homenagem a Maguila) · Quilometragem (250) · Mão de pedra (500; homenagem a Popó) · Sem pular nada (5 sessões completas seguidas) · Dia corrido (5 na versão curta) |
| Níveis | Aprovado (1ª prova) · Fim do Iniciante · Fim do Intermediário · Ouro olímpico (fim do Avançado; homenagem a Robson Conceição) |
| Academia | Na academia (1º registro) · Frequentador (10) · Rato de academia (25; homenagem a Beatriz Ferreira) · Casa cheia (50) · Mês intenso (600 min num mês) |

## 9. Sessões por nível

As durações são estimadas a partir dos dados: rounds e descansos exatos, 2 s por repetição no circuito, troca de 10 s entre itens e de 30 s entre blocos. Atualizadas na P4: a mobilidade e os alongamentos explícitos somam 1 a 2 min por sessão; o trabalho e o XP não mudam.

| Sessão | Título | Rounds de shadow | Completa | Curta | Trabalho | XP |
|---|---|---|---|---|---|---|
| Iniciante 1 | Guarda e jab | 4 × 2:00 | 42 min | 27 min | 18 min | 114 |
| Iniciante 2 | O direto | 4 × 2:00 | 42 | 27 | 18 | 114 |
| Iniciante 3 | O cruzado | 5 × 2:00 | 45 | 27 | 20 | 118 |
| Iniciante 4 | Defesa básica | 5 × 2:00 | 45 | 27 | 20 | 118 |
| Iniciante 5 | Uppercuts | 5 × 2:00 / 0:45 | 44 | 26 | 20 | 118 |
| Iniciante 6 | Juntando tudo | 5 × 2:00 / 0:45 | 44 | 26 | 20 | 118 |
| **Prova Iniciante** | Todos os temas | 5 × 2:00 / 0:45 | 44 | 26 | 20 | 118 (+100) |
| Intermediário 1 | **Boxe em casa** (plano base) | 6 × 3:00 | 69 | 29 | 39 | 178 |
| Intermediário 2 | Ataque ao corpo | 6 × 3:00 | 66 | 29 | 36 | 172 |
| Intermediário 3 | Ângulos | 6 × 3:00 | 69 | 29 | 39 | 178 |
| Intermediário 4 | Contra-ataque | 7 × 3:00 | 70 | 29 | 39 | 178 |
| Intermediário 5 | Ritmo | 7 × 3:00 | 73 | 29 | 42 | 184 |
| Intermediário 6 | Descanso curto | 7 × 3:00 / 0:45 | 69 | 28 | 39 | 178 |
| Intermediário 7 | Rounds de campeonato | 8 × 3:00 / 0:45 | 75 | 28 | 45 | 190 |
| **Prova Intermediário** | 8 rounds + circuito completo | 8 × 3:00 / 0:45 | 75 | 28 | 45 | 190 (+100) |
| Avançado 1 | Densidade | 8 × 3:00, explosão de 30 s | 73 | 29 | 41 | 202 |
| Avançado 2 | Trocas | 8 × 3:00, alternando | 73 | 29 | 41 | 202 |
| Avançado 3 | Três explosões | 8 × 3:00, 3 × 10 s | 73 | 29 | 41 | 202 |
| Avançado 4 | Sprint | 7 × 3:00 + sprint 30 s × 6, Tabata na corda | 77 | 29 | 44 | 206 |
| Avançado 5 | Pressão | 8 × 3:00, 3 × 10 s, fecha em pressão | 74 | 29 | 41 | 200 |
| Avançado 6 | Descanso de 45 s | 8 × 3:00 / 0:45 | 72 | 28 | 41 | 200 |
| Avançado 7 | Ensaio da prova | 8 × 3:00 / 0:45 | 72 | 28 | 41 | 200 |
| **Prova Avançado** | 9 rounds com 3 explosões | 9 × 3:00 / 0:45 | 76 | 28 | 44 | 206 (+100) |

> O plano estima o Boxe em casa em ≈ 59 min, com o circuito de 3 voltas em 8 min. Pelos tempos de cada item, mais 2 min de descanso entre voltas, o circuito leva ~12 min, e a sessão, ~67 min.

Os temas e combos de cada round estão em `sessions.ts`. O Intermediário 1 reproduz o plano Boxe em casa round a round: corda (básico, boxer skip, variações, intervalado), shadow (jab e footwork, 1-2 + ângulo, corpo e cabeça, defesa e contra, combinações, pressão) e o circuito (sprawl, T push-up, golpes rápidos, prancha com toque, dead bug, russian twist).

## 10. Glossário

Os dados estão em `glossary.ts`.

- **Golpes**, ímpar = mão da frente:

  | Nº | Golpe |
  |---|---|
  | 1 | jab |
  | 2 | direto |
  | 3 | cruzado da frente |
  | 4 | cruzado de trás |
  | 5 | uppercut da frente |
  | 6 | uppercut de trás |

  O sufixo `b` nos combos marca golpe no corpo (ex.: `1-2-3b`). Além do 6, quem define é o treinador (ferramenta `set_extra_punch` do MCP); um número só entra nos combos depois de definido. Na guarda canhota, os diagramas espelham.
- **Defesas:** desde a P4, notação curta: `sl` (esquiva para a esquerda), `sr` (esquiva para a direita), `d` (abaixar), `roll` (pêndulo), `block` (bloqueio); e as saídas `pivot`, `step` e `angle`. `slip` (sem direção) continua valendo nas sessões antigas. Exemplos: `sl-2`, `roll-3-2`, `1-2-pivot`. Direções na guarda destra; na canhota, o app espelha.
- **Exercícios:** aquecimento, corda, circuito e desaquecimento, com variações para quem tem halter.
- **Vídeos:** `videoUrl` fica vazio de propósito, com o espaço reservado no app. Cada item tem um termo de busca sugerido (`videoSearch`). Os links chegam aos poucos pela ferramenta MCP `set_glossary_video(itemId, url)`, que só aceita https em youtube.com e youtu.be (url vazia tira o vídeo).

## 11. Decisões da revisão da P0 (2026-12-09)

O treinador revisa depois; mudanças dele chegam pelo MCP.

1. **Numeração dos golpes:** mantida (1–6 como na seção 10). O treinador confirma depois.
2. **Versão curta do Intermediário:** 1 round de corda (~28 min).
3. **Avançado:** no máximo 8 rounds nas sessões normais (~70 min). 9 rounds só na prova.
4. **Critérios da prova:** aprovados (técnica ≥ 6, fôlego ≥ 5, todos os rounds, sem dor).
5. **XP da academia e meta semanal de boxe 3:** aprovados. A meta soma academia + PunchUp.
6. **Circuito:** mantido.
7. **Acréscimos:** o PunchUp substitui um boxe perdido (seção 6) e os três avisos do app (seção 6, "Avisos no app").

## 12. Biblioteca e motor de chamadas (fase P4)

Pedido de 2026-12-09, depois do teste no celular. Os dados estão em `backend/src/punchup/content/library.ts`, `mobility.ts` e `round-templates.ts`; o sorteio é feito no app (`frontend/src/lib/punchup/calls.ts`).

### Aquecimento e desaquecimento explícitos

A "Mobilidade" virou uma lista (F22, fase de mobilizar), cada item com repetições ou tempo e espaço para vídeo: tornozelo (8/lado), quadril (8/lado), tronco (10/lado), ombro (20, metade para cada lado), punho e mãos (20 s), pescoço (6 de cada). O desaquecimento segue o mesmo padrão: panturrilha, flexor do quadril, posterior, peitoral e ombro, antebraço e pescoço, 15 s por lado (10 s na versão curta, que também usa metade das repetições da mobilidade).

### Biblioteca por nível

| | Iniciante | Intermediário | Avançado |
|---|---|---|---|
| Combos | 34: 1 a 4 golpes, jab, direto, cruzado, primeiros golpes no corpo, bloqueio, esquiva e abaixar simples | 34: entram 4, 5 e 6, troca de nível, defesa com contra (`1-2-sl-2`, `roll-3-2`) | 34: 4 a 6 golpes, defesa no meio da combinação (`1-2-3-sr-3-2`), saída em ângulo |
| Drills de footwork | 6: entra e sai, passo lateral, pivô, caixa, base viva, jab andando | 6: sai no ângulo, pêndulo, passo em V, corta o ringue, pivô e direto, lateral com jab | 6: troca de base, passo em L, shift, recua e responde, sai das cordas, entra e ângulo |
| Defesas com contra | 4 (bloqueio e direto, esquiva e direto...) | 6 (esquiva e cruzado, pêndulo e cruzado, abaixa e corpo...) | 6 (duas esquivas e direto, abaixa e uppercut...) |
| Temas de round | 6 | 6 | 6 |

Fontes: numeração e corpo (F21), drills (F23, F3), defesas e contra (F24). Todo item tem `videoUrl` vazio e `videoSearch`; os links vão por `set_glossary_video` com o id do item.

### Variedade dentro do round

Os rounds de shadow passam a ter blocos de 30–45 s alternando tipos: combo, footwork (drill com nome chamado pela voz), defesa e contra, shadow livre e explosão. Nenhum segmento repete o tipo do anterior, e nenhum round de shadow fica no mesmo estímulo do começo ao fim. A base é o perfil do round real (F10, F12): ações intermitentes e variadas, não um único estímulo por 3 min. A corda troca de ritmo (40 s + 20 s rápido no round de 2 min; 45 s + 15 s no de 3 min). A duração de cada modelo não mudou, então o tempo de trabalho e o XP também não.

Exemplos: `r3-combo` = combo 45 s, footwork 30 s, defesa 45 s, combo 30 s, livre 30 s. `r3-3bursts` = combo 40, explosão 10, defesa 40, explosão 10, footwork 30, combo 40, explosão 10. O Iniciante não tem segmento de defesa no meio do round; a defesa entra pelos combos do tema.

### Motor de chamadas

- **Cadência:** intervalo sorteado entre o mínimo e o máximo do nível: Iniciante 4–5 s, Intermediário 3–4 s, Avançado 2–3 s (F25 para a direção; os números são decisão de produto). O treinador muda o padrão do nível (`set_punchup_cadence`) e o usuário pode escolher outra nas configurações. Combos longos ganham tempo: nunca menos que 0,8 s + 0,6 s por golpe ou defesa, nem menos que o tempo de falar o combo pelos nomes (0,8 s + 0,065 s por letra).
- **Sorteio:** da biblioteca do nível, só itens ativos. Peso 4 para os combos do round, 3 para os que têm etiqueta do tema (jab, direto, cruzado, upper, corpo, defesa, ângulo, volume) e 1 para o resto. Nunca o mesmo combo duas vezes seguidas.
- **Segmentos:** combo chama combos; defesa chama "defesa, contra" (`sl-2` → "esquiva, dois"); footwork chama o nome do drill no início e a cada 15 s; shadow livre e explosão têm uma chamada no início.
- **Mesmas chamadas ao voltar:** o sorteio usa uma semente da sessão e do bloco. Se o app recarregar ou a tela apagar, as chamadas são as mesmas e o relógio continua do ponto certo.
- **Voz e tela pelo nome do golpe (dez/2026, pedido do usuário):** 1 jab, 2 direto, 3 cruzado de esquerda, 4 cruzado de direita, 5 upper de esquerda, 6 upper de direita (lado pela guarda: no canhoto, 3 é o cruzado de direita); "b" vira "no corpo" ("direto no corpo"). Ações separadas por vírgula ("jab, direto, esquiva"). A velocidade da fala é do usuário (Configurações → Velocidade da voz: devagar, calma, normal, rápida; padrão "normal", mais lenta que a de antes): voz mais lenta também espaça um pouco as chamadas, para uma não atropelar a outra. Nos dados os combos seguem por número ("1-2-3b"). Golpe além do 6 continua pelo número.

### Ferramentas do treinador (MCP)

`list_punchup_library` (por tipo e nível, com a cadência), `upsert_punchup_library_item` (adiciona sem id, edita com id; combos em minúsculas; a defesa precisa começar pela defesa), `set_punchup_library_item_active` (desativa sem apagar), `set_punchup_cadence` (por nível; null volta ao padrão). Os ajustes valem para o usuário do conector, como os das sessões.

## 13. Conteúdo do treinador (fase P5)

Pedido de 2026-12-09, antes do merge da P4. Fonte: o treinador (F26). No conteúdo, os itens dele têm `source: 'treinador'` e o sorteio dá prioridade a eles.

### Princípios do treinador

1. **Dobrar o direto com moderação:** o 2-2 existe, mas não vira hábito.
2. **Mão leve:** golpe solto e rápido, a força vem do quadril e do giro, não do braço tenso.
3. **Fintas:** ameaçar antes de atacar ("finta, dois"). A finta entra nos combos do Intermediário e do Avançado (`feint`).
4. **Trocar o alvo:** alternar cabeça e corpo na mesma sequência (`1b-2`, `1b-2b`).
5. **Séries curtas e rápidas:** 2 a 4 golpes bem feitos valem mais que sequências longas.
6. **Técnica antes de velocidade:** primeiro o golpe certo, depois o golpe rápido.

O texto de referência do treinador é de Portugal, onde "cruzado" é o 2. No app vale sempre a numeração 1–6 do glossário (1 jab, 2 direto, 3 e 4 cruzados, 5 e 6 uppercuts).

### Rounds do treinador

| Round | Formato | Onde entra |
|---|---|---|
| **Potência de tronco** (3:00) | 1:00 mãos para trás, só girando o tronco ("mãos para trás, gira o tronco"); 1:00 golpes livres só com a mão da frente ("só a mão da frente"); 1:00 só com a mão de trás ("só a mão de trás"). Sem chamadas de combo; a tela mostra a instrução grande de cada minuto. | int-3, int-6, adv-2, adv-5 |
| **Sombra com peso** (3:00) | Só golpes 1–6 (com ou sem "b"), 1 ou 2 por chamada, sem defesas, fintas nem passos; cadência 4–5 s, sem explosão; a voz lembra "guarda alta" a cada 20 s. Tela: halter leve (0,5 a 2 kg), não estalar o cotovelo, guarda alta para trabalhar a resistência do ombro. Sem halter na sessão, a mesma coisa sem peso. | int-4, int-7, adv-3, adv-6 |

Cada round do treinador entra no máximo uma vez por sessão (nunca nas provas nem no Iniciante), no lugar de um round de shadow de 3:00 com o mesmo descanso: o tempo da sessão, o tempo de trabalho e o XP não mudam. O app antigo (conteúdo v1) continua recebendo o round de antes até ser atualizado.

Tipos de segmento novos (também no editor de round): **instrução fixa** (`instruction`, texto grande e uma fala no início), **mão da frente** (`lead`) e **mão de trás** (`rear`). Qualquer segmento aceita **lembrete por voz periódico** (`reminder`: fala e intervalo de 10 a 120 s), **combos curtos** (`maxActions`), **cadência própria** (`cadence`) e **equipamento** (`equipment: dumbbell`, com o texto para quem não tem).

### Footwork do treinador

Peso 3 no sorteio (os outros drills, peso 1), e cada drill do treinador vale do nível dele para cima:

- **Passo lateral** (Iniciante, já existia);
- **Pivô entrando e saindo** (Intermediário, novo);
- **Macaco** (Intermediário, novo): o pé de trás pisa para fora e o corpo gira junto, abrindo um ângulo; o pé da frente acompanha e a base volta. *Descrição a confirmar com o treinador.*
- **Passo em L** (Avançado, já existia);
- **Z-step** (Avançado, novo; a voz fala "passo em Z"): passo lateral, diagonal para trás pelo centro sem cruzar os pés e outro passo lateral no mesmo sentido. *Descrição a confirmar com o treinador.*

### Combos do treinador

| Combo | Níveis |
|---|---|
| `1-2`, `1b-2`, `1b-2b` | todos |
| `1-1-2`, `1-2-3` | todos |
| `1-2-3-2`, `2-3-2`, `1-2-5-2`, `6-3` | Intermediário e Avançado |
| `1-back-1-2` (1, passo atrás, 1-2) | Intermediário e Avançado |
| `5-2-3`, `sl-3-2-3` (esquiva para dentro, 3-2-3) | Avançado |
| `feint-2`, `feint-1-2` / `feint-2-3`, `1-feint-3-2` | Intermediário / Avançado |

"Esquiva para dentro" contra o jab, na guarda destra, é a SL (cabeça para a esquerda, por dentro do jab). Tokens novos: `feint` (finta, voz "finta") e `back` (passo atrás, voz "passo atrás").

**Peso no sorteio:** combo do treinador ganha +3 sobre o peso normal (round 4, tema 3, resto 1), então um combo do treinador fora do tema pesa 4, o mesmo de um combo do próprio round.

### Temas ligados aos rounds

Cada round de shadow das sessões tem um tema (`themeId`), escolhido pelo título e, nos títulos genéricos, pelos combos (`ROUND_THEME_BY_TITLE` em `sessions.ts`). Temas novos: Uppercut (Iniciante), Jab e ritmo (Intermediário) e Ritmo e fintas (Avançado), com a etiqueta nova `finta`. O treinador troca o tema de um round pelo MCP (`update_punchup_session`, campo `themeId`).

