import { BadRequestException, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as webpush from 'web-push';
import { endpointHost, isAllowedPushEndpoint } from './push-endpoint';

@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly logger = new Logger(NotificationsService.name);
  // Chaveado pelo endpoint da subscription — no máximo um push de fim de
  // descanso pendente por dispositivo. Guarda o dono para só ele cancelar.
  // (Persistência no Mongo: I12.)
  private readonly pending = new Map<string, { userId: string; timeout: NodeJS.Timeout }>();

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    webpush.setVapidDetails(
      this.config.get<string>('VAPID_SUBJECT')!,
      this.config.get<string>('VAPID_PUBLIC_KEY')!,
      this.config.get<string>('VAPID_PRIVATE_KEY')!,
    );
  }

  getPublicKey(): string {
    return this.config.get<string>('VAPID_PUBLIC_KEY')!;
  }

  schedulePush(userId: string, subscription: webpush.PushSubscription, delaySeconds: number): void {
    // Defesa em profundidade: o DTO já valida, mas este é o ponto que faz a
    // requisição de saída.
    if (!isAllowedPushEndpoint(subscription.endpoint)) {
      throw new BadRequestException('endpoint de push não suportado');
    }
    const payload = JSON.stringify({
      title: 'Descanso encerrado!',
      body: 'Hora de voltar ao treino 💪',
    });
    const host = endpointHost(subscription.endpoint);
    this.clear(subscription.endpoint);
    this.logger.log(`Push agendado (${host}) em ${delaySeconds}s`);
    const timeout = setTimeout(() => {
      this.pending.delete(subscription.endpoint);
      webpush
        .sendNotification(subscription, payload)
        .then((res) => this.logger.log(`Push enviado (${host}) — status ${res.statusCode}`))
        .catch((err) =>
          this.logger.warn(`Push falhou (${host}) — status ${err?.statusCode ?? 'sem resposta'}`),
        );
    }, delaySeconds * 1000);
    // Não segura o processo vivo só por causa de um push pendente.
    timeout.unref?.();
    this.pending.set(subscription.endpoint, { userId, timeout });
  }

  /** Só o usuário que agendou cancela; endpoint alheio é ignorado sem erro. */
  cancelPush(userId: string, endpoint: string): void {
    const entry = this.pending.get(endpoint);
    if (!entry || entry.userId !== userId) return;
    this.clear(endpoint);
    this.logger.log(`Push cancelado (${endpointHost(endpoint)})`);
  }

  /** Testes. */
  hasPending(endpoint: string): boolean {
    return this.pending.has(endpoint);
  }

  private clear(endpoint: string): void {
    const entry = this.pending.get(endpoint);
    if (!entry) return;
    clearTimeout(entry.timeout);
    this.pending.delete(endpoint);
  }
}
