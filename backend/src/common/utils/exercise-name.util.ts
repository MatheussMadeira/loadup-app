/**
 * Nome de exercício para comparação: minúsculas, sem acentos, espaços
 * colapsados. "Supino  Inclinado " e "supino inclinado" são o mesmo
 * exercício; "Elevação" e "Elevacao" também.
 */
export function normalizeExerciseName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
