import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { RateLimitStore } from './rate-limit.store';

export interface RateLimitRule {
  /** Prefixo da chave; regras com nomes diferentes contam separado. */
  name: string;
  limit: number;
  windowMs: number;
  /**
   * ip: IP do cliente (req.ip, com trust proxy no app).
   * email: campo email do corpo, normalizado. Sem email no corpo, a regra não conta.
   */
  by: 'ip' | 'email';
}

const RATE_LIMIT_RULES = 'rate-limit:rules';

/** Aplica uma ou mais regras de limite à rota. Usar junto com @UseGuards(RateLimitGuard). */
export const RateLimit = (...rules: RateLimitRule[]) => SetMetadata(RATE_LIMIT_RULES, rules);

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly store: RateLimitStore,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const rules = this.reflector.get<RateLimitRule[] | undefined>(
      RATE_LIMIT_RULES,
      context.getHandler(),
    );
    if (!rules?.length) return true;

    const req = context.switchToHttp().getRequest<Request>();
    let retryAfterSec = 0;

    for (const rule of rules) {
      const tracker = this.trackerFor(rule, req);
      if (!tracker) continue;
      const result = this.store.hit(`${rule.name}:${tracker}`, rule.limit, rule.windowMs);
      if (!result.allowed) retryAfterSec = Math.max(retryAfterSec, result.retryAfterSec);
    }

    if (retryAfterSec > 0) {
      context.switchToHttp().getResponse<Response>().setHeader('Retry-After', String(retryAfterSec));
      throw new HttpException(
        `Muitas tentativas. Tente de novo em ${retryAfterSec} s.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }

  private trackerFor(rule: RateLimitRule, req: Request): string | null {
    if (rule.by === 'ip') return req.ip ?? req.socket.remoteAddress ?? 'unknown';
    const email = (req.body as Record<string, unknown> | undefined)?.email;
    return typeof email === 'string' && email.trim() ? email.trim().toLowerCase() : null;
  }
}
