import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { addSaoPauloDays, saoPauloDayKey } from '../common/utils/timezone.util';
import { TrainingDomainService } from '../training-domain/training-domain.service';
import { AiSettings } from './ai.config';
import {
  buildSystemPrompt,
  punchupSummary,
  PunchupHistoryLike,
  PunchupProgressLike,
  exerciseLine,
  ExerciseLike,
  HistoryLike,
  historySummary,
  painWarningSuffix,
  planSummary,
  todaySummary,
} from './ai.context';
import { CoachMessage, CoachProposal, CoachUsage } from './ai.schemas';
import { coachToolDefs, parseToolArgs, PROPOSE_REPLACE, runReadTool, toolLabel } from './ai.tools';
import {
  AiMessage,
  AiNotConfiguredError,
  AiProvider,
  AiProviderError,
  AiRateLimitError,
  AiToolCall,
  AiUsage,
} from './providers/ai-provider';

export const AI_PROVIDER = Symbol('AI_PROVIDER');
export const AI_SETTINGS = Symbol('AI_SETTINGS');

/** Mensagens anteriores mandadas ao modelo (brief: no máximo 10). */
export const HISTORY_WINDOW = 10;
/** Rodadas de ferramenta por pergunta; a última força texto. */
export const MAX_TOOL_ROUNDS = 3;
const MAX_ANSWER_TOKENS = 900;

export interface ChatInput {
  message: string;
  workoutId?: string;
  exerciseName?: string;
}

export interface ProposalView extends Omit<CoachProposal, 'status'> {
  id: string;
  status: CoachProposal['status'];
}

export type CoachEvent =
  | { type: 'meta'; usedToday: number; dailyLimit: number }
  | { type: 'tool'; name: string; label: string }
  | { type: 'delta'; text: string }
  | { type: 'proposal'; proposal: ProposalView }
  | { type: 'done'; messageId: string }
  | { type: 'error'; code: 'rate_limited' | 'provider_error'; message: string };

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/**
 * Coach com IA (fase 4): monta o contexto enxuto, conversa com o provedor em
 * streaming, executa as ferramentas de leitura e guarda a conversa. Escrita
 * só por proposta confirmada (confirmProposal).
 */
@Injectable()
export class AiService {
  private readonly logger = new Logger('Coach');

  constructor(
    @Inject(AI_PROVIDER) private readonly provider: AiProvider,
    @Inject(AI_SETTINGS) private readonly settings: AiSettings,
    private readonly domain: TrainingDomainService,
    @InjectModel(CoachMessage.name) private readonly messages: Model<CoachMessage>,
    @InjectModel(CoachUsage.name) private readonly usage: Model<CoachUsage>,
  ) {}

  async status(userId: string, now = new Date()) {
    const today = await this.usage
      .findOne({ userId: new Types.ObjectId(userId), day: saoPauloDayKey(now) })
      .lean()
      .exec();
    const usedToday = today?.count ?? 0;
    return {
      tokensToday: {
        input: today?.inputTokens ?? 0,
        output: today?.outputTokens ?? 0,
      },
      configured: this.provider.configured,
      provider: this.provider.name,
      model: this.provider.model,
      dailyLimit: this.settings.dailyLimit,
      usedToday,
      remaining: Math.max(0, this.settings.dailyLimit - usedToday),
    };
  }

  async history(userId: string, limit = 30) {
    const docs = await this.messages
      .find({ userId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1, _id: -1 })
      .limit(Math.min(Math.max(limit, 1), 100))
      .lean()
      .exec();
    return docs.reverse().map((d) => this.messageView(d));
  }

  async clear(userId: string) {
    const { deletedCount } = await this.messages
      .deleteMany({ userId: new Types.ObjectId(userId) })
      .exec();
    return { deleted: deletedCount ?? 0 };
  }

