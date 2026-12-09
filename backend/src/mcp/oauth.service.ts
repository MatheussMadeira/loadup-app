import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'crypto';
import { Model, Types } from 'mongoose';
import { TokenService } from '../auth/tokens/token.service';
import { UsersService } from '../users/users.service';
import { OAuthClient, OAuthClientDocument, OAuthCode, OAuthCodeDocument } from './oauth.schemas';

/** Escopo único: o conector lê e altera os treinos do usuário. */
export const MCP_SCOPE = 'loadup';
const CODE_TTL_MS = 5 * 60 * 1000;
const MAX_REDIRECT_URIS = 10;

/** Erro no formato do OAuth ({ error, error_description }). */
export class OAuthError extends Error {
  constructor(
    readonly error: string,
    readonly description: string,
    readonly status = 400,
  ) {
    super(description);
  }
}

export interface AuthorizeParams {
  response_type?: string;
  client_id?: string;
  redirect_uri?: string;
  code_challenge?: string;
  code_challenge_method?: string;
  state?: string;
  scope?: string;
  resource?: string;
}

export interface ValidAuthorize {
  client: OAuthClientDocument;
  redirectUri: string;
  codeChallenge: string;
  state?: string;
  scope: string;
}

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const pkce = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');

/** https em qualquer host, ou http só em loopback (clientes locais, como o MCP Inspector). */
export function isAllowedRedirectUri(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 500) return false;
  try {
    const url = new URL(value);
    if (url.hash) return false;
    if (url.protocol === 'https:') return true;
    return url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  } catch {
    return false;
  }
}

/**
 * Servidor de autorização OAuth 2.1 do conector MCP (fase 3): registro
 * dinâmico, código com PKCE (S256) e troca por tokens. Os tokens saem do
 * TokenService com client 'mcp:<clientId>', como os do app, mas só valem no
 * /mcp e só são renovados por esse cliente.
 */
@Injectable()
export class OAuthService {
  constructor(
    @InjectModel(OAuthClient.name) private readonly clientModel: Model<OAuthClientDocument>,
    @InjectModel(OAuthCode.name) private readonly codeModel: Model<OAuthCodeDocument>,
    private readonly users: UsersService,
    private readonly tokens: TokenService,
  ) {}

  /** RFC 7591. Sempre cliente público (token_endpoint_auth_method none). */
  async register(body: Record<string, unknown>) {
    const uris = body.redirect_uris;
    if (
      !Array.isArray(uris) ||
      !uris.length ||
      uris.length > MAX_REDIRECT_URIS ||
      !uris.every(isAllowedRedirectUri)
    ) {
      throw new OAuthError(
        'invalid_redirect_uri',
        'redirect_uris: lista de URLs https (ou http em localhost)',
      );
    }
    const grantTypes = body.grant_types;
    if (
      Array.isArray(grantTypes) &&
      grantTypes.some((g) => g !== 'authorization_code' && g !== 'refresh_token')
    ) {
      throw new OAuthError(
        'invalid_client_metadata',
        'grant_types: só authorization_code e refresh_token',
      );
    }
    const clientName =
      typeof body.client_name === 'string' && body.client_name.trim()
        ? body.client_name.trim().slice(0, 100)
        : 'Cliente MCP';
    const client = await this.clientModel.create({
      clientId: randomBytes(18).toString('base64url'),
      clientName,
      redirectUris: [...new Set(uris as string[])],
    });
    return {
      client_id: client.clientId,
      client_name: client.clientName,
      client_id_issued_at: Math.floor(client.createdAt.getTime() / 1000),
      redirect_uris: client.redirectUris,
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
      scope: MCP_SCOPE,
    };
  }

  findClient(clientId: string | undefined) {
    if (!clientId || typeof clientId !== 'string') return Promise.resolve(null);
    return this.clientModel.findOne({ clientId }).exec();
  }

