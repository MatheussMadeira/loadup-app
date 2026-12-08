import { Controller, Get } from '@nestjs/common';

/**
 * Health check usado pelo Render (healthCheckPath: /health).
 * Sem guard e sem acesso ao banco de propósito: responde 200 enquanto o
 * processo estiver de pé, para um soluço do Atlas não derrubar o serviço.
 */
@Controller('health')
export class HealthController {
  @Get()
  check() {
    return { status: 'ok', uptime: Math.round(process.uptime()) };
  }
}
