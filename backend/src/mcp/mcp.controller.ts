import { All, Controller, Logger, Post, Req, Res } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request, Response } from 'express';
import { parseCorsOrigins } from '../app.setup';
import { TrainingDomainService } from '../training-domain/training-domain.service';
import { handleMessage, JsonRpcResponse, RPC, SUPPORTED_PROTOCOL_VERSIONS } from './mcp.server';
import { publicBaseUrl } from './public-url';

/** Origens de navegador aceitas no /mcp (os clientes MCP chamam do servidor, sem Origin). */
const CLAUDE_ORIGINS = ['https://claude.ai', 'https://claude.com'];

/**
 * Transporte Streamable HTTP do MCP em /mcp, sem sessão: cada POST traz uma
 * mensagem (ou um lote) JSON-RPC e recebe a resposta em JSON. GET (stream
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
      res.status(403).json(rpcError(RPC.INVALID_REQUEST, 'Origem não permitida'));
      return;
    }
    const userId = this.authenticate(req);
    if (!userId) {
      this.unauthorized(req, res);
      return;
    }

    const version = req.get('mcp-protocol-version');
    if (version && !SUPPORTED_PROTOCOL_VERSIONS.includes(version)) {
      res.status(400).json(rpcError(RPC.INVALID_REQUEST, `MCP-Protocol-Version não suportada: ${version}`));
      return;
    }

    const body: unknown = req.body;
    if (!req.is('application/json') || body === null || typeof body !== 'object') {
      res.status(400).json(rpcError(RPC.PARSE, 'Corpo JSON-RPC ausente (Content-Type: application/json)'));
      return;
    }
    const batch = Array.isArray(body);
    const messages = batch ? (body as unknown[]) : [body];
    if (!messages.length) {
      res.status(400).json(rpcError(RPC.INVALID_REQUEST, 'Lote vazio'));
      return;
    }

    const responses: JsonRpcResponse[] = [];
    for (const message of messages) {
      const response = await handleMessage(message, { domain: this.domain, userId });
      if (response) responses.push(response);
    }
    if (!responses.length) {
      res.status(202).end(); // só notificações
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json(batch ? responses : responses[0]);
  }

  @All()
  other(@Req() req: Request, @Res() res: Response) {
    // GET sem token também responde 401, para o cliente descobrir o OAuth.
    if (!this.authenticate(req)) {
      this.unauthorized(req, res);
      return;
    }
    res.setHeader('Allow', 'POST');
    res.status(405).json(rpcError(RPC.INVALID_REQUEST, 'Use POST (servidor sem sessão e sem stream)'));
  }

  /** userId do token do conector; null se faltar, vencer ou for token do app. */
  private authenticate(req: Request): string | null {
    const header = req.get('authorization') ?? '';
    const match = /^Bearer\s+(.+)$/i.exec(header);
    if (!match) return null;
    try {
      const payload = this.jwt.verify<{ sub?: string; client?: string }>(match[1].trim());
      return payload.sub && typeof payload.client === 'string' && payload.client.startsWith('mcp:') ? payload.sub : null;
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
    res.status(401).json(rpcError(RPC.INVALID_REQUEST, 'Autenticação necessária'));
  }

  private originAllowed(origin: string | undefined): boolean {
    if (!origin) return true;
    const normalized = origin.replace(/\/+$/, '');
    if (CLAUDE_ORIGINS.includes(normalized)) return true;
    return parseCorsOrigins(process.env.CORS_ORIGINS).some((o) => (typeof o === 'string' ? o === normalized : o.test(normalized)));
  }
}

function rpcError(code: number, message: string) {
  return { jsonrpc: '2.0', id: null, error: { code, message } };
}
