import { TrainingDomainService } from '../training-domain/training-domain.service';
import { callTool, listTools } from './mcp.tools';

/**
 * Núcleo JSON-RPC do servidor MCP (fase 3), sem estado: initialize, ping,
 * tools/list e tools/call. O transporte Streamable HTTP fica no
 * McpController (POST /mcp com respostas application/json, sem sessão).
 *
 * Feito sem o pacote @modelcontextprotocol/sdk porque instalar dependência é
 * passo do dono do projeto; o protocolo usado aqui é pequeno e segue a
 * especificação. Trocar pelo SDK depois mexe só no controller e neste arquivo:
 * as ferramentas (mcp.tools.ts) continuam iguais.
 */

export const SUPPORTED_PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
export const SERVER_INFO = { name: 'loadup', title: 'Loadup', version: '1.0.0' };

const INSTRUCTIONS =
  'Servidor do Loadup, app de treino de força para um atleta de boxe. Antes de montar ou ajustar treinos, chame get_training_plan (metodologia e plano). ' +
  'Exercícios dentro de um treino têm um _id interno (get_workout); exercícios do catálogo têm outro id (list_exercises), usado em get_progress e get_suggestion. ' +
  'Datas são YYYY-MM-DD no fuso de São Paulo. Peça confirmação antes de ferramentas que apagam ou substituem dados.';

export interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: unknown;
  params?: unknown;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

export const RPC = { PARSE: -32700, INVALID_REQUEST: -32600, METHOD_NOT_FOUND: -32601, INVALID_PARAMS: -32602, INTERNAL: -32603 };

const error = (id: JsonRpcResponse['id'], code: number, message: string): JsonRpcResponse => ({ jsonrpc: '2.0', id, error: { code, message } });

export function negotiateVersion(requested: unknown): string {
  return typeof requested === 'string' && SUPPORTED_PROTOCOL_VERSIONS.includes(requested) ? requested : SUPPORTED_PROTOCOL_VERSIONS[0];
}

/** Uma mensagem. Notificações (sem id) não têm resposta: devolve null. */
export async function handleMessage(
  message: unknown,
  ctx: { domain: TrainingDomainService; userId: string },
): Promise<JsonRpcResponse | null> {
  if (!message || typeof message !== 'object' || Array.isArray(message)) return error(null, RPC.INVALID_REQUEST, 'Mensagem JSON-RPC inválida');
  const req = message as JsonRpcRequest;
  const isNotification = !('id' in req) || req.id === undefined;
  const id = isNotification ? null : (req.id as JsonRpcResponse['id']);
  if (req.jsonrpc !== '2.0' || typeof req.method !== 'string') {
    // Resposta de um pedido nosso (não fazemos nenhum) ou lixo: ignora respostas, recusa o resto.
    if (!('method' in req) && ('result' in req || 'error' in req)) return null;
    return error(id, RPC.INVALID_REQUEST, 'Mensagem JSON-RPC inválida');
  }
  if (isNotification) return null; // notifications/initialized, cancelled etc.
  const params = (req.params && typeof req.params === 'object' ? req.params : {}) as Record<string, unknown>;

  switch (req.method) {
    case 'initialize':
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: negotiateVersion(params.protocolVersion),
          capabilities: { tools: { listChanged: false } },
          serverInfo: SERVER_INFO,
          instructions: INSTRUCTIONS,
        },
      };
    case 'ping':
      return { jsonrpc: '2.0', id, result: {} };
    case 'tools/list':
      return { jsonrpc: '2.0', id, result: { tools: listTools() } };
    case 'tools/call': {
      if (typeof params.name !== 'string') return error(id, RPC.INVALID_PARAMS, 'params.name é obrigatório');
      try {
        const result = await callTool(ctx.domain, ctx.userId, params.name, params.arguments);
        if (!result) return error(id, RPC.INVALID_PARAMS, `Ferramenta desconhecida: ${params.name}`);
        return { jsonrpc: '2.0', id, result };
      } catch {
        return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: 'Erro interno ao executar a ferramenta' }], isError: true } };
      }
    }
    case 'resources/list':
      return { jsonrpc: '2.0', id, result: { resources: [] } };
    case 'prompts/list':
      return { jsonrpc: '2.0', id, result: { prompts: [] } };
    default:
      return error(id, RPC.METHOD_NOT_FOUND, `Método não suportado: ${req.method}`);
  }
}
