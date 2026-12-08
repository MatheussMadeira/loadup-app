import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

const logger = new Logger('HTTP');

/** O health check do Render bate a cada poucos segundos: só ruído. */
const SKIP_PATHS = new Set(['/health']);

/**
 * Uma linha por requisição: método, caminho, status e duração (M2).
 * Sem query string, corpo, cabeçalhos ou IP: a query pode ter texto de busca,
 * e o corpo pode ter senha ou token.
 */
export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const path = req.originalUrl.split('?')[0];
  if (SKIP_PATHS.has(path)) return next();

  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    const line = `${req.method} ${path} ${res.statusCode} ${ms.toFixed(0)}ms`;
    if (res.statusCode >= 500) logger.error(line);
    else if (res.statusCode >= 400) logger.warn(line);
    else logger.log(line);
  });
  next();
}
