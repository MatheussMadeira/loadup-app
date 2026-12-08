import { Model, Types } from 'mongoose';
import catalogJson from '../assets/exercises.json';
import { normalizeExerciseName } from '../common/utils/exercise-name.util';

interface CatalogJsonEntry {
  name: string;
  muscleGroup: string;
  videoUrl?: string;
  tip?: string;
}

export const CATALOG_ENTRIES = catalogJson as CatalogJsonEntry[];

/**
 * Garante os exercícios do catálogo na coleção, com ids estáveis: upsert por
 * (ownerId null, nome normalizado). Rodar de novo não duplica nem troca ids;
 * só atualiza grupo, vídeo e dica se o JSON mudar. Usado no boot da API e
 * pelo script de migração.
 */
export async function seedCatalog(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  model: Model<any>,
  entries: CatalogJsonEntry[] = CATALOG_ENTRIES,
): Promise<{ total: number; inserted: number }> {
  if (!entries.length) return { total: 0, inserted: 0 };
  const result = await model.bulkWrite(
    entries.map((entry) => ({
      updateOne: {
        filter: { ownerId: null, normalizedName: normalizeExerciseName(entry.name) },
        update: {
          $set: {
            muscleGroup: entry.muscleGroup,
            videoUrl: entry.videoUrl,
            tip: entry.tip,
          },
          $setOnInsert: { name: entry.name, measure: 'reps', ownerId: null },
        },
        upsert: true,
      },
    })),
    { ordered: false },
  );
  return { total: entries.length, inserted: result.upsertedCount };
}

/** Mapa nome normalizado → _id dos exercícios do catálogo. */
export async function loadCatalogIndex(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  model: Model<any>,
): Promise<Map<string, Types.ObjectId>> {
  const docs = await model
    .find({ ownerId: null })
    .select('_id normalizedName')
    .lean<Array<{ _id: Types.ObjectId; normalizedName: string }>>()
    .exec();
  return new Map(docs.map((d) => [d.normalizedName, d._id]));
}
