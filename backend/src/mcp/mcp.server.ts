import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from '@modelcontextprotocol/sdk/types.js';
import { TrainingDomainService } from '../training-domain/training-domain.service';
import { callTool, listTools } from './mcp.tools';

/**
 * Servidor MCP (fase 3) sobre o SDK oficial (@modelcontextprotocol/sdk).
 *
 * Usa o Server de baixo nível em vez do McpServer porque as ferramentas
 * já têm JSON Schema próprio e validação pelos DTOs da API (mcp.tools.ts);
 * o McpServer exigiria reescrever tudo em zod. Um servidor por requisição:
 * o transporte é sem sessão (ver McpController).
 */

export const SERVER_INFO = { name: 'loadup', title: 'Loadup', version: '1.0.0' };

export const INSTRUCTIONS =
  'Servidor do Loadup, app de treino de força para um atleta de boxe. Antes de montar ou ajustar treinos, chame get_training_plan (metodologia e plano). ' +
  'Exercícios dentro de um treino têm um _id interno (get_workout); exercícios do catálogo têm outro id (list_exercises), usado em get_progress e get_suggestion. ' +
  'Datas são YYYY-MM-DD no fuso de São Paulo. Peça confirmação antes de ferramentas que apagam ou substituem dados. ' +
  'PunchUp (boxe em casa): antes de ajustar sessões ou modelos de round, chame get_punchup_methodology; upsert_round_template e update_punchup_session pedem confirmação.';

export function createMcpServer(ctx: { domain: TrainingDomainService; userId: string }): Server {
  const server = new Server(SERVER_INFO, {
    capabilities: { tools: { listChanged: false } },
    instructions: INSTRUCTIONS,
  });

  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: listTools() as never }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    let result: Awaited<ReturnType<typeof callTool>>;
    try {
      result = await callTool(ctx.domain, ctx.userId, name, args);
    } catch {
      return {
        content: [{ type: 'text', text: 'Erro interno ao executar a ferramenta' }],
        isError: true,
      };
    }
    if (!result) throw new McpError(ErrorCode.InvalidParams, `Ferramenta desconhecida: ${name}`);
    return result as never;
  });

  return server;
}
