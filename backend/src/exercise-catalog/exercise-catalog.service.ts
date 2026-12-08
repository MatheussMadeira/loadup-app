import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { normalizeExerciseName } from '../common/utils/exercise-name.util';
import { toObjectId } from '../common/utils/object-id.util';
import { CatalogExercise, CatalogExerciseDocument } from './catalog-exercise.schema';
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
}
