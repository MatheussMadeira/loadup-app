import {
  BadRequestException,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as webpush from 'web-push';
import { toObjectId } from '../common/utils/object-id.util';
import { endpointHost, isAllowedPushEndpoint } from './push-endpoint';
import { PushJob, PushJobDocument } from './push-job.schema';

/** De quanto em quanto tempo a varredura procura pushes vencidos. */
export const SWEEP_INTERVAL_MS = 15_000;
/** Push de descanso que sairia com mais atraso que isso já não serve: descarta. */
export const STALE_AFTER_MS = 2 * 60_000;
/** O setTimeout pode disparar alguns ms antes do fireAt. */
const EARLY_TOLERANCE_MS = 1_000;
/** Teto de envios por varredura, para uma fila grande não travar o loop. */
const MAX_PER_SWEEP = 100;

const PAYLOAD = JSON.stringify({
  title: 'Descanso encerrado!',
  body: 'Hora de voltar ao treino 💪',
});

/**
 * Agenda o push de fim de descanso (I12).
 *
 * O Mongo (push_jobs) é a fonte de verdade. Cada envio passa por um
 * findOneAndUpdate que marca sent=true só se ainda estava pendente: o
 * setTimeout desta instância, a varredura e outras instâncias podem tentar,
 * mas só um envia.
 */
@Injectable()
export class NotificationsService implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsService.name);
  /** Caminho rápido: um timer por endpoint nesta instância. */
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private sweeper: NodeJS.Timeout | null = null;

  constructor(
    private readonly config: ConfigService,
    @InjectModel(PushJob.name) private readonly jobModel: Model<PushJobDocument>,
  ) {}

  onModuleInit() {
    webpush.setVapidDetails(
      this.config.get<string>('VAPID_SUBJECT')!,
      this.config.get<string>('VAPID_PUBLIC_KEY')!,
      this.config.get<string>('VAPID_PRIVATE_KEY')!,
    );
  }

  /** Depois de um deploy ou restart: rearma os pendentes e liga a varredura. */
  async onApplicationBootstrap() {
    const pending = await this.jobModel.find({ sent: false }).select('endpoint fireAt').lean().exec();
    pending.forEach((job) => this.arm(job.endpoint, job.fireAt));
    if (pending.length) this.logger.log(`${pending.length} push(es) pendente(s) rearmado(s)`);

    // Nos testes a varredura é chamada à mão (sweep), sem relógio de fundo.
    if (this.config.get<string>('NODE_ENV') !== 'test') {
      this.sweeper = setInterval(() => void this.sweep(), SWEEP_INTERVAL_MS);
      this.sweeper.unref?.();
    }
  }

  onModuleDestroy() {
    if (this.sweeper) clearInterval(this.sweeper);
    this.timers.forEach((timer) => clearTimeout(timer));
    this.timers.clear();
  }

  getPublicKey(): string {
    return this.config.get<string>('VAPID_PUBLIC_KEY')!;
  }

  async schedulePush(
    userId: string,
    subscription: webpush.PushSubscription,
    delaySeconds: number,
  ): Promise<void> {
    // Defesa em profundidade: o DTO já valida, mas este é o ponto que faz a
    // requisição de saída.
    if (!isAllowedPushEndpoint(subscription.endpoint)) {
      throw new BadRequestException('endpoint de push não suportado');
    }
    const fireAt = new Date(Date.now() + delaySeconds * 1000);
    await this.jobModel
      .updateOne(
        { endpoint: subscription.endpoint },
        {
          $set: {
            userId: toObjectId(userId),
            p256dh: subscription.keys.p256dh,
            auth: subscription.keys.auth,
            fireAt,
            sent: false,
          },
        },
        { upsert: true },
      )
      .exec();
    this.arm(subscription.endpoint, fireAt);
    this.logger.log(`Push agendado (${endpointHost(subscription.endpoint)}) em ${delaySeconds}s`);
  }

  /** Só o usuário que agendou cancela; endpoint alheio é ignorado sem erro. */
  async cancelPush(userId: string, endpoint: string): Promise<void> {
    const { deletedCount } = await this.jobModel
      .deleteOne({ endpoint, userId: toObjectId(userId), sent: false })
      .exec();
    if (!deletedCount) return;
    this.disarm(endpoint);
    this.logger.log(`Push cancelado (${endpointHost(endpoint)})`);
  }

  /** Envia (ou descarta, se velho demais) todo push vencido ainda pendente. */
  async sweep(): Promise<number> {
    let handled = 0;
    while (handled < MAX_PER_SWEEP) {
      const job = await this.claim({});
      if (!job) break;
      handled += 1;
      this.disarm(job.endpoint);
      await this.deliver(job);
    }
    return handled;
  }

  /** Testes. */
  async hasPending(endpoint: string): Promise<boolean> {
    return (await this.jobModel.exists({ endpoint, sent: false })) !== null;
  }

  /** Testes. */
  hasTimer(endpoint: string): boolean {
    return this.timers.has(endpoint);
  }

  private arm(endpoint: string, fireAt: Date) {
    this.disarm(endpoint);
    const delay = Math.max(0, fireAt.getTime() - Date.now());
    const timer = setTimeout(() => {
      this.timers.delete(endpoint);
      void this.fire(endpoint);
    }, delay);
    // Não segura o processo vivo só por causa de um push pendente.
    timer.unref?.();
    this.timers.set(endpoint, timer);
  }

  private disarm(endpoint: string) {
    const timer = this.timers.get(endpoint);
    if (!timer) return;
    clearTimeout(timer);
    this.timers.delete(endpoint);
  }

  private async fire(endpoint: string) {
    try {
      const job = await this.claim({ endpoint });
      if (job) await this.deliver(job);
    } catch (err) {
      // A varredura tenta de novo se o claim não chegou a gravar.
      this.logger.warn(`Falha ao disparar push: ${(err as Error).message}`);
    }
  }

  /** Marca como enviado um push vencido e pendente; null se não houver (ou outro pegou). */
  private claim(filter: { endpoint?: string }) {
    return this.jobModel
      .findOneAndUpdate(
        { ...filter, sent: false, fireAt: { $lte: new Date(Date.now() + EARLY_TOLERANCE_MS) } },
        { $set: { sent: true } },
        { new: true, sort: { fireAt: 1 } },
      )
      .lean()
      .exec();
  }

  private async deliver(job: PushJob) {
    const host = endpointHost(job.endpoint);
    const lateMs = Date.now() - job.fireAt.getTime();
    if (lateMs > STALE_AFTER_MS) {
      this.logger.log(`Push descartado (${host}): ${Math.round(lateMs / 1000)}s de atraso`);
      return;
    }
    try {
      const res = await webpush.sendNotification(
        { endpoint: job.endpoint, keys: { p256dh: job.p256dh, auth: job.auth } },
        PAYLOAD,
      );
      this.logger.log(`Push enviado (${host}) — status ${res.statusCode}`);
    } catch (err) {
      const status = (err as { statusCode?: number })?.statusCode;
      this.logger.warn(`Push falhou (${host}) — status ${status ?? 'sem resposta'}`);
    }
  }
}
