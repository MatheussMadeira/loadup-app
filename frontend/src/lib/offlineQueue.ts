/**
 * Fila offline de séries registradas (C4).
 *
 * Toda série entra aqui ANTES de ir para a rede, com um clientId gerado no
 * aparelho. O backend ignora um clientId repetido (devolve 200 com
 * `duplicate: true`), então reenviar é sempre seguro: resposta perdida, aba
 * fechada no meio, retry após voltar o sinal.
 *
 * Regras do envio (drain):
 * - sequencial, na ordem de registro, e uma execução por vez;
 * - só itens do usuário logado;
 * - sucesso (inclusive duplicado) remove o item;
 * - erro permanente (4xx que não seja 401/408/429) remove o item e avisa:
 *   reenviar não vai mudar o resultado (sessão apagada, payload inválido);
 * - erro transitório (rede, 5xx, 401, 408, 429) para o envio e mantém o item
 *   para a próxima tentativa. 401 aqui significa que o refresh já falhou e o
 *   usuário vai para o login; a série fica guardada até ele voltar.
 */

export interface QueuedRecord<P = unknown> {
  /**
   * 'record' (padrão, inclusive para itens gravados antes deste campo),
   * 'complete' (a conclusão do treino, que precisa ir depois das séries da
   * mesma sessão), 'start' (início de sessão do modo programa, sessionId
   * local), 'activity' (ex.: "fiz boxe hoje") ou 'update' (edição de uma
   * série; um item por série: a edição seguinte substitui a anterior) ou
   * 'punchup' (início, dor e conclusão de sessão do PunchUp e boxe na
   * academia, pelo clientId da sessão).
   */
  kind?: "record" | "complete" | "start" | "activity" | "update" | "ratings" | "punchup";
  clientId: string;
  sessionId: string;
  userId: string;
  payload: P;
  createdAt: number;
  attempts: number;
}

export interface QueueStorage<P> {
  read(): Promise<QueuedRecord<P>[]>;
  write(items: QueuedRecord<P>[]): Promise<void>;
}

export type SendRecord<P, R> = (item: QueuedRecord<P>) => Promise<R>;

/** Série guardada no aparelho; será enviada depois. Não é falha do usuário. */
export class RecordQueuedError extends Error {
  constructor(readonly cause?: unknown) {
    super("Série salva no aparelho; será enviada quando a conexão voltar.");
    this.name = "RecordQueuedError";
  }
}

/** O servidor recusou a série de vez; ela saiu da fila. */
export class RecordRejectedError extends Error {
  constructor(
    readonly item: QueuedRecord,
    readonly cause: unknown,
  ) {
    super(cause instanceof Error ? cause.message : "Série recusada pelo servidor");
    this.name = "RecordRejectedError";
  }
}

export interface DrainResult {
  sent: number;
  dropped: number;
  remaining: number;
}

export interface OfflineQueueOptions<P, R> {
  storage: QueueStorage<P>;
  send: SendRecord<P, R>;
  onDropped?: (item: QueuedRecord<P>, error: unknown) => void | Promise<void>;
  onSent?: (item: QueuedRecord<P>, result: R) => void | Promise<void>;
}

/** Falha num aviso (onSent/onDropped) não pode virar falha de envio. */
async function runHook(fn: () => void | Promise<void>): Promise<void> {
  try {
    await fn();
  } catch (error) {
    console.error("offlineQueue: erro no callback", error);
  }
}

const TRANSIENT_STATUSES = new Set([401, 408, 429]);

export function isPermanentFailure(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  return (
    typeof status === "number" &&
    status >= 400 &&
    status < 500 &&
    !TRANSIENT_STATUSES.has(status)
  );
}

interface Waiter<R> {
  resolve: (value: R) => void;
  reject: (error: unknown) => void;
}

