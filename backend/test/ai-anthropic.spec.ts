import Anthropic from '@anthropic-ai/sdk';
import { createAiProvider, describeAi, readAiSettings } from '../src/ai/ai.config';
import { AiMessage, AiProvider, AiProviderError, AiRateLimitError, AiStreamEvent } from '../src/ai/providers/ai-provider';
import { AnthropicLike, AnthropicProvider, toAnthropicMessages } from '../src/ai/providers/anthropic.provider';
import { FallbackProvider } from '../src/ai/providers/fallback.provider';

/** Fase 4: adaptador da Anthropic e provedor de reserva; nada sai para a rede. */

async function collect(it: AsyncIterable<AiStreamEvent>) {
  const out: AiStreamEvent[] = [];
  for await (const e of it) out.push(e);
  return out;
}

function fakeClient(events: Anthropic.MessageStreamEvent[], final: Partial<Anthropic.Message>, error?: Error) {
  const calls: Anthropic.MessageStreamParams[] = [];
  const client: AnthropicLike = {
    messages: {
      stream(body) {
        calls.push(body);
        return {
          async *[Symbol.asyncIterator]() {
            if (error) throw error;
            for (const e of events) yield e;
          },
          finalMessage: async () => final as Anthropic.Message,
        };
      },
    },
  };
  return { client, calls };
}

const textDelta = (text: string) =>
  ({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } }) as Anthropic.MessageStreamEvent;

