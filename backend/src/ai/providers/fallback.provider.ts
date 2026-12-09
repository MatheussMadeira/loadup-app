import { Logger } from '@nestjs/common';
import {
  AiChatOptions,
  AiMessage,
  AiProvider,
  AiProviderError,
  AiRateLimitError,
  AiStreamEvent,
  AiToolDef,
} from './ai-provider';

/**
 * Principal com reserva (AI_FALLBACK_PROVIDER): se o principal não tem chave,
 * ou falha (limite ou erro do provedor) antes de mandar qualquer evento, a
 * mesma chamada vai para a reserva. Depois que o texto começou a sair não dá
 * para trocar sem repetir a resposta: aí o erro sobe como antes.
 */
export class FallbackProvider implements AiProvider {
  private readonly logger = new Logger('AiProvider');

  constructor(
    readonly primary: AiProvider,
    readonly secondary: AiProvider,
  ) {}

  get name(): string {
    return this.primary.configured ? this.primary.name : this.secondary.name;
  }

  get model(): string {
    return this.primary.configured ? this.primary.model : this.secondary.model;
  }

  get configured(): boolean {
    return this.primary.configured || this.secondary.configured;
  }

  async *chat(
    messages: AiMessage[],
    tools: AiToolDef[],
    options: AiChatOptions = {},
  ): AsyncGenerator<AiStreamEvent> {
    if (!this.primary.configured) {
      yield* this.tag(this.secondary, messages, tools, options);
      return;
    }
    let started = false;
    try {
      for await (const event of this.tag(this.primary, messages, tools, options)) {
        started = true;
        yield event;
      }
    } catch (err) {
      const retryable = err instanceof AiRateLimitError || err instanceof AiProviderError;
      if (started || !retryable || !this.secondary.configured) throw err;
      this.logger.warn(
        `${this.primary.name} falhou (${(err as Error).message}); usando ${this.secondary.name}`,
      );
      yield* this.tag(this.secondary, messages, tools, options);
    }
  }

  /** Marca no "done" quem respondeu, para o log e a mensagem guardada. */
  private async *tag(
    provider: AiProvider,
    messages: AiMessage[],
    tools: AiToolDef[],
    options: AiChatOptions,
  ): AsyncGenerator<AiStreamEvent> {
    for await (const event of provider.chat(messages, tools, options)) {
      yield event.type === 'done' ? { ...event, provider: provider.name } : event;
    }
  }
}
