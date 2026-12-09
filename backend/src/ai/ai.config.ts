import { Logger } from '@nestjs/common';
import { AiNotConfiguredError, AiProvider, AiStreamEvent } from './providers/ai-provider';
import { AnthropicProvider, DEFAULT_ANTHROPIC_MODEL } from './providers/anthropic.provider';
import { FallbackProvider } from './providers/fallback.provider';
import { OpenAiCompatibleProvider } from './providers/openai-compatible.provider';

/**
 * Configuração do Coach (fase 4), toda com padrão seguro: sem chave o app
 * funciona e o Coach diz "Coach ainda não configurado".
 *
 * - AI_PROVIDER: groq (padrão) | openai (qualquer compatível, com AI_BASE_URL) | anthropic
 * - AI_MODEL: padrão openai/gpt-oss-120b (groq/openai) ou claude-haiku-5-5 (anthropic)
 * - Chaves, só no Render e nunca no PWA: GROQ_API_KEY (groq), ANTHROPIC_API_KEY
 *   (anthropic), AI_API_KEY (openai)
 * - AI_BASE_URL: padrão https://api.groq.com/openai/v1
 * - AI_FALLBACK_PROVIDER / AI_FALLBACK_MODEL: reserva usada quando o principal
 *   bate no limite ou falha antes de responder (vazio = sem reserva)
 * - AI_DAILY_LIMIT: perguntas por usuário por dia (SP), padrão 20
 */
export interface AiProviderSettings {
  provider: string;
  model: string;
  baseUrl: string;
  apiKey: string | null;
}

export interface AiSettings extends AiProviderSettings {
  dailyLimit: number;
  fallback?: AiProviderSettings | null;
}

export const DEFAULT_AI_MODEL = 'openai/gpt-oss-120b';
export const DEFAULT_GROQ_BASE_URL = 'https://api.groq.com/openai/v1';
export const DEFAULT_DAILY_LIMIT = 20;
const MAX_DAILY_LIMIT = 500;

const KNOWN_PROVIDERS = ['groq', 'openai', 'anthropic'];

/** Nome da variável com a chave de cada provedor (para diagnóstico, nunca o valor). */
export function keyEnvFor(provider: string): string {
  if (provider === 'groq') return 'GROQ_API_KEY';
  if (provider === 'anthropic') return 'ANTHROPIC_API_KEY';
  return 'AI_API_KEY';
}

function defaultModelFor(provider: string): string {
  return provider === 'anthropic' ? DEFAULT_ANTHROPIC_MODEL : DEFAULT_AI_MODEL;
}

export function readAiSettings(env: Record<string, string | undefined> = process.env): AiSettings {
  const str = (key: string) => (env[key] ?? '').trim();
  const provider = (str('AI_PROVIDER') || 'groq').toLowerCase();
  const limit = Number.parseInt(str('AI_DAILY_LIMIT'), 10);
  const fallbackProvider = str('AI_FALLBACK_PROVIDER').toLowerCase();
  return {
    provider,
    model: str('AI_MODEL') || defaultModelFor(provider),
    baseUrl: str('AI_BASE_URL') || DEFAULT_GROQ_BASE_URL,
    apiKey: str(keyEnvFor(provider)) || null,
    dailyLimit:
      Number.isFinite(limit) && limit > 0 ? Math.min(limit, MAX_DAILY_LIMIT) : DEFAULT_DAILY_LIMIT,
    fallback:
      fallbackProvider && fallbackProvider !== provider
        ? {
            provider: fallbackProvider,
            model: str('AI_FALLBACK_MODEL') || defaultModelFor(fallbackProvider),
            baseUrl:
              fallbackProvider === 'groq'
                ? DEFAULT_GROQ_BASE_URL
                : str('AI_FALLBACK_BASE_URL') || str('AI_BASE_URL') || DEFAULT_GROQ_BASE_URL,
            apiKey: str(keyEnvFor(fallbackProvider)) || null,
          }
        : null,
  };
}

function describeOne(s: AiProviderSettings) {
  return {
    configured: KNOWN_PROVIDERS.includes(s.provider) && Boolean(s.apiKey),
    provider: s.provider,
    model: s.model,
    keyEnv: keyEnvFor(s.provider),
  };
}

/**
 * Resumo sem segredo para o /health e o log de boot: diz se o Coach está
 * ligado e qual variável ele espera, para diagnosticar "não configurado".
 */
export function describeAi(settings: AiSettings) {
  const primary = describeOne(settings);
  const fallback = settings.fallback ? describeOne(settings.fallback) : null;
  return {
    ...primary,
    configured: primary.configured || Boolean(fallback?.configured),
    primaryConfigured: primary.configured,
    fallback,
  };
}

/** Provedor que nunca responde: AI_PROVIDER desconhecido. */
class UnconfiguredProvider implements AiProvider {
  readonly configured = false;
  constructor(
    readonly name: string,
    readonly model: string,
  ) {}
  // eslint-disable-next-line require-yield
  async *chat(): AsyncGenerator<AiStreamEvent> {
    throw new AiNotConfiguredError();
  }
}

function createOne(s: AiProviderSettings): AiProvider {
  switch (s.provider) {
    case 'groq':
    case 'openai':
      return new OpenAiCompatibleProvider({
        name: s.provider,
        baseUrl: s.baseUrl,
        apiKey: s.apiKey,
        model: s.model,
      });
    case 'anthropic':
      return new AnthropicProvider({ apiKey: s.apiKey, model: s.model });
    default:
      new Logger('AiProvider').warn(`AI_PROVIDER=${s.provider} sem adaptador: Coach desligado`);
      return new UnconfiguredProvider(s.provider, s.model);
  }
}

export function createAiProvider(settings: AiSettings): AiProvider {
  const primary = createOne(settings);
  return settings.fallback ? new FallbackProvider(primary, createOne(settings.fallback)) : primary;
}
