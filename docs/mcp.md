# Servidor MCP do Loadup (fase 3)

Conecta o Loadup ao Claude (claude.ai, app de desktop e celular) como **conector personalizado**. Com ele, o Claude lê o plano, o histórico e o progresso e monta ou ajusta treinos na conta.

- **Endpoint:** `https://loadup-app-4aev.onrender.com/mcp`, transporte Streamable HTTP.
- **Código:** [backend/src/mcp/](../backend/src/mcp/).
- **Ferramentas:** chamam a `TrainingDomainService` ([domain-service.md](domain-service.md)) e validam a entrada com os mesmos DTOs das rotas REST.

## Como funciona

### Transporte

- `POST /mcp` recebe uma mensagem JSON-RPC (ou um lote) e responde em `application/json`. Notificações recebem `202`.
- Não há sessão nem stream: `GET` e `DELETE` respondem `405`.
- Métodos atendidos: `initialize`, `ping`, `tools/list` e `tools/call`. `resources/list` e `prompts/list` respondem com listas vazias.
- Versões do protocolo: `2025-11-25`, `2025-06-18`, `2025-03-26` e `2024-11-05`. Se o cliente pedir outra, o servidor responde com a mais nova. Um header `MCP-Protocol-Version` com versão desconhecida recebe `400`.
- Uma requisição com header `Origin` só passa se ele for `claude.ai`, `claude.com` ou estiver no `CORS_ORIGINS`. Clientes chamando do servidor não mandam `Origin`.

**SDK oficial.** O `/mcp` usa `@modelcontextprotocol/sdk` (1.32): `Server` de baixo nível com `StreamableHTTPServerTransport` sem sessão e respostas em JSON (`enableJsonResponse`), um servidor por requisição ([mcp.server.ts](../backend/src/mcp/mcp.server.ts)). O `McpServer` não foi usado porque exigiria reescrever as ferramentas em zod: elas mantêm o JSON Schema e a validação pelos DTOs da API ([mcp.tools.ts](../backend/src/mcp/mcp.tools.ts)). O SDK valida `Accept` (precisa listar `application/json` e `text/event-stream`, senão 406), `Content-Type` e `MCP-Protocol-Version`. Origem, token e 401 continuam no controller.

### OAuth 2.1

| rota | para quê |
|---|---|
| `GET /.well-known/oauth-protected-resource` e `.../mcp` | metadados do recurso (RFC 9728): aponta o servidor de autorização |
| `GET /.well-known/oauth-authorization-server` | metadados do servidor de autorização (RFC 8414) |
| `POST /oauth/register` | registro dinâmico de cliente (RFC 7591). Cliente público, sem segredo. `redirect_uris` precisam ser `https` (ou `http` em localhost) |
| `GET /oauth/authorize` | tela de login do Loadup ("Entrar e permitir") |
| `POST /oauth/authorize` | confere email e senha e redireciona com `code` e `state` |
| `POST /oauth/token` | `authorization_code` (com PKCE S256 obrigatório) e `refresh_token` |
| `POST /oauth/revoke` | revoga o refresh token (RFC 7009) |

Regras:

- **Escopo:** um só, `loadup`.
- **Código de autorização:** uso único, vale 5 minutos e é guardado só como SHA-256.
- **Tokens:** saem do `TokenService` com `client: 'mcp:<clientId>'`.
  - O access token (JWT) leva o cliente no claim `client`.
  - O `/mcp` só aceita tokens com esse claim; a API REST recusa todos os que têm.
  - O refresh token só é renovado pelo mesmo cliente, com a mesma rotação e detecção de reuso do app.
- **Rate limit:**
  - registro: 10 por minuto por IP;
  - login: 10 por minuto por IP e 5 por minuto por email;
  - token: 60 por minuto por IP.
- **Sem token válido:** o `/mcp` responde `401` com `WWW-Authenticate: Bearer resource_metadata=".../.well-known/oauth-protected-resource/mcp"`. É assim que o cliente descobre o OAuth.
- **URL pública:** vem da própria requisição. A variável opcional `PUBLIC_API_URL` força outra, por exemplo com um domínio próprio.

## Ferramentas

