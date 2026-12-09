import { readAiSettings, createAiProvider, describeAi, DEFAULT_AI_MODEL, DEFAULT_DAILY_LIMIT } from '../src/ai/ai.config';
import { AiNotConfiguredError, AiProviderError, AiRateLimitError, AiStreamEvent } from '../src/ai/providers/ai-provider';
import { OpenAiCompatibleProvider, retryAfterSeconds } from '../src/ai/providers/openai-compatible.provider';
import { sseData } from '../src/ai/providers/sse';

/** Fase 4: provedor compatível com OpenAI (Groq) via fetch, sem rede de verdade. */

function stream(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const c of chunks) controller.enqueue(encoder.encode(c));
      controller.close();
    },
  });
}

const sse = (...objects: unknown[]) => [...objects.map((o) => `data: ${JSON.stringify(o)}\n\n`), 'data: [DONE]\n\n'];

function okResponse(chunks: string[], headers: Record<string, string> = {}) {
  return new Response(stream(chunks), { status: 200, headers: { 'content-type': 'text/event-stream', ...headers } });
}

async function collect(iterable: AsyncIterable<AiStreamEvent>) {
  const out: AiStreamEvent[] = [];
  for await (const e of iterable) out.push(e);
  return out;
}

function provider(fetchImpl: jest.Mock, apiKey: string | null = 'k') {
  return new OpenAiCompatibleProvider({ name: 'groq', baseUrl: 'https://api.test/v1/', apiKey, model: 'm', fetchImpl, sleep: async () => undefined });
}

