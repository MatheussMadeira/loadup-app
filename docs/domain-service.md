# Camada de serviço: `TrainingDomainService`

Base das ferramentas do servidor MCP (fase 3) e da IA do app (fase 4).

- **Código:** [backend/src/training-domain/training-domain.service.ts](../backend/src/training-domain/training-domain.service.ts).
- **Rotas REST que chamam a camada:** [training-domain.controller.ts](../backend/src/training-domain/training-domain.controller.ts).
- **Servidor MCP (fase 3):** [mcp.md](mcp.md). As ferramentas chamam estas funções.

Toda função recebe `userId` (string, ObjectId do usuário autenticado) como primeiro argumento. Ela só lê e grava dados desse usuário: um id de outro usuário se comporta como inexistente (404), nunca como 403.

## Convenções

### Validação de entrada

As rotas REST validam o corpo com os DTOs (class-validator) **antes** de chamar a camada. A camada confia nos tipos e valida só regras de negócio. Quem chamar a camada diretamente (ferramentas do MCP, tool calling da IA) precisa validar a entrada antes: reutilize os DTOs citados em cada função ou escreva o schema equivalente na ferramenta.

Se algo passar sem validação, o Mongoose ainda recusa valores fora dos limites do schema. Esse erro vira 400 com `code: "BAD_REQUEST"`.

### Erros

Erros são exceções HTTP do Nest. Pela API, todo erro sai neste formato:

```json
{ "statusCode": 404, "message": "Treino não encontrado", "code": "WORKOUT_NOT_FOUND", "timestamp": "..." }
```

- `message` é legível, em português, e pode ser mostrado ao usuário.
- `code` é estável; decida o comportamento por ele, nunca pelo texto.
- Alguns erros trazem campos extras. Hoje só `EXERCISE_EXISTS` traz um, `existingId`.

Ao chamar a camada direto, o mesmo objeto está em `exception.getResponse()` e o status em `exception.getStatus()`.

**Códigos genéricos.** Valem quando o erro não tem um código próprio:

| code | status | quando |
|---|---|---|
| `VALIDATION_ERROR` | 400 | o DTO recusou a entrada; `errors` traz a lista |
| `BAD_REQUEST` | 400 | entrada inválida pega fora do DTO (id malformado, data inexistente, limite do schema) |
| `UNAUTHORIZED` | 401 | sem token ou token inválido |
| `NOT_FOUND` | 404 | rota ou recurso sem código próprio |
| `CONFLICT` | 409 | conflito sem código próprio (ex.: chave única) |
| `RATE_LIMITED` | 429 | limite de requisições |
| `INTERNAL_ERROR` | 500 | falha inesperada |

### Datas

- Datas de entrada são `YYYY-MM-DD`, lidas como o dia do calendário de São Paulo.
- Datas de saída pela API vêm em ISO com offset `-03:00`.
- Ao chamar a camada direto, as datas vêm como `Date`.
- Campos `day` já trazem o `YYYY-MM-DD` de SP, prontos para exibir.

### Tipos de série (fase 2e)

`'warmup' | 'adaptation' | 'work' | 'drop' | 'failure'`. Na transição, a API **aceita** também os nomes antigos (`warm-up` → `warmup`, `adjustment` → `adaptation`, `working` → `work`) e grava sempre o novo. Dados ainda não migrados podem **vir** com o nome antigo até o script `npm run migrate:2e` rodar: compare pelos helpers de [series-type.ts](../backend/src/common/series/series-type.ts), nunca por string.

- Análise de carga (platô, progresso, sugestão, alerta de faixa, deload): `work` e `failure`.
- Volume semanal por músculo: `work`, `failure` e `drop`.

### Tipo de medida (fase 2e)

`measureType: 'load_reps' | 'bodyweight_reps' | 'time' | 'distance'` no exercício do treino. Sem o campo (dados antigos), vale o deduzido das séries: só tempo → `time`, só distância → `distance`, senão `load_reps`. Peso do corpo nunca é deduzido: só o seed ou uma edição marcam. `bodyweight_reps` aceita carga extra opcional (`load`).

### Tipos usados nas respostas

**`ExerciseView`**: exercício do catálogo ou personalizado.

```ts
{
  _id: ObjectId;
  name: string;
  muscleGroup: string;
  measure: 'reps' | 'time' | 'distance';
  custom: boolean;      // true = personalizado do usuário
  videoUrl?: string;
  tip?: string;
}
```

**`Workout`**: treino sem dia fixo.

