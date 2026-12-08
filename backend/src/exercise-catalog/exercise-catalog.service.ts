import { ConflictException, Injectable, Logger, NotFoundException, OnApplicationBootstrap } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { normalizeExerciseName } from '../common/utils/exercise-name.util';
import { isValidObjectIdString, toObjectId } from '../common/utils/object-id.util';
import { escapeRegex } from '../common/utils/regex.util';
import { CatalogExercise, CatalogExerciseDocument, ExerciseMeasure } from './catalog-exercise.schema';
import { loadCatalogIndex, seedCatalog } from './catalog-seed';

/**
 * Exercícios com id (fase 2): o catálogo e os personalizados de cada usuário.
 */
@Injectable()
export class ExerciseCatalogService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ExerciseCatalogService.name);
  /** Catálogo em memória: nome normalizado → _id. */
  private catalogIndex = new Map<string, Types.ObjectId>();

  constructor(
    @InjectModel(CatalogExercise.name)
    private readonly model: Model<CatalogExerciseDocument>,
  ) {}

  async onApplicationBootstrap() {
    const { total, inserted } = await seedCatalog(this.model);
    this.catalogIndex = await loadCatalogIndex(this.model);
    if (inserted) this.logger.log(`Catálogo: ${inserted} de ${total} exercícios criados`);
  }

  /**
   * Id do exercício com este nome para o usuário: o do catálogo, se houver;
   * senão um personalizado dele; senão null (o record guarda só o nome).
   */
  async resolveId(userId: string, exerciseName: string): Promise<Types.ObjectId | null> {
    const normalized = normalizeExerciseName(exerciseName);
    const fromCatalog = this.catalogIndex.get(normalized);
    if (fromCatalog) return fromCatalog;
    const custom = await this.model
      .findOne({ ownerId: toObjectId(userId), normalizedName: normalized })
      .select('_id')
      .lean<{ _id: Types.ObjectId }>()
      .exec();
    return custom?._id ?? null;
  }

  /**
   * listExercises: catálogo + personalizados do usuário, filtrando pelo nome
   * (sem acento e sem diferenciar maiúsculas). Personalizados vêm primeiro.
   */
  async listExercises(userId: string, query?: string, limit = 50): Promise<ExerciseView[]> {
    const filter: Record<string, unknown> = { ownerId: { $in: [null, toObjectId(userId)] } };
    const normalized = query ? normalizeExerciseName(query) : '';
    if (normalized) filter.normalizedName = new RegExp(escapeRegex(normalized));
    const docs = await this.model
      .find(filter)
      .sort({ ownerId: -1, normalizedName: 1 })
      .limit(limit)
      .lean<CatalogExerciseLean[]>()
      .exec();
    return docs.map(toView);
  }

  /** Exercício do catálogo ou personalizado do próprio usuário; 404 para o de outro. */
  async getExercise(userId: string, exerciseId: string): Promise<ExerciseView> {
    const doc = isValidObjectIdString(exerciseId)
      ? await this.model
          .findOne({ _id: toObjectId(exerciseId), ownerId: { $in: [null, toObjectId(userId)] } })
          .lean<CatalogExerciseLean>()
          .exec()
      : null;
    if (!doc) throw new NotFoundException({ message: 'Exercício não encontrado', code: 'EXERCISE_NOT_FOUND' });
    return toView(doc);
  }

  /**
   * Grupo muscular de vários exercícios de uma vez (volume semanal): pelos
   * ids e pelos nomes normalizados, no catálogo e nos personalizados dele.
   */
  async muscleGroupIndex(userId: string, ids: Types.ObjectId[], normalizedNames: string[]) {
    const docs = await this.model
      .find({
        ownerId: { $in: [null, toObjectId(userId)] },
        $or: [{ _id: { $in: ids } }, { normalizedName: { $in: normalizedNames } }],
      })
      .select('_id normalizedName muscleGroup ownerId')
      .lean<Array<{ _id: Types.ObjectId; normalizedName: string; muscleGroup: string; ownerId: Types.ObjectId | null }>>()
      .exec();
    const byId = new Map(docs.map((d) => [String(d._id), d.muscleGroup]));
    const byName = new Map<string, string>();
    // Catálogo vence o personalizado com o mesmo nome.
    for (const d of [...docs].sort((a, b) => (a.ownerId ? 0 : 1) - (b.ownerId ? 0 : 1))) byName.set(d.normalizedName, d.muscleGroup);
    return { byId, byName };
  }

  /** Procura pelo nome (catálogo, depois personalizado do usuário). */
  async findByName(userId: string, name: string): Promise<ExerciseView | null> {
    const normalizedName = normalizeExerciseName(name);
    const docs = await this.model
      .find({ normalizedName, ownerId: { $in: [null, toObjectId(userId)] } })
      .lean<CatalogExerciseLean[]>()
      .exec();
    const doc = docs.find((d) => d.ownerId === null) ?? docs[0];
    return doc ? toView(doc) : null;
  }

  /** Cria um exercício personalizado. 409 se o nome já existe no catálogo ou nos dele. */
  async createCustom(userId: string, data: CustomExerciseInput): Promise<ExerciseView> {
    const existing = await this.findByName(userId, data.name);
    if (existing) {
      throw new ConflictException({
        message: existing.custom
          ? 'Você já tem um exercício com esse nome'
          : 'Esse exercício já existe no catálogo',
        code: 'EXERCISE_EXISTS',
        existingId: String(existing._id),
      });
    }
    const doc = await this.model.create({
      name: data.name.trim(),
      normalizedName: normalizeExerciseName(data.name),
      muscleGroup: data.muscleGroup.trim(),
      measure: data.measure ?? 'reps',
      ...(data.tip && { tip: data.tip }),
      ownerId: toObjectId(userId),
    });
    return toView(doc.toObject() as CatalogExerciseLean);
  }

  /** O existente com esse nome (catálogo ou dele) ou um personalizado novo. */
  async findOrCreateCustom(
    userId: string,
    data: CustomExerciseInput,
  ): Promise<{ exercise: ExerciseView; created: boolean }> {
    const existing = await this.findByName(userId, data.name);
    if (existing) return { exercise: existing, created: false };
    try {
      return { exercise: await this.createCustom(userId, data), created: true };
    } catch (err) {
      // Corrida com outro pedido igual: o índice único barrou, o outro criou.
      const again = await this.findByName(userId, data.name);
      if (again) return { exercise: again, created: false };
      throw err;
    }
  }
}

export interface CustomExerciseInput {
  name: string;
  muscleGroup: string;
  measure?: ExerciseMeasure;
  tip?: string;
}

/** O que a API devolve de um exercício (catálogo ou personalizado). */
export interface ExerciseView {
  _id: Types.ObjectId;
  name: string;
  muscleGroup: string;
  measure: ExerciseMeasure;
  custom: boolean;
  videoUrl?: string;
  tip?: string;
}

type CatalogExerciseLean = CatalogExercise & { _id: Types.ObjectId };

const toView = (d: CatalogExerciseLean): ExerciseView => ({
  _id: d._id,
  name: d.name,
  muscleGroup: d.muscleGroup,
  measure: d.measure ?? 'reps',
  custom: d.ownerId !== null && d.ownerId !== undefined,
  ...(d.videoUrl && { videoUrl: d.videoUrl }),
  ...(d.tip && { tip: d.tip }),
});