| ferramenta | o que faz | anotação |
|---|---|---|
| `get_training_plan` | metodologia + programa, ciclo, fila e resumo dos treinos | leitura |
| `list_exercises` | busca no catálogo e nos personalizados | leitura |
| `list_workouts` | treinos resumidos | leitura |
| `get_workout` | treino completo (com o `_id` interno de cada exercício) | leitura |
| `create_workout` | cria treino (nome livre, `label`, exercícios) | escrita |
| `update_workout` | nome, rótulo, notas, ordem; `exercises` substitui a lista | **destrutiva** |
| `add_exercise_to_workout` | acrescenta exercício com séries, medida, lado e circuito | escrita |
| `update_workout_exercise` | altera um exercício (só os campos enviados) | escrita, idempotente |
| `remove_workout_exercise` | tira um exercício do treino | **destrutiva** |
| `delete_workout` | apaga um treino (recusa se estiver no programa) | **destrutiva** |
| `replace_exercise` | troca um exercício mantendo posição, séries, circuito e "principal" (sem a carga do antigo; o histórico dele fica) | **destrutiva** (pede confirmação) |
| `reorder_workout_exercises` | reordena os exercícios do treino (os `_id` de todos, na ordem nova) | escrita, idempotente |
| `update_program` | cria ou altera o programa: fila, opcionais, semanas com RIR e deload, meta semanal, regras de descanso entre pares. Parcial: só o que vier muda; listas enviadas substituem as atuais | **destrutiva** (pede confirmação), idempotente |
| `create_program_from_sheet` | um treino por dia de treino da ficha, na ordem dela, no fim da fila (sem programa, cria um e liga o modo programa) | escrita |
| `get_history` | sessões, séries e notas num intervalo | leitura |
| `get_progress` | evolução de um exercício (melhor série, e1RM, ciclos) | leitura |
| `get_weekly_sets_by_muscle` | séries por músculo na semana (alvo 10–12) | leitura |
| `get_queue` | fila com estados (feito, próximo, bloqueado, opcional) | leitura |
| `get_current_cycle` | ciclo, semana, RIR, deload | leitura |
| `get_week_summary` | semana seg–dom com treinos, boxe e meta | leitura |
| `get_suggestion` | última série de trabalho e próxima carga | leitura |
| `get_cut_recommendation` | regra de corte pelas notas de boxe | leitura |

**PunchUp (fase P, módulo de boxe em casa).** O treinador ajusta pelo Claude; os ajustes valem só para o usuário do conector e ficam por cima do conteúdo base (o código). Cada ajuste guarda "via Claude" e a data.

| ferramenta | o que faz | anotação |
|---|---|---|
| `get_punchup_methodology` | metodologia do PunchUp (resumo de `docs/punchup-metodologia.md`) | leitura |
| `list_punchup_sessions` | sessões por nível, com duração estimada e se foram ajustadas | leitura |
| `get_punchup_session` | sessão completa: blocos, rounds, combos, versão curta e os modelos usados | leitura |
| `list_round_templates` | modelos de round (base e do usuário) | leitura |
| `get_punchup_glossary` | golpes, defesas, exercícios (ids, vídeos, termo de busca) e golpes além do 6 | leitura |
| `list_punchup_library` | biblioteca da P4: combos por nível, drills de footwork, defesas com contra, temas de round e a cadência por nível | leitura |
| `upsert_punchup_library_item` | adiciona (sem id) ou edita (com id) um combo, drill ou defesa; `source: "treinador"` dá peso maior no sorteio ("none" tira) | escrita, idempotente |
| `set_punchup_library_item_active` | desativa ou reativa um item (o app para de sortear; nada é apagado) | escrita, idempotente |
| `set_punchup_cadence` | cadência padrão das chamadas num nível (2–8 s; null volta ao padrão) | escrita, idempotente |
| `get_punchup_history` | sessões feitas (feedback, dor, XP, rounds pulados, se encerrou antes) e dias de boxe (academia com detalhes) | leitura |
| `get_punchup_progress` | nível, XP, prova, trilha, conquistas e a semana de boxe | leitura |
| `upsert_round_template` | cria ou substitui um modelo de round (mesmo id substitui o do conteúdo base); segmentos livre, combo, footwork, defesa, explosão, descanso, instrução fixa, mão da frente e mão de trás, com lembrete por voz, combos curtos, cadência e halter opcionais | **destrutiva** (pede confirmação), idempotente |
| `update_punchup_session` | título, tema, nota, blocos e versão curta de uma sessão; `reset: true` volta ao base | **destrutiva** (pede confirmação), idempotente |
| `set_coach_note` | nota do treinador numa sessão | escrita, idempotente |
| `log_gym_boxing` | boxe na academia do dia (o mesmo registro do "fiz boxe hoje"), com XP | escrita, idempotente |
| `set_glossary_video` | vídeo de um item do glossário: só https em youtube.com / youtu.be; `""` tira | escrita, idempotente |
| `set_extra_punch` | golpe além do 6 (7–20): nome e descrição; sem nome remove (recusa se está em combo) | escrita, idempotente |