  /**
   * Antes do stream: sem chave → 503; limite diário → 429. Devolve o gerador
   * de eventos já com a pergunta contada.
   */
  async startChat(
    userId: string,
    input: ChatInput,
    signal?: AbortSignal,
    now = new Date(),
  ): Promise<AsyncGenerator<CoachEvent>> {
    if (!this.provider.configured) {
      throw new ServiceUnavailableException({
        message: 'Coach ainda não configurado',
        code: 'ai_not_configured',
      });
    }
    const day = saoPauloDayKey(now);
    const used = await this.reserve(userId, day);
    if (used === null) {
      throw new HttpException(
        {
          message: `Limite diário do Coach atingido (${this.settings.dailyLimit} perguntas). Volta amanhã.`,
          code: 'ai_daily_limit',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return this.run(userId, input, day, used, signal, now);
  }

  private async *run(
    userId: string,
    input: ChatInput,
    day: string,
    used: number,
    signal: AbortSignal | undefined,
    now: Date,
  ): AsyncGenerator<CoachEvent> {
    yield { type: 'meta', usedToday: used, dailyLimit: this.settings.dailyLimit };
    const uid = new Types.ObjectId(userId);
    const previous = await this.messages
      .find({ userId: uid })
      .sort({ createdAt: -1, _id: -1 })
      .limit(HISTORY_WINDOW)
      .lean()
      .exec();
    const userMessage = await this.messages.create({
      userId: uid,
      role: 'user',
      content: input.message,
    });

    let answer = '';
    const tools: string[] = [];
    let proposal: CoachProposal | null = null;
    const tokens: AiUsage = { inputTokens: 0, outputTokens: 0 };
    let answeredBy = this.provider.name;
    let rounds = 0;

    try {
      const system = await this.systemPrompt(userId, input, now);
      const convo: AiMessage[] = [
        { role: 'system', content: system },
        ...previous.reverse().map((m) => this.toAiMessage(m)),
        { role: 'user', content: input.message },
      ];
      const toolDefs = coachToolDefs();

      for (let round = 0; round <= MAX_TOOL_ROUNDS; round += 1) {
        const last = round === MAX_TOOL_ROUNDS;
        rounds = round + 1;
        let roundText = '';
        let calls: AiToolCall[] = [];
        for await (const event of this.provider.chat(convo, toolDefs, {
          signal,
          toolChoice: last ? 'none' : 'auto',
          maxTokens: MAX_ANSWER_TOKENS,
        })) {
          if (event.type === 'text') {
            roundText += event.delta;
            yield { type: 'delta', text: event.delta };
          } else if (event.type === 'tool_calls') {
            calls = event.calls;
          } else if (event.type === 'done') {
            tokens.inputTokens += event.usage?.inputTokens ?? 0;
            tokens.outputTokens += event.usage?.outputTokens ?? 0;
            answeredBy = event.provider ?? answeredBy;
          }
        }
        answer += roundText;
        if (!calls.length || last) break;

        convo.push({ role: 'assistant', content: roundText, toolCalls: calls });
        for (const call of calls) {
          const args = parseToolArgs(call.arguments);
          const label = toolLabel(call.name, args ?? {});
          if (!tools.includes(label) && call.name !== PROPOSE_REPLACE) tools.push(label);
          let result: string;
          if (!args) {
            result = 'Erro: argumentos inválidos (JSON).';
          } else if (call.name === PROPOSE_REPLACE) {
            const outcome = await this.buildProposal(userId, args);
            if (typeof outcome === 'string') result = `Erro: ${outcome}`;
            else {
              proposal = outcome;
              result = `Proposta mostrada ao usuário: ${outcome.before} → ${outcome.after}. Aguardando o toque em "Trocar". Não diga que já trocou.`;
            }
          } else {
            yield { type: 'tool', name: call.name, label };
            result = await runReadTool(this.domain, userId, call.name, args);
          }
          convo.push({ role: 'tool', toolCallId: call.id, name: call.name, content: result });
        }
        if (answer && !answer.endsWith('\n')) {
          answer += '\n\n';
          yield { type: 'delta', text: '\n\n' };
        }
      }
      // Dor/lesão: o aviso sai mesmo se o modelo esquecer.
      answer = answer.replace(/\s+$/, '');
      const warning = painWarningSuffix(input.message, answer);
      if (warning) {
        answer += warning;
        yield { type: 'delta', text: warning };
      }
    } catch (err) {
      await this.refund(userId, day);
      await this.messages.deleteOne({ _id: userMessage._id }).exec();
      if ((err as Error)?.name === 'AbortError') return;
      if (err instanceof AiRateLimitError) {
        yield { type: 'error', code: 'rate_limited', message: err.message };
        return;
      }
      if (err instanceof AiNotConfiguredError) {
        yield { type: 'error', code: 'provider_error', message: err.message };
        return;
      }
      this.logger.error(`Coach falhou: ${(err as Error)?.message ?? err}`);
      const message =
        err instanceof AiProviderError
          ? 'O Coach não respondeu agora. Tente de novo.'
          : 'Erro ao responder. Tente de novo.';
      yield { type: 'error', code: 'provider_error', message };
      return;
    }

    const saved = await this.messages.create({
      userId: uid,
      role: 'assistant',
      content: answer.trim().slice(0, 8000),
      tools,
      proposal,
      inputTokens: tokens.inputTokens,
      outputTokens: tokens.outputTokens,
      provider: answeredBy,
    });
    this.logger.log(
      `tokens ${answeredBy}: entrada=${tokens.inputTokens} saída=${tokens.outputTokens} rodadas=${rounds}`,
    );
    if (tokens.inputTokens || tokens.outputTokens)
      await this.usage
        .updateOne(
          { userId: uid, day },
          { $inc: { inputTokens: tokens.inputTokens, outputTokens: tokens.outputTokens } },
        )
        .exec();
    if (proposal)
      yield { type: 'proposal', proposal: this.proposalView(String(saved._id), proposal) };
    yield { type: 'done', messageId: String(saved._id) };
  }

  /** Confirma a troca proposta (toque em "Trocar"): só aqui o treino muda. */
  async confirmProposal(userId: string, messageId: string) {
    const uid = new Types.ObjectId(userId);
    const message = await this.messages
      .findOneAndUpdate(
        { _id: this.objectId(messageId), userId: uid, 'proposal.status': 'pending' },
        { $set: { 'proposal.status': 'applying' } },
        { new: true },
      )
      .exec();
    if (!message?.proposal) throw new NotFoundException('Proposta não encontrada ou já respondida');
    const p = message.proposal;
    try {
      const workout = await this.domain.replaceWorkoutExercise(userId, p.workoutId, p.exerciseId, {
        ...(p.newExerciseId ? { exerciseId: p.newExerciseId } : { exercise: p.newExercise }),
      });
      await this.messages
        .updateOne({ _id: message._id }, { $set: { 'proposal.status': 'applied' } })
        .exec();
      return { proposal: this.proposalView(messageId, { ...p, status: 'applied' }), workout };
    } catch (err) {
      await this.messages
        .updateOne({ _id: message._id }, { $set: { 'proposal.status': 'failed' } })
        .exec();
      throw err;
    }
  }

  /** "Manter": a proposta fica registrada como recusada. */
  async keepProposal(userId: string, messageId: string) {
    const message = await this.messages
      .findOneAndUpdate(
        {
          _id: this.objectId(messageId),
          userId: new Types.ObjectId(userId),
          'proposal.status': 'pending',
        },
        { $set: { 'proposal.status': 'kept' } },
        { new: true },
      )
      .lean()
      .exec();
    if (!message?.proposal) throw new NotFoundException('Proposta não encontrada ou já respondida');
    return { proposal: this.proposalView(messageId, message.proposal) };
  }

  // ---- contexto

  private async systemPrompt(userId: string, input: ChatInput, now: Date): Promise<string> {
    const today = saoPauloDayKey(now);
    const from = saoPauloDayKey(addSaoPauloDays(now, -13));
    const [history, workouts, queue, cycle, punchupProgress] = await Promise.all([
      this.domain.getHistory(userId, { from, to: today }) as Promise<HistoryLike>,
      this.domain.listWorkouts(userId),
      optional(this.domain.getQueue(userId, now)),
      optional(this.domain.getCurrentCycle(userId, today)),
      this.domain.getPunchupProgressIfStarted(userId),
    ]);
    const punchupHistory = punchupProgress
      ? await optional(this.domain.getPunchupHistory(userId, { from, to: today }))
      : null;

    const todaySession = history.sessions.find((s) => s.day === today);
    const workoutId =
      input.workoutId ?? (todaySession?.workoutId ? String(todaySession.workoutId) : null);
    const todayWorkout = workoutId
      ? await optional(this.domain.getWorkout(userId, workoutId))
      : null;
    const done = new Map<string, number>();
    for (const e of todaySession?.exercises ?? []) done.set(e.name, e.sets.length);

    const plain = (w: unknown) =>
      (typeof (w as { toObject?: () => unknown }).toObject === 'function'
        ? (w as { toObject: () => unknown }).toObject()
        : w) as {
        _id: unknown;
        name: string;
        label?: string;
        exercises: ExerciseLike[];
      };

    return buildSystemPrompt({
      today,
      weekday: WEEKDAYS[new Date(`${today}T12:00:00Z`).getUTCDay()],
      plan: planSummary({
        cycleLabel: (cycle as { label?: string } | null)?.label ?? null,
        queue:
          (queue as { queue?: Array<{ name: string; label?: string; state?: string }> } | null)
            ?.queue ?? null,
        workouts: workouts.map(plain),
      }),
      history: historySummary(history),
      todayWorkout: todaySummary({
        workout: todayWorkout ? plain(todayWorkout) : null,
        done,
        currentExercise: input.exerciseName ?? null,
      }),
      punchup: punchupProgress
        ? punchupSummary(
            punchupProgress as unknown as PunchupProgressLike,
            punchupHistory as unknown as PunchupHistoryLike | null,
          )
        : undefined,
    });
  }

  private async buildProposal(
    userId: string,
    args: Record<string, unknown>,
  ): Promise<CoachProposal | string> {
    const workoutId = typeof args.workoutId === 'string' ? args.workoutId : '';
    const exerciseId = typeof args.exerciseId === 'string' ? args.exerciseId : '';
    const newExerciseId =
      typeof args.newExerciseId === 'string' && /^[a-f0-9]{24}$/i.test(args.newExerciseId)
        ? args.newExerciseId
        : undefined;
    let newExercise =
      typeof args.newExercise === 'string' ? args.newExercise.trim().slice(0, 80) : '';
    if (!/^[a-f0-9]{24}$/i.test(workoutId)) return 'workoutId inválido';
    const doc = await optional(this.domain.getWorkout(userId, workoutId));
    if (!doc) return 'treino não encontrado';
    // Documento do Mongoose: espalhar um subdocumento perde os campos (séries).
    const workout = (
      typeof (doc as { toObject?: () => unknown }).toObject === 'function'
        ? (doc as { toObject: () => unknown }).toObject()
        : doc
    ) as {
      exercises: unknown[];
    };
    const exercise = (workout.exercises as Array<ExerciseLike & { _id: unknown }>).find(
      (e) => String(e._id) === exerciseId,
    );
    if (!exercise) return 'exercício não está nesse treino (use o exerciseId do treino de hoje)';
    if (newExerciseId) {
      const catalog = await optional(this.domain.getExercise(userId, newExerciseId));
      if (!catalog) return 'novo exercício não encontrado';
      newExercise = (catalog as { name?: string }).name ?? newExercise;
    }
    if (!newExercise) return 'informe o novo exercício';
    if (newExercise.toLowerCase() === exercise.name.toLowerCase())
      return 'o novo exercício é igual ao atual';
    const before = exerciseLine(exercise);
    const after = exerciseLine({ ...exercise, name: newExercise });
    return {
      kind: 'replace_exercise',
      workoutId,
      exerciseId,
      newExercise,
      newExerciseId,
      before,
      after,
      status: 'pending',
    };
  }

  // ---- limite diário

  private async usedToday(userId: string, now: Date): Promise<number> {
    const doc = await this.usage
      .findOne({ userId: new Types.ObjectId(userId), day: saoPauloDayKey(now) })
      .lean()
      .exec();
    return doc?.count ?? 0;
  }

  /** Conta a pergunta se ainda houver cota; null = limite atingido. */
  private async reserve(userId: string, day: string): Promise<number | null> {
    const uid = new Types.ObjectId(userId);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const doc = await this.usage
          .findOneAndUpdate(
            { userId: uid, day, count: { $lt: this.settings.dailyLimit } },
            { $inc: { count: 1 } },
            { upsert: true, new: true },
          )
          .lean()
          .exec();
        return doc?.count ?? 1;
      } catch (err) {
        if ((err as { code?: number })?.code !== 11000) throw err;
        // Duplicada: ou o limite foi atingido (o filtro não casou) ou duas criações ao mesmo tempo.
        const current = await this.usage.findOne({ userId: uid, day }).lean().exec();
        if (current && current.count >= this.settings.dailyLimit) return null;
      }
    }
    return null;
  }

  /** Falha do provedor não gasta a pergunta. */
  private async refund(userId: string, day: string): Promise<void> {
    await this.usage
      .updateOne(
        { userId: new Types.ObjectId(userId), day, count: { $gt: 0 } },
        { $inc: { count: -1 } },
      )
      .exec();
  }

  // ---- formatos

  private toAiMessage(m: {
    role: string;
    content: string;
    proposal?: CoachProposal | null;
  }): AiMessage {
    if (m.role === 'user') return { role: 'user', content: m.content };
    const note = m.proposal
      ? `\n[Proposta de troca: ${m.proposal.before} → ${m.proposal.after} · ${PROPOSAL_NOTE[m.proposal.status]}]`
      : '';
    return { role: 'assistant', content: `${m.content}${note}` };
  }

  private messageView(d: {
    _id: unknown;
    role: string;
    content: string;
    tools?: string[];
    proposal?: CoachProposal | null;
    createdAt?: Date;
  }) {
    return {
      _id: String(d._id),
      role: d.role,
      content: d.content,
      tools: d.tools ?? [],
      proposal: d.proposal ? this.proposalView(String(d._id), d.proposal) : null,
      createdAt: d.createdAt,
    };
  }

  private proposalView(messageId: string, p: CoachProposal): ProposalView {
    return {
      id: messageId,
      kind: p.kind,
      workoutId: p.workoutId,
      exerciseId: p.exerciseId,
      newExercise: p.newExercise,
      ...(p.newExerciseId && { newExerciseId: p.newExerciseId }),
      before: p.before,
      after: p.after,
      status: p.status,
    };
  }

  private objectId(id: string): Types.ObjectId {
    if (!/^[a-f0-9]{24}$/i.test(id)) throw new NotFoundException('Proposta não encontrada');
    return new Types.ObjectId(id);
  }
}

const PROPOSAL_NOTE: Record<CoachProposal['status'], string> = {
  pending: 'sem resposta do usuário',
  applying: 'aplicando',
  applied: 'o usuário trocou',
  kept: 'o usuário manteve',
  failed: 'falhou ao aplicar',
};

async function optional<T>(promise: Promise<T>): Promise<T | null> {
  try {
    return await promise;
  } catch (err) {
    if (err instanceof HttpException && [400, 404].includes(err.getStatus())) return null;
    throw err;
  }
}
