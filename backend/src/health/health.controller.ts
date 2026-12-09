import { Controller, Get } from '@nestjs/common';
import { describeAi, readAiSettings } from '../ai/ai.config';

/**
 * Health check usado pelo Render (healthCheckPath: /health).
 * Sem guard e sem acesso ao banco de propósito: responde 200 enquanto o
 * processo estiver de pé, para um soluço do Atlas não derrubar o serviço.
 * `coach` diz se a chave da IA chegou ao processo (sem o valor): é o que
 * separa "variável não salva/sem redeploy" de cache velho no app.
 */
@Controller('health')
export class HealthController {
  @Get()
  check() {
    return {
      status: 'ok',
      uptime: Math.round(process.uptime()),
      coach: describeAi(readAiSettings()),
    };
  }
}