```ts
{
  _id: ObjectId;
  userId: ObjectId;
  name: string;                     // nome livre
  label?: string;                   // rótulo curto (até 4): "A", "Sup"; dados antigos sem ele → deduzido do nome
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
  exercises: Array<{
    _id: string;                    // id do exercício DENTRO do treino
    name: string;
    muscleGroup: string;
    exerciseId: ObjectId | null;    // id no catálogo / personalizado
    order: number;                  // 1..n
    database: boolean;              // true = veio do catálogo
    groupId?: string;               // circuito/superset
    rounds?: number;                // voltas do circuito
    restBetweenRoundsSec?: number;  // descanso entre voltas
    measureType?: 'load_reps' | 'bodyweight_reps' | 'time' | 'distance';
    perSide?: boolean;              // unilateral
    isMain?: boolean;               // principal: +1 incremento no começo de cada ciclo
    increment?: number;             // incremento de progressão; sem ele, o padrão
    tip?: string;
    videoUrl?: string;
    series: Array<{
      type: SeriesType;             // ver Tipos de série
      order: number;                // 1..n
      repsMin?: number;
      repsMax?: number;
      durationSec?: number;
      distanceM?: number;
      perSide: boolean;
      rirTarget?: number;
      restTime?: number;            // segundos
      suggestedWeight?: number;     // kg; 0 = peso do corpo
      suggestedReps?: number;
      suggestedRestTime?: number;
      suggestedWeightIsNew?: boolean;
    }>;
  }>;
}
```

**`WorkoutSetInput`**: série no formato do brief.

```ts
{
  type?: SeriesType;                 // padrão 'work'; nomes antigos aceitos
  reps?: number;                     // 1–200; o mesmo que repsMin = repsMax
  repsMin?: number;
  repsMax?: number;                  // faixa; repsMax ≥ repsMin
  load?: number;                     // 0–500 kg → suggestedWeight
  rir?: number;                      // 0–10 → rirTarget
  restSec?: number;                  // 1–3600 → restTime
  durationSec?: number;              // 1–3600, série por tempo
  distanceM?: number;                // 1–50000, série por distância
  perSide?: boolean;                 // unilateral
}
```

Cada série precisa de repetições, tempo ou distância.

**`WorkoutExerciseInput`**: um exercício do treino.

```ts
{
  exercise?: string;        // pelo nome (1–80)
  exerciseId?: string;      // ou pelo id do catálogo/personalizado
  muscleGroup?: string;     // 1–40; padrão: o do catálogo, ou 'Outro'
  sets: WorkoutSetInput[];  // 1–20
  groupId?: string;         // 1–20
  rounds?: number;          // 1–20
  tip?: string;             // até 300
  videoUrl?: string;        // até 500
  restBetweenRoundsSec?: number;   // 0–3600
  measureType?: 'load_reps' | 'bodyweight_reps' | 'time' | 'distance';  // padrão: deduzido das séries
  perSide?: boolean;        // padrão: true se alguma série tem perSide
  isMain?: boolean;
  increment?: number;       // 0,25–50 (kg, reps, m ou s, conforme a medida)
}
```

**Incremento padrão** (quando o exercício não tem `increment`): halter/kettlebell 2 kg, barra e máquinas 2,5 kg, peso do corpo +1 rep, distância +5 m, tempo +5 s.

**Principais** do treino: os marcados `isMain`; sem nenhum marcado, o primeiro exercício `load_reps` fora de circuito.

DTO: `WorkoutExerciseDto` ([workout.dto.ts](../backend/src/workouts/dto/workout.dto.ts)).

**Como o exercício é resolvido.** Com `exerciseId`, a camada usa esse exercício. Com `exercise` (nome), ela procura no catálogo, depois nos personalizados do usuário (sem diferenciar acento e maiúsculas). Se o nome não existir em nenhum dos dois, **cria um exercício personalizado**. A medida desse personalizado vem das séries: `time` se todas são por tempo, `distance` se todas são por distância, senão `reps`.

---

## Exercícios

### `listExercises(userId, query?, limit = 50): Promise<ExerciseView[]>`

Lista o catálogo e os personalizados do usuário, com os personalizados primeiro, depois em ordem alfabética.

| parâmetro | tipo | |
|---|---|---|
| `query` | string, até 80 | filtro por trecho do nome, sem acento e sem diferenciar maiúsculas |
| `limit` | 1–200 | padrão 50 |

- **REST:** `GET /catalog/exercises?q=&limit=`. DTO: `ListCatalogQueryDto`.
- **Erros:** só os genéricos.

### `getExercise(userId, exerciseId): Promise<ExerciseView>`

Devolve um exercício do catálogo ou um personalizado do próprio usuário.

- **REST:** `GET /catalog/exercises/:exerciseId`.
- **Erros:**

| code | status | quando |
|---|---|---|
| `EXERCISE_NOT_FOUND` | 404 | id inexistente, malformado ou personalizado de outro usuário |

### `createCustomExercise(userId, { name, muscleGroup, measure?, tip? }): Promise<ExerciseView>`

Cria um exercício personalizado.

| parâmetro | tipo | |
|---|---|---|
| `name` | string, 1–80 | |
| `muscleGroup` | string, 1–40 | |
| `measure` | `'reps' \| 'time' \| 'distance'` | padrão `'reps'` |
| `tip` | string, até 300 | |

