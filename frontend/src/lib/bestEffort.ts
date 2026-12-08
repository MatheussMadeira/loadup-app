/**
 * Roda uma gravação que não pode travar o treino (peso sugerido depois de um
 * alerta, por exemplo): se falhar, avisa e segue. Devolve se deu certo.
 * Sem isso, um erro de rede pulava o avanço para a próxima série.
 */
export async function bestEffort(
  task: () => Promise<unknown>,
  onError: (error: unknown) => void,
): Promise<boolean> {
  try {
    await task();
    return true;
  } catch (error) {
    onError(error);
    return false;
  }
}
