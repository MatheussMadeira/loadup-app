import type { Request } from 'express';

/**
 * URL pública da API (emissor OAuth e recurso /mcp). PUBLIC_API_URL tem
 * prioridade; sem ela, vem da própria requisição (o Render passa
 * X-Forwarded-Proto, e o app confia em 1 proxy).
 */
export function publicBaseUrl(req: Request): string {
  const configured = process.env.PUBLIC_API_URL?.trim().replace(/\/+$/, '');
  if (configured) return configured;
  return `${req.protocol}://${req.get('host')}`;
}