- **REST:** `POST /catalog/exercises`. DTO: `CreateCustomExerciseDto`.
- **Erros:**

| code | status | quando |
|---|---|---|
| `EXERCISE_EXISTS` | 409 | o nome normalizado já existe no catálogo ou nos personalizados dele; `existingId` traz o id do existente |

---

## Treinos

### `listWorkouts(userId): Promise<Workout[]>`

Devolve todos os treinos do usuário, em ordem de nome.

- **REST:** `GET /workouts`.
- **Erros:** só os genéricos.

### `getWorkout(userId, workoutId): Promise<Workout>`

- **REST:** `GET /workouts/:workoutId`.
- **Erros:**

| code | status | quando |
|---|---|---|
| `WORKOUT_NOT_FOUND` | 404 | id inexistente, malformado ou de outro usuário |

### `createWorkout(userId, { name, label?, notes?, exercises? }): Promise<Workout>`

| parâmetro | tipo | |
|---|---|---|
| `name` | string, 1–60 | livre; único por usuário (exato, depois de `trim`) |
| `label` | string, 1–4 | padrão: deduzido do nome (a última palavra se tiver até 3 caracteres, "Treino A" → "A"; senão a primeira letra) |
| `notes` | string, até 500 | |
| `exercises` | `WorkoutExerciseInput[]`, até 30 | |

- **REST:** `POST /workouts`. DTO: `CreateWorkoutDto`.
- **Erros:**

| code | status | quando |
|---|---|---|
| `WORKOUT_NAME_TAKEN` | 409 | já existe treino com esse nome |
| `EXERCISE_REQUIRED` | 400 | exercício sem `exercise` nem `exerciseId` |
| `INVALID_SET` | 400 | série sem repetições, tempo nem distância |
| `EXERCISE_NOT_FOUND` | 404 | `exerciseId` inexistente ou de outro usuário |

### `updateWorkout(userId, workoutId, { name?, label?, notes?, exercises?, exerciseOrder? }): Promise<Workout>`

Só os campos enviados mudam. Renomear não muda o rótulo.

| parâmetro | tipo | |
|---|---|---|
| `name` | string, 1–60 | |
| `label` | string, 1–4 | |
| `notes` | string, até 500 | |
| `exercises` | `WorkoutExerciseInput[]`, até 30 | **substitui a lista inteira** (os exercícios ganham ids novos e as sugestões de carga começam do zero) |
| `exerciseOrder` | string[] | os `_id` de **todos** os exercícios do treino, na ordem nova |

- **REST:** `PATCH /workouts/:workoutId`. DTO: `UpdateWorkoutDto`.
- **Erros:**

| code | status | quando |
|---|---|---|
| `WORKOUT_NOT_FOUND` | 404 | |
| `WORKOUT_NAME_TAKEN` | 409 | o nome novo já é de outro treino |
| `INVALID_WORKOUT_UPDATE` | 400 | `exercises` e `exerciseOrder` juntos |
| `INVALID_EXERCISE_ORDER` | 400 | `exerciseOrder` faltando, repetindo ou com id estranho |
| `EXERCISE_REQUIRED`, `INVALID_SET`, `EXERCISE_NOT_FOUND` | | como em `createWorkout` |

### `deleteWorkout(userId, workoutId, { detach? } = {}): Promise<{ deleted: true; workoutId: ObjectId }>`

Apaga o treino. As sessões já feitas guardam `workoutName` e continuam legíveis no histórico. Ferramenta destrutiva: no MCP, use `destructiveHint`. Com `detach` (o app usa), o treino sai antes da fila, dos opcionais e das regras de descanso que o citam.

- **REST:** `DELETE /workouts/:workoutId` (`?detach=true` para tirar do programa).
- **Erros:**

| code | status | quando |
|---|---|---|
| `WORKOUT_NOT_FOUND` | 404 | |
| `WORKOUT_IN_PROGRAM` | 409 | sem `detach`: o treino está na fila, nos opcionais ou numa regra do programa (ativo ou não) |
| `WORKOUT_LAST_IN_PROGRAM` | 409 | com `detach`: é o único treino da fila |

### `replaceWorkoutExercise(userId, workoutId, exerciseId, { exerciseId? \| exercise?, muscleGroup? }): Promise<{ workout; exercise; replaced }>`

Troca o exercício por outro (id do catálogo ou nome; nome novo vira personalizado). Mantém as séries (sem a carga sugerida, que era do antigo), a posição, o circuito (`groupId`, `rounds`, descanso entre voltas), `isMain`, `perSide` e a medida. O novo ganha outro `_id`: o histórico do antigo continua nas sessões e não se mistura com o do novo. `replaced` traz `_id`, `name` e `exerciseId` do antigo.

- **REST:** `POST /workouts/:workoutId/exercises/:exerciseId/replace`.
- **Erros:** `WORKOUT_NOT_FOUND`, `WORKOUT_EXERCISE_NOT_FOUND`, `EXERCISE_NOT_FOUND` (404) e `EXERCISE_REQUIRED` (400).

