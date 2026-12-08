# Camada de serviço: `TrainingDomainService`

Base das ferramentas do servidor MCP (fase 3) e da IA do app (fase 4).

- **Código:** [backend/src/training-domain/training-domain.service.ts](../backend/src/training-domain/training-domain.service.ts).
- **Rotas REST que chamam a camada:** [training-domain.controller.ts](../backend/src/training-domain/training-domain.controller.ts).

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
  name: string;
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
    tip?: string;
    videoUrl?: string;
    series: Array<{
      type: 'warm-up' | 'adjustment' | 'working';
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
  type?: 'warm-up' | 'adjustment' | 'working';  // padrão 'working'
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
}
```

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

### `createWorkout(userId, { name, notes?, exercises? }): Promise<Workout>`

| parâmetro | tipo | |
|---|---|---|
| `name` | string, 1–60 | único por usuário (exato, depois de `trim`) |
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

### `updateWorkout(userId, workoutId, { name?, notes?, exercises?, exerciseOrder? }): Promise<Workout>`

Só os campos enviados mudam.

| parâmetro | tipo | |
|---|---|---|
| `name` | string, 1–60 | |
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

### `deleteWorkout(userId, workoutId): Promise<{ deleted: true; workoutId: ObjectId }>`

Apaga o treino. As sessões já feitas guardam `workoutName` e continuam legíveis no histórico. Ferramenta destrutiva: no MCP, use `destructiveHint`.

- **REST:** `DELETE /workouts/:workoutId`.
- **Erros:**

| code | status | quando |
|---|---|---|
| `WORKOUT_NOT_FOUND` | 404 | |
| `WORKOUT_IN_PROGRAM` | 409 | o treino está na fila ou nos opcionais do programa (ativo ou não); tire de lá antes |

### `addExerciseToWorkout(userId, workoutId, input: WorkoutExerciseInput): Promise<{ workout: Workout; exercise: Workout['exercises'][number] }>`

Acrescenta o exercício no fim do treino. `exercise._id` é o id dele dentro do treino.

- **REST:** `POST /workouts/:workoutId/exercises`. DTO: `WorkoutExerciseDto`.
- **Erros:**

| code | status | quando |
|---|---|---|
| `WORKOUT_NOT_FOUND` | 404 | |
| `WORKOUT_FULL` | 400 | o treino já tem 30 exercícios |
| `EXERCISE_REQUIRED`, `INVALID_SET`, `EXERCISE_NOT_FOUND` | | como em `createWorkout` |

### `updateWorkoutExercise(userId, workoutId, exerciseId, { sets?, muscleGroup?, groupId?, rounds?, tip? }): Promise<Workout>`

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

Mostra a evolução de um exercício (do catálogo ou personalizado), por sessão. A série conta se tiver o mesmo `exerciseId`, ou, nas antigas sem id, o mesmo nome.

```ts
{
  exercise: ExerciseView;
  totalSessions: number;
  personalRecord: { weight: number; reps: number; date: Date } | null;
  sessions: Array<{                             // mais antiga primeiro
    sessionId: ObjectId; date: Date; day: string;
    workoutName: string | null;
    deload: boolean;
    sets: number;
    bestSet: { weight: number; reps: number } | null;   // mais carga; no empate, mais reps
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

---

## Fora da camada (por enquanto)

O modo programa está em `ProgramService` ([program.service.ts](../backend/src/program/program.service.ts)). A ferramenta `get_training_plan` do MCP vai precisar dele.

| função | REST | códigos próprios |
|---|---|---|
| `getProgram` | `GET /program` → `{ program: Program \| null }` | |
| `upsertProgram` | `PUT /program` | `INVALID_PROGRAM` (400), `WORKOUT_NOT_FOUND` (404) |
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
| `boxing_low_ratings` | `level` (1 = cortar o circuito do C; 2 = também os acessórios), `count` |
