import Anthropic from '@anthropic-ai/sdk';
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
} from './ai-provider';
import { retryAfterSeconds } from './openai-compatible.provider';

export const DEFAULT_ANTHROPIC_MODEL = 'claude-haiku-5-5';

/** O pedaço do SDK que usamos (os testes trocam por um falso). */
export interface AnthropicLike {
  messages: {
    stream(
      body: Anthropic.MessageStreamParams,
      options?: { signal?: AbortSignal },
    ): AsyncIterable<Anthropic.MessageStreamEvent> & {
      finalMessage(): Promise<Anthropic.Message>;
    };
  };
}

export interface AnthropicConfig {
  apiKey: string | null;
  model: string;
  client?: AnthropicLike;
}

/**
 * Adaptador da Anthropic (SDK oficial) para a mesma interface do Coach.
 * Traduz o formato OpenAI do serviço: system no topo, tool_use nos blocos do
 * assistente e tool_result numa mensagem do usuário. Esforço baixo: o Coach
 * responde curto e a latência importa mais que raciocínio longo.
 */
export class AnthropicProvider implements AiProvider {
  readonly name = 'anthropic';
  readonly model: string;
  private readonly logger = new Logger('AiProvider');
  private client: AnthropicLike | null;

  constructor(private readonly config: AnthropicConfig) {
    this.model = config.model;
    this.client = config.client ?? null;
  }

  get configured(): boolean {
    return Boolean(this.config.apiKey || this.config.client);
  }

  async *chat(
    messages: AiMessage[],
    tools: AiToolDef[],
    options: AiChatOptions = {},
  ): AsyncGenerator<AiStreamEvent> {
    if (!this.configured) throw new AiNotConfiguredError();
    const client = this.getClient();
    const { system, messages: converted } = toAnthropicMessages(messages);
    const body: Anthropic.MessageStreamParams = {
      model: this.model,
      max_tokens: options.maxTokens ?? 1024,
      messages: converted,
      output_config: { effort: 'low' },
      ...(system && { system }),
      ...(tools.length && {
        tools: tools.map((t) => ({
          name: t.name,
          description: t.description,
          input_schema: t.parameters as Anthropic.Tool.InputSchema,
        })),
        tool_choice: { type: options.toolChoice === 'none' ? 'none' : 'auto' },
      }),
    };

    try {
      const stream = client.messages.stream(body, { signal: options.signal });
      for await (const event of stream) {
        if (event.type === 'content_block_delta' && event.delta.type === 'text_delta')
          yield { type: 'text', delta: event.delta.text };
      }
      const final = await stream.finalMessage();
      const calls: AiToolCall[] = final.content
        .filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use')
        .map((b) => ({ id: b.id, name: b.name, arguments: JSON.stringify(b.input ?? {}) }));
      if (calls.length) yield { type: 'tool_calls', calls };
      yield {
        type: 'done',
        finishReason: final.stop_reason ?? null,
        usage: {
          inputTokens:
            (final.usage?.input_tokens ?? 0) +
            (final.usage?.cache_read_input_tokens ?? 0) +
            (final.usage?.cache_creation_input_tokens ?? 0),
          outputTokens: final.usage?.output_tokens ?? 0,
        },
      };
    } catch (err) {
      throw this.translate(err);
    }
  }

  private getClient(): AnthropicLike {
    if (!this.client)
      this.client = new Anthropic({ apiKey: this.config.apiKey ?? undefined, maxRetries: 1 });
    return this.client;
  }

  private translate(err: unknown): unknown {
    if (err instanceof Anthropic.APIUserAbortError || (err as Error)?.name === 'AbortError') {
      const abort = new Error('aborted');
      abort.name = 'AbortError';
      return abort;
    }
    if (err instanceof Anthropic.RateLimitError) {
      const headers = err.headers instanceof Headers ? err.headers : new Headers();
      return new AiRateLimitError(retryAfterSeconds(headers));
    }
    if (err instanceof Anthropic.APIError) {
      this.logger.error(`anthropic respondeu ${err.status ?? '?'}: ${err.message.slice(0, 300)}`);
      return new AiProviderError(`O provedor respondeu ${err.status ?? 'erro'}`, err.status);
    }
    if (err instanceof AiProviderError || err instanceof AiRateLimitError) return err;
    return new AiProviderError(`Falha: ${(err as Error)?.message ?? err}`);
  }
}

/** Formato OpenAI do serviço → Messages API (mensagens seguidas do mesmo papel juntas). */
export function toAnthropicMessages(messages: AiMessage[]): {
  system: string;
  messages: Anthropic.MessageParam[];
} {
  const system = messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n\n');
  const out: Anthropic.MessageParam[] = [];
  const push = (role: 'user' | 'assistant', blocks: Anthropic.ContentBlockParam[]) => {
    if (!blocks.length) return;
    const last = out.at(-1);
    if (last && last.role === role && Array.isArray(last.content)) last.content.push(...blocks);
    else out.push({ role, content: blocks });
  };
  for (const m of messages) {
    if (m.role === 'system') continue;
    if (m.role === 'user') {
      push('user', m.content.trim() ? [{ type: 'text', text: m.content }] : []);
    } else if (m.role === 'assistant') {
      const blocks: Anthropic.ContentBlockParam[] = [];
      if (m.content.trim()) blocks.push({ type: 'text', text: m.content });
      for (const call of m.toolCalls ?? []) {
        let input: unknown = {};
        try {
          input = JSON.parse(call.arguments || '{}');
        } catch {
          input = {};
        }
        blocks.push({ type: 'tool_use', id: call.id, name: call.name, input });
      }
      push('assistant', blocks);
    } else {
      push('user', [{ type: 'tool_result', tool_use_id: m.toolCallId, content: m.content }]);
    }
  }
  // A conversa começa no usuário: uma resposta antiga solta no início sai.
  while (out.length && out[0].role !== 'user') out.shift();
  return { system, messages: out };
}