### `createWorkoutsFromSheet(userId): Promise<Workout[]>`

"Criar a partir da ficha semanal": cada dia de treino da ficha com exercícios vira um treino, na ordem da ficha. Nome do dia ("Segunda", com sufixo " (2)" se já existir), rótulo A, B, C... Copia os exercícios com as séries (tipos normalizados) e a medida. Não mexe na ficha nem no programa: o app põe os treinos na fila e o usuário salva.

- **REST:** `POST /workouts/from-sheet`.
- **Erros:** `SHEET_EMPTY` (400): sem ficha ou sem dia de treino com exercícios.

### `addExerciseToWorkout(userId, workoutId, input: WorkoutExerciseInput): Promise<{ workout: Workout; exercise: Workout['exercises'][number] }>`

Acrescenta o exercício no fim do treino. `exercise._id` é o id dele dentro do treino.

- **REST:** `POST /workouts/:workoutId/exercises`. DTO: `WorkoutExerciseDto`.
- **Erros:**

| code | status | quando |
|---|---|---|
| `WORKOUT_NOT_FOUND` | 404 | |
| `WORKOUT_FULL` | 400 | o treino já tem 30 exercícios |
| `EXERCISE_REQUIRED`, `INVALID_SET`, `EXERCISE_NOT_FOUND` | | como em `createWorkout` |

### `updateWorkoutExercise(userId, workoutId, exerciseId, { sets?, muscleGroup?, groupId?, rounds?, tip?, restBetweenRoundsSec?, measureType?, perSide?, isMain?, increment? }): Promise<Workout>`

`exerciseId` é o `_id` do exercício dentro do treino. Só os campos enviados mudam.

- `sets` substitui todas as séries do exercício e apaga as sugestões delas.
- `groupId: ""` tira o exercício do circuito.
- `tip: ""` apaga a dica.

- **REST:** `PATCH /workouts/:workoutId/exercises/:exerciseId`. DTO: `UpdateWorkoutExerciseDto`.
- **Erros:**

| code | status | quando |
|---|---|---|
| `WORKOUT_NOT_FOUND` | 404 | |
| `WORKOUT_EXERCISE_NOT_FOUND` | 404 | o exercício não está nesse treino |
| `INVALID_SET` | 400 | |

### `removeWorkoutExercise(userId, workoutId, exerciseId): Promise<Workout>`

Tira o exercício do treino e renumera a ordem dos outros. Ferramenta destrutiva.

- **REST:** `DELETE /workouts/:workoutId/exercises/:exerciseId`.
- **Erros:** `WORKOUT_NOT_FOUND` (404) e `WORKOUT_EXERCISE_NOT_FOUND` (404).

### `setSuggestedWeight(userId, workoutId, exerciseId, updates, markAsNew = false): Promise<Workout>`

Define a carga sugerida de séries de um exercício do treino. O app usa nos alertas de platô e de faixa de repetições.

| parâmetro | tipo | |
|---|---|---|
| `updates` | `Array<{ seriesOrder: number; suggestedWeight: number \| null }>`, até 50 | `null` apaga a sugestão; séries que não existem são ignoradas |
| `markAsNew` | boolean | mostra o selo "peso novo"; ao concluir uma sessão em que a série foi feita, o selo sai e a carga sugerida fica |

- **REST:** `PATCH /workouts/:workoutId/exercises/:exerciseId/suggested-weight`. DTO: `BulkSuggestedWeightDto` (carga de 0,5 a 500).
- **Erros:** `WORKOUT_NOT_FOUND` (404) e `WORKOUT_EXERCISE_NOT_FOUND` (404).

---

## Histórico

### `getHistory(userId, { from?, to? }): Promise<History>`

Devolve as sessões feitas no intervalo: concluídas, ou em andamento com séries registradas. Sessões puladas ficam de fora.

| parâmetro | tipo | |
|---|---|---|
| `from` | `YYYY-MM-DD` | padrão: 29 dias antes de `to` (janela de 30 dias) |
| `to` | `YYYY-MM-DD` | padrão: hoje |

O intervalo pode ter no máximo 366 dias.

```ts
{
  from: string; to: string;                     // YYYY-MM-DD
  totals: { sessions: number; sets: number; volume: number };   // volume = Σ kg × reps
  sessions: Array<{                             // mais recente primeiro
    _id: ObjectId; date: Date; day: string;
    status: 'partial' | 'active' | 'completed';
    workoutId: ObjectId | null;                 // null = ficha semanal
    workoutName: string | null;
    dayOfWeek: string;
    program: { cycle; week; rirMin; rirMax; volumeMultiplier; deload } | null;
    ratings: { effort?; sleep?; boxing? } | null;   // 0–10
    activeSeconds: number;
    completedAt: Date | null;
    totalSets: number; totalVolume: number;
    exercises: Array<{
      exerciseId: ObjectId | null; name: string; volume: number;
      sets: Array<{
        type; order;
        weight?; reps?; durationSec?; distanceM?; rirActual?;
        restTime;
      }>;
    }>;
  }>;
  activities: Array<{ _id: ObjectId; date: Date; day: string; type: 'boxing' }>;
}
```