describe('Provedor de IA compatível com OpenAI', () => {
  it('stream de texto e corpo da requisição no formato OpenAI', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(
      okResponse(sse({ choices: [{ delta: { content: 'Pode' } }] }, { choices: [{ delta: { content: ' fazer.' }, finish_reason: 'stop' }] }), {
        'x-ratelimit-remaining-tokens': '7000',
      }),
    );
    const events = await collect(
      provider(fetchImpl).chat(
        [
          { role: 'system', content: 'sys' },
          { role: 'user', content: 'oi' },
        ],
        [{ name: 'get_history', description: 'd', parameters: { type: 'object' } }],
        { maxTokens: 100 },
      ),
    );
    expect(events).toEqual([
      { type: 'text', delta: 'Pode' },
      { type: 'text', delta: ' fazer.' },
      { type: 'done', finishReason: 'stop' },
    ]);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api.test/v1/chat/completions');
    expect(init.headers.Authorization).toBe('Bearer k');
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ model: 'm', stream: true, max_tokens: 100, tool_choice: 'auto' });
    expect(body.tools[0]).toEqual({ type: 'function', function: { name: 'get_history', description: 'd', parameters: { type: 'object' } } });
  });

  it('mede os tokens: pede include_usage e lê o uso do último chunk (ou x_groq.usage)', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(
      okResponse(sse({ choices: [{ delta: { content: 'Oi' }, finish_reason: 'stop' }] }, { choices: [], usage: { prompt_tokens: 1200, completion_tokens: 40 } })),
    );
    const events = await collect(provider(fetchImpl).chat([{ role: 'user', content: 'oi' }], []));
    expect(events.at(-1)).toEqual({ type: 'done', finishReason: 'stop', usage: { inputTokens: 1200, outputTokens: 40 } });
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body).stream_options).toEqual({ include_usage: true });

    const groq = jest.fn().mockResolvedValue(
      okResponse(sse({ choices: [{ delta: {}, finish_reason: 'stop' }], x_groq: { usage: { prompt_tokens: 9, completion_tokens: 3 } } })),
    );
    const groqEvents = await collect(provider(groq).chat([{ role: 'user', content: 'oi' }], []));
    expect(groqEvents.at(-1)).toMatchObject({ usage: { inputTokens: 9, outputTokens: 3 } });
  });

  it('junta as chamadas de ferramenta que chegam em pedaços', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(
      okResponse(
        sse(
          { choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'get_', arguments: '{"fr' } }] } }] },
          { choices: [{ delta: { tool_calls: [{ index: 0, function: { name: 'history', arguments: 'om":"2026-12-01"}' } }] } }] },
          { choices: [{ delta: {}, finish_reason: 'tool_calls' }] },
        ),
      ),
    );
    const events = await collect(provider(fetchImpl).chat([{ role: 'user', content: 'x' }], []));
    expect(events).toEqual([
      { type: 'tool_calls', calls: [{ id: 'c1', name: 'get_history', arguments: '{"from":"2026-12-01"}' }] },
      { type: 'done', finishReason: 'tool_calls' },
    ]);
  });

  it('manda o resultado da ferramenta e as chamadas do assistente no formato OpenAI', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(okResponse(sse({ choices: [{ delta: { content: 'ok' } }] })));
    await collect(
      provider(fetchImpl).chat(
        [
          { role: 'assistant', content: '', toolCalls: [{ id: 'c1', name: 'get_workout', arguments: '' }] },
          { role: 'tool', toolCallId: 'c1', name: 'get_workout', content: '{}' },
        ],
        [],
      ),
    );
    const body = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(body.messages).toEqual([
      { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'get_workout', arguments: '{}' } }] },
      { role: 'tool', tool_call_id: 'c1', content: '{}' },
    ]);
    expect(body.tools).toBeUndefined();
  });

  it('429: tenta de novo uma vez depois de esperar (com teto)', async () => {
    const sleep = jest.fn().mockResolvedValue(undefined);
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(new Response('{}', { status: 429, headers: { 'retry-after': '30' } }))
      .mockResolvedValueOnce(okResponse(sse({ choices: [{ delta: { content: 'ok' } }] })));
    const p = new OpenAiCompatibleProvider({ name: 'groq', baseUrl: 'https://api.test/v1', apiKey: 'k', model: 'm', fetchImpl, sleep, maxRetryWaitMs: 3000 });
    const events = await collect(p.chat([{ role: 'user', content: 'x' }], []));
    expect(events[0]).toEqual({ type: 'text', delta: 'ok' });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(3000);
  });

  it('429 de novo vira AiRateLimitError com a mensagem amigável', async () => {
    const fetchImpl = jest.fn().mockImplementation(async () => new Response('{}', { status: 429, headers: { 'retry-after': '12' } }));
    const error = await collect(provider(fetchImpl).chat([{ role: 'user', content: 'x' }], [])).catch((e) => e);
    expect(error).toBeInstanceOf(AiRateLimitError);
    expect(error.message).toBe('Limite de perguntas por agora, tente em alguns minutos');
    expect(error.retryAfterSec).toBe(12);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('erro HTTP e erro de rede viram AiProviderError', async () => {
    const http = jest.fn().mockResolvedValue(new Response('boom', { status: 500 }));
    await expect(collect(provider(http).chat([{ role: 'user', content: 'x' }], []))).rejects.toBeInstanceOf(AiProviderError);
    const net = jest.fn().mockRejectedValue(new TypeError('fetch failed'));
    await expect(collect(provider(net).chat([{ role: 'user', content: 'x' }], []))).rejects.toBeInstanceOf(AiProviderError);
  });

  it('sem chave: não chama a rede', async () => {
    const fetchImpl = jest.fn();
    const p = provider(fetchImpl, null);
    expect(p.configured).toBe(false);
    await expect(collect(p.chat([{ role: 'user', content: 'x' }], []))).rejects.toBeInstanceOf(AiNotConfiguredError);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('retry-after em segundos ou data; ausente = null', () => {
    expect(retryAfterSeconds(new Headers({ 'retry-after': '7' }))).toBe(7);
    expect(retryAfterSeconds(new Headers())).toBeNull();
    const inTen = new Date(Date.now() + 10_000).toUTCString();
    expect(retryAfterSeconds(new Headers({ 'retry-after': inTen }))).toBeGreaterThanOrEqual(9);
  });

  it('SSE com linha partida entre pedaços e CRLF', async () => {
    const out: string[] = [];
    for await (const d of sseData(stream(['data: {"a"', ':1}\r\n\r\nda', 'ta: [DONE]\n']))) out.push(d);
    expect(out).toEqual(['{"a":1}', '[DONE]']);
  });
});

describe('Configuração do Coach', () => {
  it('padrões seguros sem nenhuma variável', () => {
    const s = readAiSettings({});
    expect(s).toEqual({ provider: 'groq', model: DEFAULT_AI_MODEL, baseUrl: 'https://api.groq.com/openai/v1', apiKey: null, dailyLimit: DEFAULT_DAILY_LIMIT, fallback: null });
    expect(createAiProvider(s).configured).toBe(false);
  });

  it('GROQ_API_KEY liga o Groq; limite diário inválido cai no padrão', () => {
    const s = readAiSettings({ GROQ_API_KEY: ' gsk ', AI_DAILY_LIMIT: 'abc', AI_MODEL: 'x/y' });
    expect(s.apiKey).toBe('gsk');
    expect(s.model).toBe('x/y');
    expect(s.dailyLimit).toBe(DEFAULT_DAILY_LIMIT);
    expect(createAiProvider(s).configured).toBe(true);
    expect(readAiSettings({ AI_DAILY_LIMIT: '5' }).dailyLimit).toBe(5);
  });

  it('openai usa AI_API_KEY e AI_BASE_URL; anthropic usa só ANTHROPIC_API_KEY', () => {
    const s = readAiSettings({ AI_PROVIDER: 'openai', AI_API_KEY: 'k', AI_BASE_URL: 'https://outro/v1', GROQ_API_KEY: 'ignorada' });
    expect(s).toMatchObject({ provider: 'openai', apiKey: 'k', baseUrl: 'https://outro/v1' });
    const anthropic = createAiProvider(readAiSettings({ AI_PROVIDER: 'anthropic', AI_API_KEY: 'k' }));
    expect(anthropic.configured).toBe(false);
  });

  it('describeAi diz o que falta sem expor a chave', () => {
    expect(describeAi(readAiSettings({}))).toEqual({ configured: false, primaryConfigured: false, provider: 'groq', model: DEFAULT_AI_MODEL, keyEnv: 'GROQ_API_KEY', fallback: null });
    const on = describeAi(readAiSettings({ GROQ_API_KEY: 'gsk_segredo' }));
    expect(on.configured).toBe(true);
    expect(JSON.stringify(on)).not.toContain('gsk_segredo');
    expect(describeAi(readAiSettings({ AI_PROVIDER: 'groqq', GROQ_API_KEY: 'k' }))).toMatchObject({ configured: false, keyEnv: 'AI_API_KEY' });
  });
});