Erros próprios do PunchUp: `PUNCHUP_SESSION_NOT_FOUND`, `INVALID_PUNCHUP_SESSION` (aquecimento fora do primeiro bloco, desaquecimento fora do último, modelo inexistente, combo com golpe desconhecido, versão curta incoerente), `INVALID_ROUND_TEMPLATE`, `INVALID_TEMPLATE_ID`, `ROUND_TEMPLATE_IN_USE`, `INVALID_VIDEO_URL`, `GLOSSARY_ITEM_NOT_FOUND`, `PUNCH_IN_USE`, `INVALID_LIBRARY_ITEM`, `LIBRARY_ITEM_NOT_FOUND`, `INVALID_CADENCE`. `set_glossary_video` também aceita ids da biblioteca.

**Erros:**

- Entrada inválida e erros de negócio voltam como resultado com `isError: true`, com o `code` da API no texto (ex.: `WORKOUT_NOT_FOUND: Treino não encontrado`). Assim o Claude pode corrigir e tentar de novo.
- Ferramenta desconhecida é erro JSON-RPC `-32602`.

**Montar o programa pela IA:** crie os treinos (`create_workout`, ou `create_program_from_sheet` para partir da ficha), depois `update_program` com `rotation` (obrigatória na primeira vez), `optional`, `cycleWeeks` + `weeks` (`volumeMultiplier` 0.6 = deload; `rirMin`/`rirMax` null = sem alvo), `weeklySessionTarget` e `restRules` (`[]` = nenhuma). Mudar `cycleWeeks` sem mandar `weeks` mantém as semanas que já existem. Erros próprios: `PROGRAM_ROTATION_REQUIRED` (sem programa e sem fila) e `INVALID_PROGRAM` (semanas, RIR, treino repetido, fila com mais de 20).

As séries de um treino planejado não têm `side`: o lado vale para a série registrada. No plano, use `perSide` no exercício ou na série.

## Testar localmente com o MCP Inspector

1. Suba a API com um banco de teste (nunca o `.env` de produção): `npm run start:dev` na pasta `backend`.
2. Rode `npx @modelcontextprotocol/inspector`. Ele baixa o Inspector na hora, sem instalar nada no projeto.
3. No Inspector, escolha o transporte **Streamable HTTP**, a URL `http://localhost:3000/mcp` e **Connect**. Ele faz o registro dinâmico e abre a tela de login do Loadup. O redirect `http://localhost:…` é aceito.
4. Em **Tools**, liste e chame as ferramentas.

## Adicionar o conector no Claude

1. No claude.ai, abra **Configurações › Conectores** e clique em **Adicionar conector personalizado**.
2. Nome: `Loadup`. URL: `https://loadup-app-4aev.onrender.com/mcp`. Deixe as opções avançadas de OAuth em branco: o Claude se registra sozinho.
3. Clique em **Adicionar** e depois em **Conectar**. Abre a tela "Conectar ao Loadup": entre com o email e a senha do app e toque em **Entrar e permitir**.
4. Numa conversa, ligue o conector Loadup no menu de ferramentas. Para começar, peça: "Leia meu plano do Loadup e me diga o que treino hoje."
5. Na primeira vez que uma ferramenta destrutiva for usada, o Claude pede confirmação.

O Render free dorme depois de 15 minutos sem uso. A primeira chamada depois disso pode levar uns 50 s; se o Claude reclamar de tempo esgotado, tente de novo.

**Desconectar:** remova o conector no Claude. O refresh token para de ser usado e vence em 60 dias (`REFRESH_TOKEN_TTL_DAYS`).
