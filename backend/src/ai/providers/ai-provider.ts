/**
 * Interface única do provedor de IA (fase 4). O Coach só conhece isto: trocar
 * Groq por outro compatível com OpenAI (ou, com o adaptador, Anthropic) é só
 * AI_PROVIDER, a chave e AI_MODEL.
 */

export type JsonSchema = Record<string, unknown>;

export interface AiToolCall {
  id: string;
  name: string;
  /** Argumentos em JSON (texto, como o modelo mandou). */
  arguments: string;
}

export type AiMessage =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string; toolCalls?: AiToolCall[] }
  | { role: 'tool'; toolCallId: string; name: string; content: string };

export interface AiToolDef {
  name: string;
  description: string;
  parameters: JsonSchema;
}

/** Tokens de uma chamada, como o provedor contou (medição de custo/cota). */
export interface AiUsage {
  inputTokens: number;
  outputTokens: number;
}

export type AiStreamEvent =
  | { type: 'text'; delta: string }
  | { type: 'tool_calls'; calls: AiToolCall[] }
  | {
      type: 'done';
      finishReason: string | null;
      usage?: AiUsage | null;
      /** Quem respondeu de fato (o fallback preenche). */
      provider?: string;
    };

export interface AiChatOptions {
  signal?: AbortSignal;
  /** 'none' força resposta em texto (fim do laço de ferramentas). */
  toolChoice?: 'auto' | 'none';
  maxTokens?: number;
}

export interface AiProvider {
  readonly name: string;
  readonly model: string;
  /** Sem chave: o Coach mostra "Coach ainda não configurado" e nada mais quebra. */
  readonly configured: boolean;
  chat(
    messages: AiMessage[],
    tools: AiToolDef[],
    options?: AiChatOptions,
  ): AsyncIterable<AiStreamEvent>;
}

/** Sem chave (ou provedor desconhecido). */
export class AiNotConfiguredError extends Error {
  constructor() {
    super('Coach ainda não configurado');
  }
}

/** 429 do provedor, mesmo depois da nova tentativa. */
export class AiRateLimitError extends Error {
  constructor(readonly retryAfterSec: number | null) {
    super('Limite de perguntas por agora, tente em alguns minutos');
  }
}

/** Qualquer outra falha do provedor (rede, 5xx, resposta inválida). */
export class AiProviderError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}
