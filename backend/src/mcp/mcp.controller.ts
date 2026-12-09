import { All, Controller, Logger, Post, Req, Res } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request, Response } from 'express';
import { parseCorsOrigins } from '../app.setup';
import { TrainingDomainService } from '../training-domain/training-domain.service';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createMcpServer } from './mcp.server';
import { publicBaseUrl } from './public-url';

/** Origens de navegador aceitas no /mcp (os clientes MCP chamam do servidor, sem Origin). */
const CLAUDE_ORIGINS = ['https://claude.ai', 'https://claude.com'];

/**
 * Transporte Streamable HTTP do MCP em /mcp pelo SDK oficial, sem sessão:
 * cada POST traz uma mensagem (ou um lote) JSON-RPC e recebe a resposta em
 * JSON. O SDK valida Accept, Content-Type e MCP-Protocol-Version. GET (stream
 * SSE) e DELETE (fim de sessão) não são usados: 405.
 *
 * Autenticação: Bearer emitido pelo OAuth do conector (client mcp:*). Sem
 * token válido: 401 com WWW-Authenticate apontando os metadados do recurso.
 */
@Controller('mcp')
export class McpController {
  private readonly logger = new Logger(McpController.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly domain: TrainingDomainService,
  ) {}

  @Post()
  async post(@Req() req: Request, @Res() res: Response) {
    if (!this.originAllowed(req.get('origin'))) {
      res.status(403).json(rpcError(RPC_INVALID_REQUEST, 'Origem não permitida'));
      return;
    }
    const userId = this.authenticate(req);
    if (!userId) {
      this.unauthorized(req, res);
      return;
    }

    // Um servidor e um transporte por requisição (modo sem sessão do SDK).
    const server = createMcpServer({ domain: this.domain, userId });
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    res.on('close', () => {
      void transport.close();
      void server.close();
    });
    try {
      await server.connect(transport);
      res.setHeader('Cache-Control', 'no-store');
      await transport.handleRequest(req, res, req.is('application/json') ? req.body : undefined);
    } catch (err) {
      this.logger.error(`Falha no /mcp: ${(err as Error).message}`);
      if (!res.headersSent) res.status(500).json(rpcError(RPC_INTERNAL, 'Erro interno'));
    }
  }

  @All()
  other(@Req() req: Request, @Res() res: Response) {
    // GET sem token também responde 401, para o cliente descobrir o OAuth.
    if (!this.authenticate(req)) {
      this.unauthorized(req, res);
      return;
    }
    res.setHeader('Allow', 'POST');
    res
      .status(405)
      .json(rpcError(RPC_INVALID_REQUEST, 'Use POST (servidor sem sessão e sem stream)'));
  }

  /** userId do token do conector; null se faltar, vencer ou for token do app. */
  private authenticate(req: Request): string | null {
    const header = req.get('authorization') ?? '';
    const match = /^Bearer\s+(.+)$/i.exec(header);
    if (!match) return null;
    try {
      const payload = this.jwt.verify<{ sub?: string; client?: string }>(match[1].trim());
      return payload.sub && typeof payload.client === 'string' && payload.client.startsWith('mcp:')
        ? payload.sub
        : null;
    } catch {
      return null;
    }
  }

  private unauthorized(req: Request, res: Response) {
    const base = publicBaseUrl(req);
    res.setHeader(
      'WWW-Authenticate',
      `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource/mcp", scope="loadup"`,
    );
    res.status(401).json(rpcError(RPC_INVALID_REQUEST, 'Autenticação necessária'));
  }

  private originAllowed(origin: string | undefined): boolean {
    if (!origin) return true;
    const normalized = origin.replace(/\/+$/, '');
    if (CLAUDE_ORIGINS.includes(normalized)) return true;
    return parseCorsOrigins(process.env.CORS_ORIGINS).some((o) =>
      typeof o === 'string' ? o === normalized : o.test(normalized),
    );
  }
}

const RPC_INVALID_REQUEST = -32600;
const RPC_INTERNAL = -32603;

function rpcError(code: number, message: string) {
  return { jsonrpc: '2.0', id: null, error: { code, message } };
}