describe('Adaptador da Anthropic', () => {
  it('traduz o formato do serviço: system no topo, tool_use e tool_result', () => {
    const messages: AiMessage[] = [
      { role: 'system', content: 'regras' },
      { role: 'assistant', content: 'resposta antiga solta' },
      { role: 'user', content: 'Como foi a semana?' },
      { role: 'assistant', content: '', toolCalls: [{ id: 't1', name: 'get_history', arguments: '{"from":"2026-12-01"}' }, { id: 't2', name: 'get_progress', arguments: 'quebrado' }] },
      { role: 'tool', toolCallId: 't1', name: 'get_history', content: '3 treinos' },
      { role: 'tool', toolCallId: 't2', name: 'get_progress', content: 'Erro' },
    ];
    const { system, messages: out } = toAnthropicMessages(messages);
    expect(system).toBe('regras');
    expect(out).toEqual([
      { role: 'user', content: [{ type: 'text', text: 'Como foi a semana?' }] },
      {
        role: 'assistant',
        content: [
          { type: 'tool_use', id: 't1', name: 'get_history', input: { from: '2026-12-01' } },
          { type: 'tool_use', id: 't2', name: 'get_progress', input: {} },
        ],
      },
      {
        role: 'user',
        content: [
          { type: 'tool_result', tool_use_id: 't1', content: '3 treinos' },
          { type: 'tool_result', tool_use_id: 't2', content: 'Erro' },
        ],
      },
    ]);
  });

  it('stream de texto, ferramentas, uso e corpo da requisição', async () => {
    const { client, calls } = fakeClient([textDelta('Vou '), textDelta('olhar.')], {
      stop_reason: 'tool_use',
      content: [
        { type: 'text', text: 'Vou olhar.', citations: null },
        { type: 'tool_use', id: 'tu_1', name: 'get_history', input: { from: '2026-12-01' } },
      ] as Anthropic.ContentBlock[],
      usage: { input_tokens: 800, output_tokens: 25, cache_read_input_tokens: 200 } as Anthropic.Usage,
    });
    const provider = new AnthropicProvider({ apiKey: null, model: 'claude-haiku-5-5', client });
    const events = await collect(
      provider.chat([{ role: 'system', content: 'regras' }, { role: 'user', content: 'oi' }], [{ name: 'get_history', description: 'd', parameters: { type: 'object' } }], { toolChoice: 'none', maxTokens: 900 }),
    );
    expect(events).toEqual([
      { type: 'text', delta: 'Vou ' },
      { type: 'text', delta: 'olhar.' },
      { type: 'tool_calls', calls: [{ id: 'tu_1', name: 'get_history', arguments: '{"from":"2026-12-01"}' }] },
      { type: 'done', finishReason: 'tool_use', usage: { inputTokens: 1000, outputTokens: 25 } },
    ]);
    expect(calls[0]).toMatchObject({
      model: 'claude-haiku-5-5',
      max_tokens: 900,
      system: 'regras',
      output_config: { effort: 'low' },
      tool_choice: { type: 'none' },
      tools: [{ name: 'get_history', description: 'd', input_schema: { type: 'object' } }],
    });
  });

  it('erros do SDK viram os erros do Coach', async () => {
    const limited = new Anthropic.RateLimitError(429, {}, 'rate', new Headers({ 'retry-after': '7' }));
    const p1 = new AnthropicProvider({ apiKey: null, model: 'm', client: fakeClient([], {}, limited).client });
    await expect(collect(p1.chat([{ role: 'user', content: 'oi' }], []))).rejects.toMatchObject({ constructor: AiRateLimitError, retryAfterSec: 7 });

    const server = Anthropic.APIError.generate(529, {}, 'overloaded', new Headers());
    const p2 = new AnthropicProvider({ apiKey: null, model: 'm', client: fakeClient([], {}, server).client });
    await expect(collect(p2.chat([{ role: 'user', content: 'oi' }], []))).rejects.toBeInstanceOf(AiProviderError);

    const p3 = new AnthropicProvider({ apiKey: null, model: 'm', client: fakeClient([], {}, new Anthropic.APIUserAbortError()).client });
    await expect(collect(p3.chat([{ role: 'user', content: 'oi' }], []))).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('sem chave fica desligado', () => {
    expect(new AnthropicProvider({ apiKey: null, model: 'm' }).configured).toBe(false);
    expect(new AnthropicProvider({ apiKey: 'sk-ant', model: 'm' }).configured).toBe(true);
  });
});

class Scripted implements AiProvider {
  calls = 0;
  constructor(
    readonly name: string,
    readonly configured: boolean,
    private readonly script: () => AsyncGenerator<AiStreamEvent>,
    readonly model = `${name}-model`,
  ) {}
  chat() {
    this.calls += 1;
    return this.script();
  }
}

describe('Provedor de reserva', () => {
  const ok = (text: string) =>
    async function* () {
      yield { type: 'text', delta: text } as AiStreamEvent;
      yield { type: 'done', finishReason: 'stop' } as AiStreamEvent;
    };
  const fails = (err: Error) =>
    // eslint-disable-next-line require-yield
    async function* (): AsyncGenerator<AiStreamEvent> {
      throw err;
    };

  it('limite ou erro do principal antes de responder: a reserva responde', async () => {
    for (const err of [new AiRateLimitError(30), new AiProviderError('500', 500)]) {
      const backup = new Scripted('anthropic', true, ok('da reserva'));
      const provider = new FallbackProvider(new Scripted('groq', true, fails(err)), backup);
      const events = await collect(provider.chat([], []));
      expect(events).toEqual([
        { type: 'text', delta: 'da reserva' },
        { type: 'done', finishReason: 'stop', provider: 'anthropic' },
      ]);
    }
  });

  it('principal ok: a reserva nem é chamada; falha no meio do texto sobe', async () => {
    const backup = new Scripted('anthropic', true, ok('x'));
    const provider = new FallbackProvider(new Scripted('groq', true, ok('do groq')), backup);
    expect((await collect(provider.chat([], []))).at(-1)).toMatchObject({ provider: 'groq' });
    expect(backup.calls).toBe(0);

    const midway = new FallbackProvider(
      new Scripted('groq', true, async function* () {
        yield { type: 'text', delta: 'meia' } as AiStreamEvent;
        throw new AiProviderError('caiu');
      }),
      backup,
    );
    await expect(collect(midway.chat([], []))).rejects.toBeInstanceOf(AiProviderError);
    expect(backup.calls).toBe(0);
  });

  it('principal sem chave: usa a reserva direto e mostra o nome dela', async () => {
    const provider = new FallbackProvider(new Scripted('groq', false, fails(new Error('não'))), new Scripted('anthropic', true, ok('oi')));
    expect(provider.configured).toBe(true);
    expect(provider.name).toBe('anthropic');
    expect((await collect(provider.chat([], []))).at(-1)).toMatchObject({ provider: 'anthropic' });
  });

  it('configuração: AI_FALLBACK_PROVIDER monta a reserva com a própria chave', () => {
    const s = readAiSettings({ GROQ_API_KEY: 'g', AI_FALLBACK_PROVIDER: 'Anthropic', ANTHROPIC_API_KEY: 'a' });
    expect(s.fallback).toEqual({ provider: 'anthropic', model: 'claude-haiku-5-5', baseUrl: 'https://api.groq.com/openai/v1', apiKey: 'a' });
    expect(createAiProvider(s)).toBeInstanceOf(FallbackProvider);
    expect(describeAi(s)).toMatchObject({ configured: true, primaryConfigured: true, fallback: { provider: 'anthropic', configured: true, keyEnv: 'ANTHROPIC_API_KEY' } });

    const anthropicOnly = readAiSettings({ AI_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'a' });
    expect(anthropicOnly).toMatchObject({ provider: 'anthropic', model: 'claude-haiku-5-5', apiKey: 'a', fallback: null });
    expect(createAiProvider(anthropicOnly)).toBeInstanceOf(AnthropicProvider);

    expect(readAiSettings({ AI_FALLBACK_PROVIDER: 'groq' }).fallback).toBeNull();
    expect(JSON.stringify(describeAi(s))).not.toMatch(/"(a|g)"/);
  });
});
