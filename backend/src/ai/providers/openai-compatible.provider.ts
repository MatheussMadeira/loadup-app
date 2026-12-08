import { Logger } from '@nestjs/common';
import {
  AiChatOptions,
  AiMessage,
  AiNotConfiguredError,
  AiProvider,
  AiProviderError,
  AiRateLimitError,
  AiStreamEvent,
  AiToolCall,
  AiToolDef,
  AiUsage,
} from './ai-provider';
import { sseData } from './sse';

export interface OpenAiCompatibleConfig {
  name: string;
  baseUrl: string;
  apiKey: string | null;
  model: string;
  /** Espera antes da única nova tentativa depois de um 429 (teto, em ms). */
  maxRetryWaitMs?: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

const DEFAULT_MAX_RETRY_WAIT_MS = 4000;

/**
 * Provedor compatível com a API da OpenAI (chat/completions com stream e
 * tools): Groq por padrão, ou qualquer outro com AI_BASE_URL. Só fetch, sem
 * SDK. 429: uma nova tentativa depois de uma espera curta (retry-after com
 * teto); de novo 429 vira AiRateLimitError. Os cabeçalhos x-ratelimit-* de
 * cada resposta vão para o log (uso da cota).
 */
export class OpenAiCompatibleProvider implements AiProvider {
  private readonly logger = new Logger('AiProvider');
  readonly name: string;
  readonly model: string;

  constructor(private readonly config: OpenAiCompatibleConfig) {
    this.name = config.name;
    this.model = config.model;
  }

  get configured(): boolean {
    return Boolean(this.config.apiKey);
  }

  async *chat(
    messages: AiMessage[],
    tools: AiToolDef[],
    options: AiChatOptions = {},
  ): AsyncGenerator<AiStreamEvent> {
    if (!this.config.apiKey) throw new AiNotConfiguredError();
    const response = await this.request(messages, tools, options);
    if (!response.body) throw new AiProviderError('Resposta sem corpo');

    const calls = new Map<number, AiToolCall>();
    let finishReason: string | null = null;
    let usage: AiUsage | null = null;

    for await (const data of sseData(response.body)) {
      if (data === '[DONE]') break;
      let chunk: OpenAiChunk;
      try {
        chunk = JSON.parse(data) as OpenAiChunk;
      } catch {
        continue;
      }
      if (chunk.error) throw new AiProviderError(chunk.error.message ?? 'Erro do provedor');
      // Uso: último chunk (stream_options.include_usage) ou x_groq.usage no Groq.
      const rawUsage = chunk.usage ?? chunk.x_groq?.usage;
      if (rawUsage)
        usage = {
          inputTokens: rawUsage.prompt_tokens ?? 0,
          outputTokens: rawUsage.completion_tokens ?? 0,
        };
      const choice = chunk.choices?.[0];
      if (!choice) continue;
      const delta = choice.delta ?? {};
      if (typeof delta.content === 'string' && delta.content)
        yield { type: 'text', delta: delta.content };
      for (const part of delta.tool_calls ?? []) {
        const index = part.index ?? 0;
        const current = calls.get(index) ?? { id: '', name: '', arguments: '' };
        if (part.id) current.id = part.id;
        if (part.function?.name) current.name += part.function.name;
        if (part.function?.arguments) current.arguments += part.function.arguments;
        calls.set(index, current);
      }
      if (choice.finish_reason) finishReason = choice.finish_reason;
    }

    if (calls.size) {
      const list = [...calls.entries()]
        .sort(([a], [b]) => a - b)
        .map(([index, call]) => ({ ...call, id: call.id || `call_${index}` }))
        .filter((call) => call.name);
      if (list.length) yield { type: 'tool_calls', calls: list };
    }
    yield { type: 'done', finishReason, ...(usage && { usage }) };
  }

