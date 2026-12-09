import { callTool, MCP_TOOLS } from '../mcp/mcp.tools';
import { TrainingDomainService } from '../training-domain/training-domain.service';
import { AiToolDef } from './providers/ai-provider';

/**
 * Ferramentas do Coach. As de leitura são as mesmas do MCP (mesma validação
 * e mesma regra de negócio). A única de escrita é uma proposta: o servidor
 * guarda e o app mostra o cartão de confirmação; nada muda sem o "Trocar".
 */

export const COACH_READ_TOOLS = [
  'get_training_plan',
  'get_workout',
  'get_history',
  'get_progress',
  'list_exercises',
  'get_suggestion',
  'get_punchup_progress',
  'get_punchup_history',
  'list_punchup_sessions',
  'get_punchup_session',
] as const;
export const PROPOSE_REPLACE = 'propose_replace_exercise';

/** Resultado de ferramenta com teto: a cota de tokens por minuto do Groq é pequena. */
export const MAX_TOOL_RESULT_CHARS = 6000;

const OBJECT_ID = '^[a-fA-F0-9]{24}$';

export function coachToolDefs(): AiToolDef[] {
  const read = COACH_READ_TOOLS.map((name) => {
    const tool = MCP_TOOLS.find((t) => t.name === name)!;
    // get_training_plan repete a metodologia do prompt: descrição ajustada.
    const description =
      name === 'get_training_plan'
        ? 'Plano atual completo (fila de treinos e cada treino). A metodologia já está no prompt.'
        : name === 'get_history'
          ? 'Sessões feitas num intervalo além dos 14 dias do resumo: séries, cargas, reps, RIR e notas.'
          : tool.description;
    return { name, description, parameters: tool.inputSchema };
  });
  return [
    ...read,
    {
      name: PROPOSE_REPLACE,
      description:
        'Propõe trocar um exercício do treino por outro, mantendo posição e séries. Não altera nada: o app mostra um cartão "Manter / Trocar" ao usuário. Use os ids do treino de hoje (ou de get_workout). A troca vale para o treino, também nas próximas vezes.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['workoutId', 'exerciseId', 'newExercise'],
        properties: {
          workoutId: { type: 'string', pattern: OBJECT_ID, description: 'Id do treino.' },
          exerciseId: {
            type: 'string',
            description: 'exerciseId do exercício a trocar, dentro do treino.',
          },
          newExercise: {
            type: 'string',
            minLength: 1,
            maxLength: 80,
            description: 'Nome do novo exercício, ex.: "Leg press".',
          },
          newExerciseId: {
            type: 'string',
            pattern: OBJECT_ID,
            description: 'Opcional: id do novo exercício (list_exercises).',
          },
        },
      },
    },
  ];
}

/** Rótulo do indicador de leitura na conversa ("leu seu histórico de 14 dias"). */
export function toolLabel(name: string, args: Record<string, unknown> = {}): string {
  switch (name) {
    case 'get_history': {
      const from = typeof args.from === 'string' ? Date.parse(args.from) : NaN;
      const to = typeof args.to === 'string' ? Date.parse(args.to) : Date.now();
      const days = Number.isNaN(from) ? 30 : Math.max(1, Math.round((to - from) / 86_400_000) + 1);
      return `leu seu histórico de ${days} dias`;
    }
    case 'get_progress':
      return 'leu a evolução do exercício';
    case 'get_workout':
      return 'leu o treino';
    case 'list_exercises':
      return 'procurou exercícios';
    case 'get_training_plan':
      return 'leu o plano';
    case 'get_suggestion':
      return 'leu a sugestão de carga';
    case 'get_punchup_progress':
      return 'leu seu progresso no PunchUp';
    case 'get_punchup_history':
      return 'leu suas sessões do PunchUp';
    case 'list_punchup_sessions':
    case 'get_punchup_session':
      return 'leu as sessões do PunchUp';
    case PROPOSE_REPLACE:
      return 'propôs uma troca';
    default:
      return 'consultou seus dados';
  }
}

export function parseToolArgs(raw: string): Record<string, unknown> | null {
  if (!raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** Executa uma ferramenta de leitura e devolve o texto para o modelo (com teto). */
export async function runReadTool(
  domain: TrainingDomainService,
  userId: string,
  name: string,
  args: Record<string, unknown>,
): Promise<string> {
  if (!(COACH_READ_TOOLS as readonly string[]).includes(name))
    return `Ferramenta desconhecida: ${name}`;
  const result = await callTool(domain, userId, name, args);
  if (!result) return `Ferramenta desconhecida: ${name}`;
  const text = result.content.map((c) => c.text).join('\n');
  const prefixed = result.isError ? `Erro: ${text}` : text;
  return prefixed.length > MAX_TOOL_RESULT_CHARS
    ? `${prefixed.slice(0, MAX_TOOL_RESULT_CHARS)}… (cortado)`
    : prefixed;
}
