import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse();

    // MongoDB duplicate key error → 409 Conflict
    if (exception && typeof exception === 'object' && (exception as any).code === 11000) {
      return response.status(HttpStatus.CONFLICT).json({
        statusCode: HttpStatus.CONFLICT,
        message: 'Resource already exists',
        timestamp: new Date().toISOString(),
      });
    }

    // Rede de segurança para entrada inválida que escapou dos DTOs/pipes:
    // erros de cast e de validação do Mongoose são culpa do pedido, não 500.
    const mongooseBadInput = this.mongooseBadInputMessage(exception);
    if (mongooseBadInput) {
      return response.status(HttpStatus.BAD_REQUEST).json({
        statusCode: HttpStatus.BAD_REQUEST,
        message: mongooseBadInput,
        timestamp: new Date().toISOString(),
      });
    }

    const status =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    const exceptionResponse = exception instanceof HttpException ? exception.getResponse() : null;

    let message: string;
    // M1: o ValidationPipe manda uma lista de erros. Antes ela ia como texto
    // JSON dentro de `message` e o front mostrava '["...","..."]'. Agora
    // `message` é o primeiro erro, legível, e `errors` traz todos.
    let errors: string[] | undefined;
    // Código estável para o front decidir o que mostrar (ex.: ALREADY_TRAINED_TODAY).
    const rawCode =
      exceptionResponse && typeof exceptionResponse === 'object'
        ? (exceptionResponse as Record<string, unknown>)['code']
        : undefined;
    const code = typeof rawCode === 'string' ? rawCode : undefined;
    if (typeof exceptionResponse === 'string') {
      message = exceptionResponse;
    } else if (exceptionResponse && typeof exceptionResponse === 'object') {
      const raw = (exceptionResponse as Record<string, unknown>)['message'];
      if (typeof raw === 'string') {
        message = raw;
      } else if (Array.isArray(raw) && raw.length && raw.every((m) => typeof m === 'string')) {
        errors = raw as string[];
        message = errors[0];
      } else {
        message = exception instanceof HttpException ? exception.message : 'Internal server error';
      }
    } else {
      message = 'Internal server error';
    }
    if (status === HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error('Internal Server Error:', exception);
    }

    response.status(status).json({
      statusCode: status,
      message,
      ...(code ? { code } : {}),
      ...(errors ? { errors } : {}),
      timestamp: new Date().toISOString(),
    });
  }

  private mongooseBadInputMessage(exception: unknown): string | null {
    if (!exception || typeof exception !== 'object') return null;
    const name = (exception as { name?: unknown }).name;
    if (name === 'CastError' || name === 'BSONError') return 'ID ou valor em formato inválido';
    if (name === 'ValidationError') {
      const errors = (exception as { errors?: Record<string, { message?: string }> }).errors ?? {};
      const details = Object.values(errors)
        .map((e) => e?.message)
        .filter(Boolean);
      return details.length ? `Dados inválidos: ${details.join('; ')}` : 'Dados inválidos';
    }
    return null;
  }
}