export function createOfflineQueue<P, R>(options: OfflineQueueOptions<P, R>) {
  const { storage, send, onDropped, onSent } = options;
  const listeners = new Set<(items: QueuedRecord<P>[]) => void>();
  const waiters = new Map<string, Waiter<R>>();

  // Escritas serializadas: duas abas/chamadas não sobrescrevem uma à outra
  // dentro desta instância (ler-modificar-gravar sempre em sequência).
  let writeChain: Promise<unknown> = Promise.resolve();
  function mutate(fn: (items: QueuedRecord<P>[]) => QueuedRecord<P>[]) {
    const next = writeChain.then(async () => {
      const items = fn(await storage.read());
      await storage.write(items);
      listeners.forEach((l) => l(items));
      return items;
    });
    writeChain = next.catch(() => undefined);
    return next;
  }

  async function list(userId?: string): Promise<QueuedRecord<P>[]> {
    await writeChain;
    const items = await storage.read();
    return userId ? items.filter((i) => i.userId === userId) : items;
  }

  function enqueue(item: QueuedRecord<P>) {
    return mutate((items) => {
      const existing = items.findIndex((i) => i.clientId === item.clientId);
      // Edição de novo da mesma série: a última vence, no lugar da anterior
      // (que já estava depois do registro da série).
      // Notas do treino de novo: idem, a última vence.
      if (existing !== -1 && (item.kind === "update" || item.kind === "ratings")) {
        return items.map((i, idx) => (idx === existing ? item : i));
      }
      if (existing !== -1) return items;
      // Conclusão e notas vão depois de tudo da sessão.
      if (item.kind === "complete" || item.kind === "ratings") return [...items, item];
      // Série registrada depois de a conclusão entrar na fila (corrida na
      // última série): vai antes da conclusão da mesma sessão.
      const at = items.findIndex(
        (i) => i.kind === "complete" && i.sessionId === item.sessionId,
      );
      return at === -1 ? [...items, item] : [...items.slice(0, at), item, ...items.slice(at)];
    });
  }

  function remove(clientId: string) {
    return mutate((items) => items.filter((i) => i.clientId !== clientId));
  }

  /**
   * Tira da fila só a versão enviada: uma edição que substituiu o item
   * durante o envio fica para a próxima passada.
   */
  function removeSent(sent: QueuedRecord<P>) {
    return mutate((items) =>
      items.filter((i) => !(i.clientId === sent.clientId && i.createdAt === sent.createdAt)),
    );
  }

  async function isQueued(clientId: string): Promise<boolean> {
    return (await storage.read()).some((i) => i.clientId === clientId);
  }

  /** Troca o sessionId dos itens (sessão local que ganhou o id do servidor). */
  function rewriteSession(fromSessionId: string, toSessionId: string) {
    return mutate((items) =>
      items.map((i) => (i.sessionId === fromSessionId ? { ...i, sessionId: toSessionId } : i)),
    );
  }

  /** Tira da fila tudo de uma sessão (início recusado: nada dela vai existir). */
  function removeSession(sessionId: string) {
    return mutate((items) => items.filter((i) => i.sessionId !== sessionId));
  }

  let running: Promise<DrainResult> | null = null;
  let rerun: string | null = null;

  async function drainOnce(userId: string): Promise<DrainResult> {
    let sent = 0;
    let dropped = 0;
    const pending = await list(userId);

    for (const snapshot of pending) {
      // A versão guardada agora: uma edição pode ter substituído o item.
      const item = (await storage.read()).find((i) => i.clientId === snapshot.clientId);
      // Saiu da fila no meio desta passada (ex.: removeSession num aviso).
      if (!item) {
        settle(snapshot.clientId, (w) => w.reject(new RecordQueuedError()));
        continue;
      }
      try {
        const result = await send(item);
        await removeSent(item);
        sent++;
        await runHook(() => onSent?.(item, result));
        // Substituído durante o envio: quem espera, espera a versão nova.
        if (!(await isQueued(item.clientId))) settle(item.clientId, (w) => w.resolve(result));
      } catch (error) {
        if (isPermanentFailure(error)) {
          await removeSent(item);
          dropped++;
          await runHook(() => onDropped?.(item, error));
          settle(item.clientId, (w) =>
            w.reject(new RecordRejectedError(item as QueuedRecord, error)),
          );
          continue;
        }
        await mutate((items) =>
          items.map((i) =>
            i.clientId === item.clientId ? { ...i, attempts: i.attempts + 1 } : i,
          ),
        );
        // Transitório: o resto da fila espera a próxima tentativa.
        for (const rest of pending.slice(pending.indexOf(snapshot))) {
          settle(rest.clientId, (w) => w.reject(new RecordQueuedError(error)));
        }
        break;
      }
    }

    const remaining = (await list(userId)).length;
    return { sent, dropped, remaining };
  }

  function settle(clientId: string, fn: (w: Waiter<R>) => void) {
    const waiter = waiters.get(clientId);
    if (!waiter) return;
    waiters.delete(clientId);
    fn(waiter);
  }

  /**
   * Envia o que estiver pendente para o usuário. Se já houver um envio em
   * curso, devolve o mesmo e agenda mais uma passada no fim, para pegar itens
   * que entraram no meio.
   */
  function drain(userId: string): Promise<DrainResult> {
    if (running) {
      rerun = userId;
      return running;
    }
    running = (async () => {
      let result = await drainOnce(userId);
      while (rerun) {
        const next = rerun;
        rerun = null;
        const extra = await drainOnce(next);
        result = {
          sent: result.sent + extra.sent,
          dropped: result.dropped + extra.dropped,
          remaining: extra.remaining,
        };
      }
      return result;
    })().finally(() => {
      running = null;
      rerun = null;
    });
    return running;
  }

  /**
   * Guarda a série e tenta enviar agora.
   * - resolve com a resposta do servidor;
   * - rejeita com RecordQueuedError se ficou guardada para depois;
   * - rejeita com RecordRejectedError se o servidor recusou de vez.
   */
  async function submit(item: QueuedRecord<P>): Promise<R> {
    await enqueue(item);
    // Edição que substituiu outra ainda pendente: a anterior fica guardada
    // (agora com o valor novo) e quem a esperava é liberado.
    settle(item.clientId, (w) => w.reject(new RecordQueuedError()));
    const result = new Promise<R>((resolve, reject) => {
      waiters.set(item.clientId, { resolve, reject });
    });
    void drain(item.userId).then(() => {
      // Nenhuma passada chegou nele (ex.: removido por outra aba): trata como
      // guardado; o próximo drain resolve a situação.
      settle(item.clientId, (w) => w.reject(new RecordQueuedError()));
    }, (error) => {
      settle(item.clientId, (w) => w.reject(new RecordQueuedError(error)));
    });
    return result;
  }

  function subscribe(listener: (items: QueuedRecord<P>[]) => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  return { enqueue, remove, rewriteSession, removeSession, list, drain, submit, subscribe };
}

export type OfflineQueue<P, R> = ReturnType<typeof createOfflineQueue<P, R>>;
