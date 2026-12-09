# Coach com IA (fase 4)

O Coach responde dúvidas do treino dentro da Execução. A API chama o provedor
de IA no servidor; a chave nunca vai para o PWA.

## Configuração (Render)

| Variável | Padrão | Para quê |
|---|---|---|
| `GROQ_API_KEY` | vazio | Liga o Coach. Sem ela: "Coach ainda não configurado", o resto do app normal. |
| `AI_PROVIDER` | `groq` | `groq`, `openai` (qualquer API compatível com OpenAI) ou `anthropic`. |
| `AI_MODEL` | `openai/gpt-oss-120b` (`claude-haiku-5-5` com anthropic) | Precisa de tool use e bom português. |
| `AI_BASE_URL` | `https://api.groq.com/openai/v1` | Outro provedor compatível. |
| `AI_API_KEY` | vazio | Chave quando `AI_PROVIDER=openai`. |
| `ANTHROPIC_API_KEY` | vazio | Chave da Anthropic (principal ou reserva). |
| `AI_FALLBACK_PROVIDER` | vazio | Reserva: se o principal bate no limite ou falha antes de responder, a mesma pergunta vai para ela. |
| `AI_FALLBACK_MODEL` | padrão do provedor | Modelo da reserva. |
| `AI_DAILY_LIMIT` | `20` | Perguntas por usuário por dia (SP), abaixo do limite do Groq. |

Trocar de provedor é só `AI_PROVIDER`, a chave dele e `AI_MODEL`. O
adaptador da Anthropic usa o SDK oficial (`@anthropic-ai/sdk`) com esforço
baixo. Exemplo de reserva: `AI_FALLBACK_PROVIDER=anthropic` +
`ANTHROPIC_API_KEY`, com o Groq como principal.

Diagnóstico: `GET /health` mostra `coach.configured`, o provedor, o modelo e o
nome da variável que falta (nunca o valor); o boot também loga isso.

Tokens: cada resposta guarda `inputTokens`/`outputTokens` (soma das rodadas)
e o provedor que respondeu; o uso do dia fica em `coach_usage` e aparece em
`GET /ai/status` (`tokensToday`). O log tem uma linha por resposta.

Aviso de dor: se a pergunta fala de dor/lesão e a resposta não tem o
parágrafo "Atenção:", o servidor acrescenta um aviso padrão no fim.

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
