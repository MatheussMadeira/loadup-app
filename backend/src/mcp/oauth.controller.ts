import { Body, Controller, Get, HttpCode, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { RateLimit, RateLimitGuard } from '../common/rate-limit/rate-limit.guard';
import { authorizePage, errorPage } from './authorize-page';
import {
  AuthorizeParams,
  MCP_SCOPE,
  OAuthError,
  OAuthService,
  ValidAuthorize,
} from './oauth.service';
import { publicBaseUrl } from './public-url';

const MINUTE = 60_000;
const AUTHORIZE_KEYS = [
  'response_type',
  'client_id',
  'redirect_uri',
  'code_challenge',
  'code_challenge_method',
  'state',
  'scope',
  'resource',
] as const;

function pick(source: Record<string, unknown>): AuthorizeParams {
  const out: Record<string, string> = {};
  for (const key of AUTHORIZE_KEYS)
    if (typeof source[key] === 'string') out[key] = source[key] as string;
  return out;
}

function noStore(res: Response) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Pragma', 'no-cache');
}

function sendOAuthError(res: Response, err: unknown) {
  if (!(err instanceof OAuthError)) throw err;
  noStore(res);
  res.status(err.status).json({ error: err.error, error_description: err.description });
}

/**
 * Descoberta OAuth (RFC 9728 e 8414), registro dinâmico (RFC 7591),
 * autorização com PKCE e troca de tokens do conector MCP. Respostas cruas
 * (sem o formato de erro da API), como o OAuth pede.
 */
@Controller()
@UseGuards(RateLimitGuard)
export class OAuthController {
  constructor(private readonly oauth: OAuthService) {}

  @Get(['.well-known/oauth-protected-resource', '.well-known/oauth-protected-resource/mcp'])
  protectedResource(@Req() req: Request, @Res() res: Response) {
    const base = publicBaseUrl(req);
    res.json({
      resource: `${base}/mcp`,
      authorization_servers: [base],
      scopes_supported: [MCP_SCOPE],
      bearer_methods_supported: ['header'],
      resource_name: 'Loadup',
    });
  }

  @Get(['.well-known/oauth-authorization-server', '.well-known/openid-configuration'])
  authorizationServer(@Req() req: Request, @Res() res: Response) {
    const base = publicBaseUrl(req);
    res.json({
      issuer: base,
      authorization_endpoint: `${base}/oauth/authorize`,
      token_endpoint: `${base}/oauth/token`,
      registration_endpoint: `${base}/oauth/register`,
      revocation_endpoint: `${base}/oauth/revoke`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      revocation_endpoint_auth_methods_supported: ['none'],
      scopes_supported: [MCP_SCOPE],
    });
  }

  @Post('oauth/register')
  @RateLimit({ name: 'oauth-register:ip', limit: 10, windowMs: MINUTE, by: 'ip' })
  async register(@Body() body: Record<string, unknown>, @Res() res: Response) {
    try {
      noStore(res);
      res.status(201).json(await this.oauth.register(body ?? {}));
    } catch (err) {
      sendOAuthError(res, err);
    }
  }

  @Get('oauth/authorize')
  async authorizeForm(@Query() query: Record<string, unknown>, @Res() res: Response) {
    const params = pick(query);
    try {
      const request = await this.oauth.validateAuthorize(params);
      this.html(
        res,
        request,
        authorizePage({ clientName: request.client.clientName, params: { ...params } }),
      );
    } catch (err) {
      this.authorizeError(res, err);
    }
  }

  @Post('oauth/authorize')
  @HttpCode(200)
  @RateLimit(
    { name: 'oauth-login:ip', limit: 10, windowMs: MINUTE, by: 'ip' },
    { name: 'login:email', limit: 5, windowMs: MINUTE, by: 'email' },
  )
  async authorize(@Body() body: Record<string, unknown>, @Res() res: Response) {
    const params = pick(body ?? {});
    try {
      const request = await this.oauth.validateAuthorize(params);
      const email = typeof body.email === 'string' ? body.email : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const code = email && password ? await this.oauth.approve(request, email, password) : null;
      if (!code) {
        res.status(401);
        return this.html(
          res,
          request,
          authorizePage({
            clientName: request.client.clientName,
            params: { ...params },
            email,
            error: 'Email ou senha incorretos.',
          }),
        );
      }
      const target = new URL(request.redirectUri);
      target.searchParams.set('code', code);
      if (request.state !== undefined) target.searchParams.set('state', request.state);
      noStore(res);
      res.redirect(302, target.toString());
    } catch (err) {
      this.authorizeError(res, err);
    }
  }

  @Post('oauth/token')
  @RateLimit({ name: 'oauth-token:ip', limit: 60, windowMs: MINUTE, by: 'ip' })
  async token(@Body() body: Record<string, unknown>, @Res() res: Response) {
    try {
      noStore(res);
      res.status(200).json(await this.oauth.token(body ?? {}));
    } catch (err) {
      sendOAuthError(res, err);
    }
  }

  @Post('oauth/revoke')
  @RateLimit({ name: 'oauth-token:ip', limit: 60, windowMs: MINUTE, by: 'ip' })
  async revoke(@Body() body: Record<string, unknown>, @Res() res: Response) {
    await this.oauth.revoke(body ?? {});
    res.status(200).end();
  }

  /** HTML com CSP própria: estilo inline e envio do formulário para cá e para o redirect do cliente. */
  private html(res: Response, request: Pick<ValidAuthorize, 'redirectUri'> | null, html: string) {
    const formTargets = ["'self'", ...(request ? [new URL(request.redirectUri).origin] : [])].join(
      ' ',
    );
    res.setHeader(
      'Content-Security-Policy',
      `default-src 'none'; style-src 'unsafe-inline'; form-action ${formTargets}; frame-ancestors 'none'; base-uri 'none'`,
    );
    noStore(res);
    res.type('html').send(html);
  }

  /** Erro com redirect conhecido volta ao cliente; sem ele, a tela mostra o erro. */
  private authorizeError(res: Response, err: unknown) {
    if (!(err instanceof OAuthError)) throw err;
    const redirect = (err as OAuthError & { redirectUri?: string; state?: string }).redirectUri;
    if (redirect) {
      const target = new URL(redirect);
      target.searchParams.set('error', err.error);
      target.searchParams.set('error_description', err.description);
      const state = (err as OAuthError & { state?: string }).state;
      if (state !== undefined) target.searchParams.set('state', state);
      res.redirect(302, target.toString());
      return;
    }
    res.status(400);
    this.html(res, null, errorPage(err.description));
  }
}
