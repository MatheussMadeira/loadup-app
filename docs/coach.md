# Coach com IA (fase 4)

O Coach responde dúvidas do treino dentro da Execução. A API chama o provedor
de IA no servidor; a chave nunca vai para o PWA.

## Configuração (Render)

| Variável | Padrão | Para quê |
|---|---|---|
| `GROQ_API_KEY` | vazio | Liga o Coach. Sem ela: "Coach ainda não configurado", o resto do app normal. |
| `AI_PROVIDER` | `groq` | `groq` ou `openai` (qualquer API compatível com OpenAI). |
| `AI_MODEL` | `openai/gpt-oss-120b` | Precisa de tool use e bom português. |
| `AI_BASE_URL` | `https://api.groq.com/openai/v1` | Outro provedor compatível. |
| `AI_API_KEY` | vazio | Chave quando `AI_PROVIDER=openai`. |
| `AI_DAILY_LIMIT` | `20` | Perguntas por usuário por dia (SP), abaixo do limite do Groq. |

Trocar de provedor compatível com OpenAI é só `AI_PROVIDER`, chave e
`AI_MODEL`. Anthropic (Claude Haiku 5.5) precisa de um adaptador próprio
(`src/ai/providers/`), com o SDK oficial `@anthropic-ai/sdk`; até lá
`AI_PROVIDER=anthropic` deixa o Coach desligado.

## Rotas (`/ai`, com login)

- `GET /ai/status`: `{ configured, provider, model, dailyLimit, usedToday, remaining }`.
- `GET /ai/messages?limit=30`: conversa guardada (uma por usuário).
- `DELETE /ai/messages`: limpa a conversa.
- `POST /ai/chat` `{ message, workoutId?, exerciseName? }`: `text/event-stream`,
  uma linha `data: {json}` por evento:
  - `meta` `{ usedToday, dailyLimit }`
  - `tool` `{ name, label }` (ex.: "leu seu histórico de 14 dias")
  - `delta` `{ text }`
  - `proposal` `{ proposal }` (cartão de confirmação)
  - `done` `{ messageId }`
  - `error` `{ code: rate_limited | provider_error, message }`
  - Antes do stream: `503 ai_not_configured`, `429 ai_daily_limit`.
- `POST /ai/proposals/:messageId/confirm`: aplica a troca (o "Trocar").
- `POST /ai/proposals/:messageId/keep`: registra o "Manter".

## Como responde

- Contexto enxuto: metodologia, plano resumido, últimos 14 dias agregados,
  treino de hoje (com os ids) e no máximo as 10 mensagens anteriores.
- Ferramentas de leitura (as mesmas do MCP): `get_training_plan`,
  `get_workout`, `get_history`, `get_progress`, `list_exercises`,
  `get_suggestion`. Até 3 rodadas de ferramenta; resultados com teto de 6.000
  caracteres.
- Escrita só por proposta: `propose_replace_exercise` guarda a troca e o app
  mostra o cartão "ALTERAR O TREINO DE HOJE?". Nada muda sem o "Trocar". A
  troca vale para o treino (também nas próximas vezes), como `replace_exercise`.
- 429 do provedor: uma nova tentativa depois de até 4 s; de novo 429 →
  "Limite de perguntas por agora, tente em alguns minutos". Falha do provedor
  não gasta a pergunta do dia. Os cabeçalhos `x-ratelimit-*` vão para o log.
- Dor ou suspeita de lesão: parágrafo "Atenção:" mandando parar e procurar um
  profissional (o app mostra em amarelo).