- **REST:** `GET /history?from=&to=`. DTO: `ListRangeQueryDto`.
- **Erros:**

| code | status | quando |
|---|---|---|
| `INVALID_RANGE` | 400 | `from` depois de `to`, ou intervalo acima de 366 dias |
| `BAD_REQUEST` | 400 | data inexistente (ex.: 2026-02-30) |

**Na IA (fase 4):** para o resumo dos últimos 14 dias, agregue `sessions` antes de colocar no prompt. Não mande as séries uma a uma.

### `getProgress(userId, exerciseId): Promise<Progress>`

Mostra a evolução de um exercício (do catálogo ou personalizado), por sessão. A série conta se tiver o mesmo `exerciseId`, ou, nas antigas sem id, o mesmo nome. Melhor série, recorde, e1RM, volume, tempo e distância usam só séries de trabalho (`work` e `failure`).

**e1RM:** Epley ajustado pelo RIR, `carga × (1 + (reps + RIR) / 30)`, só quando reps + RIR ≤ 12. Sem RIR anotado, Epley simples com reps ≤ 10. Fora disso, `null`.

```ts
{
  exercise: ExerciseView;
  totalSessions: number;
  personalRecord: { weight: number; reps: number; date: Date } | null;
  bestE1rm: { e1rm: number; date: Date } | null;
  sessions: Array<{                             // mais antiga primeiro
    sessionId: ObjectId; date: Date; day: string;
    workoutName: string | null;
    deload: boolean;                            // semana de deload
    cycle: number | null; week: number | null;
    cycleLabel: string | null;                  // "ciclo 2 · semana 4 · deload"; null fora do programa
    sets: number;                               // todas as séries do exercício
    workSets: number;                           // work + failure
    bestSet: { weight: number; reps: number; rirActual?: number } | null;   // mais carga; no empate, mais reps
    e1rm: number | null;                        // maior e1RM da sessão
    volume: number;                             // Σ kg × reps das séries de trabalho
    maxDurationSec?: number;                    // séries por tempo
    totalDistanceM?: number;                    // séries por distância
  }>;
}
```

- **REST:** `GET /progress/:exerciseId`.
- **Erros:**

| code | status | quando |
|---|---|---|
| `EXERCISE_NOT_FOUND` | 404 | id inexistente, malformado ou personalizado de outro usuário |

### `getWeeklySetsByMuscle(userId, week?): Promise<WeeklySets>`

Séries por grupo muscular na semana (segunda a domingo, SP) do dia `week` (padrão: hoje). Contam `work`, `failure` e `drop` de sessões não puladas. Série unilateral registrada por lado (`side`) vale meia de cada lado. Grupo: o do catálogo pelo `exerciseId`; senão o do exercício no treino da sessão; senão o do catálogo pelo nome; senão `"Outros"`.

```ts
{
  weekStart: string; weekEnd: string;           // YYYY-MM-DD
  target: { min: 10; max: 12 };
  muscles: Array<{ muscleGroup: string; sets: number; status: 'below' | 'within' | 'above' }>;  // mais séries primeiro
}
```

- **REST:** `GET /progress/weekly-sets?week=YYYY-MM-DD`. DTO: `WeekQueryDto`.
- **Erros:** só os genéricos (`VALIDATION_ERROR` para data malformada).

### `getSuggestion(userId, exerciseId): Promise<Suggestion>`

A última série de trabalho do exercício (do catálogo ou personalizado) e a próxima meta: "Última vez: 24 kg × 6 · subir para 26". O exercício é procurado nos treinos do programa (na ordem da fila), depois nos outros treinos. Dele vêm a faixa de reps, o incremento, a medida e se é principal.

**Regra**, nesta ordem:

1. Semana de deload agora → `deload`: mesma carga (menos séries).
2. Começo de ciclo depois do primeiro, exercício principal, última vez num ciclo anterior → `cycle_increase`: +1 incremento.
3. Última vez foi deload → `keep`.
4. Todas as séries de trabalho da última sessão chegaram ao topo da faixa, com RIR feito ≥ RIR alvo da semana (ou sem RIR anotado) → `increase`: +1 incremento.
5. Senão → `keep`. Tempo e distância não têm faixa: ficam em `keep`, salvo o caso 2.

Peso do corpo sobe 1 rep (a carga extra fica). Distância e tempo sobem o incremento deles.