  /**
   * Confere o pedido de autorização. Cliente ou redirect_uri inválidos não
   * podem voltar para o redirect (`redirectable: false`): a tela mostra o erro.
   */
  async validateAuthorize(params: AuthorizeParams): Promise<ValidAuthorize> {
    const client = await this.findClient(params.client_id);
    if (!client)
      throw new OAuthError('invalid_client', 'Cliente desconhecido. Adicione o conector de novo.');
    if (!params.redirect_uri || !client.redirectUris.includes(params.redirect_uri)) {
      throw new OAuthError('invalid_request', 'redirect_uri não registrado para este cliente.');
    }
    const redirectable = { redirectUri: params.redirect_uri, state: params.state };
    if (params.response_type !== 'code') {
      throw Object.assign(
        new OAuthError('unsupported_response_type', 'Só response_type=code'),
        redirectable,
      );
    }
    if (
      !params.code_challenge ||
      params.code_challenge_method !== 'S256' ||
      !/^[\w-]{43,128}$/.test(params.code_challenge)
    ) {
      throw Object.assign(
        new OAuthError('invalid_request', 'PKCE obrigatório (code_challenge com S256)'),
        redirectable,
      );
    }
    const requested = (params.scope ?? '').split(' ').filter(Boolean);
    if (requested.some((s) => s !== MCP_SCOPE)) {
      throw Object.assign(
        new OAuthError('invalid_scope', `Escopo suportado: ${MCP_SCOPE}`),
        redirectable,
      );
    }
    return {
      client,
      redirectUri: params.redirect_uri,
      codeChallenge: params.code_challenge,
      state: params.state,
      scope: MCP_SCOPE,
    };
  }

  /** Confere email e senha do Loadup e emite o código. null = credenciais inválidas. */
  async approve(request: ValidAuthorize, email: string, password: string): Promise<string | null> {
    const user = await this.users.findByEmailWithPassword(email.trim().toLowerCase());
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) return null;
    const code = randomBytes(32).toString('base64url');
    await this.codeModel.create({
      codeHash: sha256(code),
      clientId: request.client.clientId,
      userId: user._id,
      redirectUri: request.redirectUri,
      codeChallenge: request.codeChallenge,
      scope: request.scope,
      expiresAt: new Date(Date.now() + CODE_TTL_MS),
    });
    return code;
  }

  /** POST /oauth/token (form ou JSON). */
  async token(body: Record<string, unknown>) {
    const str = (key: string) =>
      typeof body[key] === 'string' ? (body[key] as string) : undefined;
    const clientId = str('client_id');
    const client = await this.findClient(clientId);
    if (!client) throw new OAuthError('invalid_client', 'Cliente desconhecido', 401);
    const mcpClient = `mcp:${client.clientId}`;

    switch (str('grant_type')) {
      case 'authorization_code': {
        const code = str('code');
        const verifier = str('code_verifier');
        if (!code || !verifier)
          throw new OAuthError('invalid_request', 'code e code_verifier são obrigatórios');
        // Uso único e atômico: das trocas simultâneas com o mesmo código, só uma passa.
        const saved = await this.codeModel
          .findOneAndUpdate(
            { codeHash: sha256(code), usedAt: null, expiresAt: { $gt: new Date() } },
            { $set: { usedAt: new Date() } },
          )
          .exec();
        if (
          !saved ||
          saved.clientId !== client.clientId ||
          (str('redirect_uri') !== undefined && str('redirect_uri') !== saved.redirectUri) ||
          pkce(verifier) !== saved.codeChallenge
        ) {
          throw new OAuthError('invalid_grant', 'Código inválido, vencido ou já usado');
        }
        const user = await this.users.findById(String(saved.userId)).catch(() => null);
        if (!user) throw new OAuthError('invalid_grant', 'Usuário não encontrado');
        const pair = await this.tokens.issueTokens(
          { id: String(user._id as Types.ObjectId), email: user.email, name: user.name },
          mcpClient,
        );
        return this.tokenResponse(pair);
      }
      case 'refresh_token': {
        const refresh = str('refresh_token');
        if (!refresh) throw new OAuthError('invalid_request', 'refresh_token é obrigatório');
        try {
          const pair = await this.tokens.rotate(
            refresh,
            async (userId) => {
              const user = await this.users.findById(userId).catch(() => null);
              return user
                ? { id: String(user._id as Types.ObjectId), email: user.email, name: user.name }
                : null;
            },
            mcpClient,
          );
          return this.tokenResponse(pair);
        } catch (err) {
          if (err instanceof UnauthorizedException || err instanceof ConflictException) {
            throw new OAuthError('invalid_grant', 'refresh_token inválido ou vencido');
          }
          throw err;
        }
      }
      default:
        throw new OAuthError('unsupported_grant_type', 'Use authorization_code ou refresh_token');
    }
  }

  /** RFC 7009: sempre 200, mesmo para token desconhecido. */
  async revoke(body: Record<string, unknown>) {
    const client = await this.findClient(
      typeof body.client_id === 'string' ? body.client_id : undefined,
    );
    if (client && typeof body.token === 'string')
      await this.tokens.revoke(body.token, `mcp:${client.clientId}`);
  }

  private tokenResponse(pair: { token: string; refreshToken: string; expiresIn: number }) {
    return {
      access_token: pair.token,
      token_type: 'Bearer',
      expires_in: pair.expiresIn,
      refresh_token: pair.refreshToken,
      scope: MCP_SCOPE,
    };
  }
}
