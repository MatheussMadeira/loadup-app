/** Escapa os metacaracteres de regex para a busca ser por texto literal. */
export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