```ts
{
  exercise: { _id: ObjectId; name: string };
  workout: { workoutId: ObjectId; name: string; label: string; exerciseId: string } | null;
  measureType: 'load_reps' | 'bodyweight_reps' | 'time' | 'distance';
  isMain: boolean;
  lastSession: { sessionId: ObjectId; date: Date; day: string } | null;
  action: 'increase' | 'keep' | 'deload' | 'cycle_increase' | 'no_history';
  last: { weight; reps; rirActual; durationSec; distanceM } | null;   // a série de trabalho mais pesada da última sessão
  next: { weight; reps; durationSec; distanceM } | null;
  increment: number; unit: 'kg' | 'rep' | 'm' | 's';
  reason: string;
  text: string | null;                          // pronto para mostrar; null sem histórico
}
```

- **REST:** `GET /suggestions/:exerciseId`.
- **Erros:** `EXERCISE_NOT_FOUND` (404).

---

## Programa (fase 2e)

Leitura do modo programa, também na camada. Todas usam o fuso de São Paulo.

### `updateProgram(userId, { name?, startDate?, cycleWeeks?, weeks?, rotation?, optional?, restRules?, active?, weeklySessionTarget? }): Promise<Program>`

Atualização parcial do programa (a ferramenta MCP `update_program`). O que não vier fica como está; listas enviadas substituem as atuais. Mudar `cycleWeeks` sem `weeks` mantém as semanas existentes (as novas entram sem RIR e sem deload). Sem programa ainda: `rotation` obrigatória, `startDate` padrão hoje, modo programa ligado. Valida como o `PUT /program`.

- **REST:** não tem rota própria (o app usa `PUT /program`, que substitui tudo).
- **Erros:** `PROGRAM_ROTATION_REQUIRED` (400), `INVALID_PROGRAM` (400: semanas, RIR, treino repetido, fila com mais de 20), `WORKOUT_NOT_FOUND` (404).

### `createProgramFromSheet(userId): Promise<{ workouts; program }>`

`createWorkoutsFromSheet` e, em seguida, os treinos criados no fim da fila (sem programa: cria um com eles, ligado). Ferramenta MCP `create_program_from_sheet`.

### `getQueue(userId): Promise<Queue>`

Cada treino do programa com o estado. A regra de descanso é **aviso forte, não trava**: começar antes pede confirmação na tela.

```ts
{
  ...CycleInfo;                                 // ver getCurrentCycle
  queue: Array<{
    workoutId: string; name: string; label: string;
    optional: boolean;
    state: 'done' | 'next' | 'blocked' | 'optional' | 'pending';
    doneThisWeek: boolean;                      // feito na semana seg–dom atual
    lastDoneAt: Date | null;
    blockedUntil: Date | null;                  // regra de descanso pendente
    reason: string | null;                      // "Liberado quinta · 48 h depois do A"
  }>;
}
```

O próximo da fila fica `next` mesmo com regra pendente (vem com `blockedUntil`). Para os outros, a prioridade é: feito na semana, bloqueado, opcional, pendente.

- **REST:** `GET /program/queue`.
- **Erros:** `PROGRAM_NOT_ACTIVE` (404).

### `getNextInQueue(userId): Promise<{ workout, blockedUntil, reason }>`

O próximo da fila (com `label` e o volume da semana aplicado) e, se a regra de descanso pede espera, até quando e por quê. Sem fila: `workout: null`.

- **REST:** `GET /program/queue/next`.
- **Erros:** `PROGRAM_NOT_ACTIVE` (404).

### `getCurrentCycle(userId, date?): Promise<CycleInfo>`

```ts
{
  cycle: number; week: number; cycleWeeks: number; started: boolean;
  rirMin: number | null; rirMax: number | null;
  volumeMultiplier: number; deload: boolean;
  deloadWeek: number | null;                    // semana de deload do ciclo
  daysUntilDeload: number | null;               // 0 = estamos nele; null = sem deload
  incrementMain: boolean;                       // semana 1 de um ciclo depois do primeiro
  weekStart: string;                            // 1º dia da semana do programa (as semanas contam do início)
  label: string;                                // "ciclo 2 · semana 3 · RIR 1–2"
}
```

No deload ficam `ceil(séries de trabalho × 0,6)` séries, com a mesma carga.

- **REST:** `GET /program/cycle?date=YYYY-MM-DD`. DTO: `DateQueryDto`.
- **Erros:** `PROGRAM_NOT_ACTIVE` (404).

### `getCutRecommendation(userId): Promise<Cut>`

Conta as notas de boxe ≤ 5 seguidas, das mais recentes para trás. Com 2, recomenda cortar os circuitos; com 3 ou mais, também os acessórios (o que não é principal nem circuito). Vale para qualquer treino do programa.

```ts
{
  action: 'cut_circuit' | 'cut_accessories' | null;
  lowStreak: number;
  targets: Array<{ workoutId: string; name: string; label: string; circuitExerciseIds: string[]; accessoryExerciseIds: string[] }>;
  message: string | null;                       // "2 notas de boxe ≤ 5 seguidas: corte os circuitos (C)"
}
```

O aviso `boxing_low_ratings` de `getNext` convive com esta função até a fase R.

- **REST:** `GET /program/cut-recommendation`. Funciona sem programa (sem `targets`).

