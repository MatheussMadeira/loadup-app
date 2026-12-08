import { Logger } from '@nestjs/common';
import { AiNotConfiguredError, AiProvider, AiStreamEvent } from './providers/ai-provider';
import { OpenAiCompatibleProvider } from './providers/openai-compatible.provider';

/**
 * Configuração do Coach (fase 4), toda com padrão seguro: sem chave o app
 * funciona e o Coach diz "Coach ainda não configurado".
 *
 * - AI_PROVIDER: groq (padrão) | openai (qualquer compatível, com AI_BASE_URL)
 * - AI_MODEL: padrão openai/gpt-oss-120b (tool use e bom português no Groq)
 * - GROQ_API_KEY (groq) ou AI_API_KEY (openai): só no Render, nunca no PWA
 * - AI_BASE_URL: padrão https://api.groq.com/openai/v1
 * - AI_DAILY_LIMIT: perguntas por usuário por dia (SP), padrão 20
 */
export interface AiSettings {
  provider: string;
  model: string;
  baseUrl: string;
  apiKey: string | null;
  dailyLimit: number;
}

export const DEFAULT_AI_MODEL = 'openai/gpt-oss-120b';
export const DEFAULT_GROQ_BASE_URL = 'https://api.groq.com/openai/v1';
export const DEFAULT_DAILY_LIMIT = 20;
const MAX_DAILY_LIMIT = 500;

const KNOWN_PROVIDERS = ['groq', 'openai'];

/** Nome da variável com a chave de cada provedor (para diagnóstico, nunca o valor). */
export function keyEnvFor(provider: string): string {
  return provider === 'groq' ? 'GROQ_API_KEY' : 'AI_API_KEY';
}

export function readAiSettings(env: Record<string, string | undefined> = process.env): AiSettings {
  const str = (key: string) => (env[key] ?? '').trim();
  const provider = (str('AI_PROVIDER') || 'groq').toLowerCase();
  const limit = Number.parseInt(str('AI_DAILY_LIMIT'), 10);
  const apiKey = str(keyEnvFor(provider));
  return {
    provider,
    model: str('AI_MODEL') || DEFAULT_AI_MODEL,
    baseUrl: str('AI_BASE_URL') || DEFAULT_GROQ_BASE_URL,
    apiKey: apiKey || null,
    dailyLimit:
      Number.isFinite(limit) && limit > 0 ? Math.min(limit, MAX_DAILY_LIMIT) : DEFAULT_DAILY_LIMIT,
  };
}

/**
 * Resumo sem segredo para o /health e o log de boot: diz se o Coach está
 * ligado e qual variável ele espera, para diagnosticar "não configurado".
 */
export function describeAi(settings: AiSettings) {
  return {
    configured: KNOWN_PROVIDERS.includes(settings.provider) && Boolean(settings.apiKey),
    provider: settings.provider,
    model: settings.model,
    keyEnv: keyEnvFor(settings.provider),
  };
}

/** Provedor que nunca responde: AI_PROVIDER desconhecido (ex.: anthropic sem o adaptador). */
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

export function createAiProvider(settings: AiSettings): AiProvider {
  switch (settings.provider) {
    case 'groq':
    case 'openai':
      return new OpenAiCompatibleProvider({
        name: settings.provider,
        baseUrl: settings.baseUrl,
        apiKey: settings.apiKey,
        model: settings.model,
      });
    default:
      new Logger('AiProvider').warn(
        `AI_PROVIDER=${settings.provider} sem adaptador: Coach desligado`,
      );
      return new UnconfiguredProvider(settings.provider, settings.model);
  }
}