  private async request(
    messages: AiMessage[],
    tools: AiToolDef[],
    options: AiChatOptions,
  ): Promise<Response> {
    const fetchImpl = this.config.fetchImpl ?? fetch;
    const sleep =
      this.config.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
    const body = JSON.stringify({
      model: this.config.model,
      stream: true,
      stream_options: { include_usage: true },
      messages: messages.map(toOpenAiMessage),
      ...(tools.length && {
        tools: tools.map((t) => ({
          type: 'function',
          function: { name: t.name, description: t.description, parameters: t.parameters },
        })),
        tool_choice: options.toolChoice ?? 'auto',
      }),
      ...(options.maxTokens && { max_tokens: options.maxTokens }),
    });

    for (let attempt = 0; ; attempt += 1) {
      let response: Response;
      try {
        response = await fetchImpl(`${this.config.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.config.apiKey}`,
            'Content-Type': 'application/json',
            Accept: 'text/event-stream',
          },
          body,
          signal: options.signal,
        });
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') throw err;
        throw new AiProviderError(`Falha de rede: ${(err as Error)?.message ?? err}`);
      }
      this.logUsage(response);

      if (response.status === 429) {
        const retryAfter = retryAfterSeconds(response.headers);
        await response.body?.cancel().catch(() => undefined);
        if (attempt === 0) {
          const wait = Math.min(
            (retryAfter ?? 1) * 1000,
            this.config.maxRetryWaitMs ?? DEFAULT_MAX_RETRY_WAIT_MS,
          );
          this.logger.warn(`429 do ${this.name}; nova tentativa em ${wait} ms`);
          await sleep(wait);
          continue;
        }
        throw new AiRateLimitError(retryAfter);
      }
      if (!response.ok) {
        const text = await response.text().catch(() => '');
        this.logger.error(`${this.name} respondeu ${response.status}: ${text.slice(0, 300)}`);
        throw new AiProviderError(`O provedor respondeu ${response.status}`, response.status);
      }
      return response;
    }
  }

  /** Uso da cota pelos cabeçalhos x-ratelimit-* (nunca a chave). */
  private logUsage(response: Response): void {
    const parts: string[] = [];
    response.headers.forEach((value, key) => {
      if (key.startsWith('x-ratelimit-'))
        parts.push(`${key.slice('x-ratelimit-'.length)}=${value}`);
    });
    if (parts.length)
      this.logger.log(`cota ${this.name} (${response.status}): ${parts.sort().join(' ')}`);
  }
}

/** retry-after em segundos (número ou data HTTP); null se ausente. */
export function retryAfterSeconds(headers: Headers): number | null {
  const raw = headers.get('retry-after');
  if (!raw) return null;
  const seconds = Number(raw);
  if (Number.isFinite(seconds)) return Math.max(0, seconds);
  const date = Date.parse(raw);
  return Number.isNaN(date) ? null : Math.max(0, Math.ceil((date - Date.now()) / 1000));
}

function toOpenAiMessage(message: AiMessage): Record<string, unknown> {
  switch (message.role) {
    case 'assistant':
      return {
        role: 'assistant',
        content: message.content || (message.toolCalls?.length ? null : ''),
        ...(message.toolCalls?.length && {
          tool_calls: message.toolCalls.map((c) => ({
            id: c.id,
            type: 'function',
            function: { name: c.name, arguments: c.arguments || '{}' },
          })),
        }),
      };
    case 'tool':
      return { role: 'tool', tool_call_id: message.toolCallId, content: message.content };
    default:
      return { role: message.role, content: message.content };
  }
}

interface OpenAiUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
}

interface OpenAiChunk {
  error?: { message?: string };
  usage?: OpenAiUsage | null;
  x_groq?: { usage?: OpenAiUsage };
  choices?: Array<{
    delta?: {
      content?: string | null;
      tool_calls?: Array<{
        index?: number;
        id?: string;
        function?: { name?: string; arguments?: string };
      }>;
    };
    finish_reason?: string | null;
  }>;
}