### `getWeekSummary(userId, date?): Promise<Week>`

A semana (seg–dom, SP) do dia pedido. Funciona sem programa (meta 3).

```ts
{
  weekStart: string; weekEnd: string;
  target: number;                               // Program.weeklySessionTarget, padrão 3
  done: number; remaining: number;              // sessões concluídas; quanto falta para a meta
  boxingDays: number; freeDays: number;
  days: Array<{
    day: string; weekday: 'seg' | 'ter' | 'qua' | 'qui' | 'sex' | 'sáb' | 'dom';
    today: boolean; future: boolean;
    sessions: Array<{ sessionId: string; workoutId: string | null; name: string | null; label: string | null; status: string }>;
    boxing: boolean;
    free: boolean;                              // sem treino nem boxe
  }>;
}
```

- **REST:** `GET /program/week?date=YYYY-MM-DD`. DTO: `DateQueryDto`.

---

## PunchUp (fase P)

Módulo de boxe em casa. Regra em `PunchupService` ([punchup.service.ts](../backend/src/punchup/punchup.service.ts)) e funções puras em [punchup.logic.ts](../backend/src/punchup/punchup.logic.ts); a camada expõe os métodos abaixo para REST, MCP e Coach.

**Dados.** O conteúdo base (sessões, modelos de round, glossário, conquistas, regras de XP) é código, em `backend/src/punchup/content/`. No banco fica só o que é do usuário:

| coleção | o que guarda |
|---|---|
| `punchup_progress` | um por usuário: nível, começo do nível, `startedAt` (desde quando o XP conta), provas aprovadas, conquistas, configurações, vídeos do glossário e golpes além do 6 |
| `punchup_sessions` | sessões feitas, por `clientId` (único por usuário): versão curta, equipamento, tempo de trabalho, rounds, dor, feedback, XP, prova, subida de nível |
| `punchup_round_templates` | modelos de round do usuário (mesmo id substitui o do conteúdo base) |
| `punchup_session_overrides` | ajustes do treinador por sessão (só os campos presentes valem) |

**XP sem contador.** O XP sai das sessões concluídas e dos dias de boxe desde `startedAt` (o do nível, desde `levelStartedAt`). Apagar um "fiz boxe hoje" corrige o XP sozinho.

**Activity.** Ganhou `sources` (`gym`, `punchup`) e `gym` (detalhes do formulário). Sem `sources` (dado antigo) = academia. A sessão do PunchUp concluída acrescenta `punchup` ao dia; o "fiz boxe hoje" e o formulário acrescentam `gym`. `DELETE /activities/:id` num dia que também tem PunchUp tira só a parte da academia (`{ deleted: true, keptPunchup: true }`).

