# PunchUp: brief de implementação (fase P)

Continuação do brief do Loadup. O design está em `design/punchup/` (leia `SPEC-PUNCHUP.md` e `tokens-punchup.css`) e o sistema base em `design/SPEC.md`. As regras de autonomia combinadas continuam valendo: commits pequenos com testes; backend e mudanças invisíveis direto na main; mudanças visíveis na branch `preview`; um relatório só no fim de cada etapa.

Este brief reconcilia o handoff do PunchUp com o que já existe no Loadup. Quando o SPEC e este brief divergirem, vale este brief.

## Ajustes ao handoff

1. **Sem Spell UI.** O front é styled-components, sem Tailwind. Os efeitos da tabela "Movimento e Spell UI" do SPEC são feitos com o pacote `motion`, que já está instalado, ou com CSS: botão com brilho no Hub e no Antes do treino, checkbox animado, card inclinado nas conquistas, faixa rolando nos primeiros passos e raios de luz só ao subir de nível. Continua valendo um efeito por tela, nenhum no round, e tudo desligado com `prefers-reduced-motion`.
2. **Nomes no código.** `Session`, `Block` e `Feedback` do modelo sugerido colidem com o que existe. Use o prefixo `Punchup` (`PunchupSession`, `PunchupBlock`, `PunchupRoundTemplate`, `PunchupFeedback`, `PunchupProgress`) e coleções próprias.
3. **Boxe na academia = Activity.** O formulário "Registrar boxe na academia" estende o registro de boxe que já existe (Activity, botão "fiz boxe hoje"): o botão continua registrando em um toque, e o formulário acrescenta detalhes opcionais e o XP. Uma sessão do PunchUp concluída também cria uma Activity de boxe, para alimentar as regras do plano (intervalo com a musculação, nota de boxe, meta de boxe). Não duplique o conceito.
4. **Sublogo:** use o caminho A (luva), salvo se eu disser outro.
5. **Offline primeiro.** O round precisa funcionar inteiro sem rede: sessões, templates e glossário em cache; início, feedback, dor e conclusão pela fila offline existente, com `clientId` e idempotência. Inclui o estado "sem internet durante o round" (não desenhado).
6. **Voz dos combos:** Web Speech API (`speechSynthesis`) com voz pt-BR quando existir. Sem voz disponível, a voz fica desligada com aviso, e o chip visual continua. Teste a fala no iPhone com a tela acesa.
7. **Tela acesa:** Wake Lock API, readquirida ao voltar ao app, com a indicação discreta "Tela acesa". Onde não houver suporte, mostre "Mantenha a tela ligada".
8. **Coach do app (Groq):** acrescente leitura do PunchUp ao contexto (nível, últimas sessões, feedback, dor) e ferramentas de leitura. Sem escrita pelo Coach nesta fase.
9. **MCP:** as 6 ferramentas do SPEC, mais `log_gym_boxing` e `get_punchup_progress` (nível, XP, conquistas). `update_punchup_session` e `upsert_round_template` pedem confirmação. A numeração dos golpes além do 6 também é editável pelo MCP (pelo treinador).

## Etapa P0: metodologia e conteúdo (pare no fim para minha revisão)

Esta é a única parada no meio: o conteúdo é o plano de treino, e eu reviso com meu treinador.

1. Pesquise as fontes do SPEC (AIBA/IBA, England Boxing, Boxing Canada, USA Boxing e estudos de time-motion do boxe amador) e escreva `docs/punchup-metodologia.md`, citando cada fonte com link: estrutura da sessão, formatos de round, progressão por nível (densidade, duração e número de rounds), regras de recuperação, quando reduzir.
2. Defina o sistema de progressão no mesmo documento: XP por sessão (por completar e por tempo de trabalho), XP do boxe na academia com limite diário, critério de subida (sessões do nível + feedback médio + sessão prova), conquistas com metas. Nomes de boxeadores só como texto de homenagem.
3. Escreva o conteúdo das sessões como dados (`backend/src/punchup/content/*.json` ou equivalente): Iniciante, Intermediário e Avançado, 6 a 8 sessões cada, mais a prova. Use o plano `Boxe_em_casa.html` como base do Intermediário (está na raiz do repo, ou eu anexo). Cada sessão com versão curta (~25 min) e variações por equipamento (corda, halter, nada).
4. Glossário: golpes 1–6, defesas (slip, roll, bloqueio, pivô, passo lateral, sair em ângulo), exercícios do circuito. Os vídeos do YouTube ficam com `videoUrl` vazio: me entregue uma lista de busca sugerida por exercício, e eu escolho os links. Não invente URLs.
5. Relatório da P0: resumo da metodologia, tabela de sessões por nível e regras de XP. Pare e espere meu OK (posso pedir mudanças vindas do meu treinador).

## Etapa P1: backend (depois do meu OK na P0)

Modelos, rotas, camada de serviço (seguindo o `TrainingDomainService`), XP e níveis, conquistas, Activity integrada, ferramentas MCP, contexto do Coach, migração e seed com `--dry-run`. Atualize `docs/domain-service.md` e `docs/mcp.md`.

## Etapa P2: front (na preview)

Tokens `tokens-punchup.css` e `data-module="punchup"` com a transição de 280 ms. Todas as telas do SPEC, os componentes novos, o motor do round (`endAt`, Web Audio, sons com equivalentes visuais, Wake Lock, voz) e as telas "ainda não desenhadas", no mesmo sistema. Entradas no Início e na Fila, configurações no Perfil e meta de boxe separada.

## Etapa P3: verificação

Prints 390×844 com API falsa nos dois temas, conferidos com `design/punchup/screens/`. Testes do motor do round (atraso ao voltar ao app, troca de segmento, últimos 10 s, pausa, dor, som suspenso, offline). Roteiro para eu testar no celular com o aparelho no chão a 2 m.

Relatório único no fim de P1–P3, com passos manuais em ordem.