| função | REST | códigos próprios |
|---|---|---|
| `getPunchupContent` | `GET /punchup/content?v=2`: sessões (com ajustes, `shortBlocks` da versão curta e estimativas completa/curta), modelos, glossário, `library` (combos, drills, defesas, temas; P4), `cadence` por nível, conquistas, níveis, regras de XP. Sem `v=2` (app da P2): modelos e aquecimento no formato antigo, sem biblioteca | |
| `getPunchupLibrary` | só MCP: biblioteca por tipo e nível, com `active`, `custom` e a cadência | |
| `upsertPunchupLibraryItem` | só MCP: adiciona (sem id) ou edita um combo, drill ou defesa | `INVALID_LIBRARY_ITEM` (400), `LIBRARY_ITEM_NOT_FOUND` (404) |
| `setPunchupLibraryItemActive` | só MCP: desativa ou reativa um item (o app não sorteia desativados) | `LIBRARY_ITEM_NOT_FOUND` (404) |
| `setPunchupLevelCadence` | só MCP: cadência padrão do nível (2–8 s); null volta ao padrão | `INVALID_CADENCE` (400) |
| `getPunchupProgress` | `GET /punchup/progress`: nível, XP total e do nível, meta, prova liberada e o que falta, próxima sessão, trilha (estados `done`, `next`, `available`, `locked`), conquistas com progresso, semana de boxe, configurações. Cria o progresso no primeiro acesso (Iniciante) | |
| `getPunchupPrecheck` | `GET /punchup/precheck?slug=&short=`: `{ warnings[], suggestShort }` (avisos `boxing_days_over_4`, `heavy_legs_tomorrow`, `punchup_twice_today`) | `PUNCHUP_SESSION_NOT_FOUND` (404) |
| `updatePunchupSettings` | `PATCH /punchup/settings`: `level` (recomeça o XP do nível), `voice`, `voiceEverySec` (10/7/4), `bellVolume`, `stance`, `equipment`, `weeklyBoxingTarget` (1–7), `onboardingDone`, `heavyLegWorkoutIds`, `cadenceMinSec` e `cadenceMaxSec` (2–8, juntos; null nos dois = a do nível; P4) | `INVALID_CADENCE` (400) |
| `getPunchupHistory` | `GET /punchup/history?from=&to=` (padrão 30 dias, máximo 366) | `INVALID_RANGE` (400) |
| `startPunchupSession` | `POST /punchup/sessions` `{ clientId, slug, short?, equipment?, date?, startedAt? }`. Idempotente por `clientId` | `PUNCHUP_SESSION_NOT_FOUND` (404), `INVALID_DATE` (400, até 3 dias atrás) |
| `reportPunchupPain` | `POST /punchup/sessions/:clientId/pain` `{ outcome: stopped \| discomfort, at?, note? }` | `PUNCHUP_SESSION_NOT_FOUND` (404) |
| `completePunchupSession` | `POST /punchup/sessions/:clientId/complete`: escolha da sessão + `workSec`, `durationSec`, `shadowRoundsDone`, feedback (`completedAll`, `breath`, `technique`, `effort`, `note`) e `pain?`. Cria a sessão se o início não chegou. Devolve `{ session, xp, testPassed, levelUp, newAchievements, progress }`. Idempotente | `INVALID_DATE` (400) |
| `logGymBoxing` | `POST /punchup/gym` `{ date?, durationMin?, activities?, moreIntense?, progress?: "yes"|"some"|"no", notes? }`: um por dia, o último vale | `INVALID_DATE` (400) |
| `upsertRoundTemplate` / `deleteRoundTemplate` | `PUT` / `DELETE /punchup/round-templates/:templateId` (editor do app) | `INVALID_ROUND_TEMPLATE`, `INVALID_TEMPLATE_ID` (400), `ROUND_TEMPLATE_IN_USE` (400), `ROUND_TEMPLATE_NOT_FOUND` (404) |
| `updatePunchupSession` | `PATCH /punchup/content/sessions/:slug` `{ title?, theme?, blocks?, short?, coachNote?, reset? }` | `INVALID_PUNCHUP_SESSION` (400) |
| `setGlossaryVideo` | `PUT /punchup/glossary/:itemId/video` `{ url }` (só YouTube; vazio tira) | `INVALID_VIDEO_URL` (400), `GLOSSARY_ITEM_NOT_FOUND` (404) |
| `listPunchupSessions`, `getPunchupSession`, `listRoundTemplates`, `getPunchupGlossary`, `setPunchupCoachNote`, `setExtraPunch` | só MCP | `PUNCH_IN_USE` (400) |

**Regras na conclusão:**
- o tempo de trabalho é limitado a 115% do planejado;
- "Senti dor" com "Encerrar treino" faz a sessão contar como não completa (XP × 0,5, sem punição);
- a prova só vale liberada (antes disso, conta como sessão normal);
- aprovada no nível atual, sobe de nível (o Avançado fica com a trilha livre).

**Migração e seed:** `npm run setup:punchup -- --email=... [--level=intermediate] [--since=YYYY-MM-DD] --dry-run`, por usuário. Marca os dias de boxe antigos com a origem `gym` e cria (ou ajusta) o progresso.

---

## Fora da camada (por enquanto)

O modo programa está em `ProgramService` ([program.service.ts](../backend/src/program/program.service.ts)). A ferramenta `get_training_plan` do MCP vai precisar dele.

| função | REST | códigos próprios |
|---|---|---|
| `getProgram` | `GET /program` → `{ program: Program \| null }` | |
| `upsertProgram` | `PUT /program` (fila e opcionais: até 20 treinos cada; `restRules` por pares ou grupos, ou nenhuma; `weeklySessionTarget` 1–14, padrão 3) | `INVALID_PROGRAM` (400), `WORKOUT_NOT_FOUND` (404) |
| `setActive` | `PATCH /program/active` | `PROGRAM_NOT_FOUND` (404) |
| `getNext` | `GET /program/next` | `PROGRAM_NOT_ACTIVE` (404) |
| `startSession` | `POST /program/sessions` | `PROGRAM_NOT_ACTIVE` (404), `WORKOUT_NOT_IN_PROGRAM` (400), `WORKOUT_NOT_FOUND` (404), `INVALID_DATE` (400), `ALREADY_TRAINED_TODAY` (409), `SESSION_IN_PROGRESS` (409) |
| `logActivity` / `deleteActivity` | `POST` / `DELETE /activities` | `INVALID_DATE` (400), `ACTIVITY_NOT_FOUND` (404) |

`getNext` também devolve **avisos**, em `warnings` (gerais) e em `options[].warnings` (por treino). Eles não são erros: o app mostra e o usuário decide. Cada um tem `code` e `message`:

| code | campos extras |
|---|---|
| `already_trained_today` | |
| `boxing_today` | |
| `min_gap` | `otherWorkoutId`, `otherWorkoutName`, `hoursSince`, `minHours` |
| `boxing_low_ratings` | `level` (1 = cortar o circuito; 2 = também os acessórios), `count`; a mensagem cita os rótulos dos treinos com circuito |

`getNext` devolve também `label` (rótulo) em cada `options[]`.
