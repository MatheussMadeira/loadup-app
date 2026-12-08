import { onlineManager, type QueryClient } from "@tanstack/react-query";

import { progressionService } from "@/services/progressionService";
import type { SeriesType } from "@/types";

/**
 * Teto de espera pela rede para o card da próxima série no descanso. Passou
 * disso, o card mostra o que já se sabe (peso da série anterior na sessão).
 */
export const CHART_LOOKUP_TIMEOUT_MS = 2500;

type ChartData = Awaited<ReturnType<typeof progressionService.getChart>>;

const lastWeightOf = (chart: ChartData | undefined): number | null =>
  chart?.chartData[chart.chartData.length - 1]?.weight ?? null;

/**
 * Último peso do exercício no gráfico de progressão, para a prévia do
 * descanso. Nunca trava o treino:
 * - com o gráfico em cache, responde dele na hora;
 * - sem rede, não busca (no modo padrão o fetchQuery ficava pausado para
 *   sempre, o card da próxima série não carregava e a série nem avançava);
 * - com rede ruim, desiste depois de CHART_LOOKUP_TIMEOUT_MS.
 */
export async function chartLastWeight(
  queryClient: QueryClient,
  exerciseName: string,
  seriesType: SeriesType,
  timeoutMs = CHART_LOOKUP_TIMEOUT_MS,
): Promise<number | null> {
  const queryKey = ["progression", "chart", exerciseName, seriesType];
  const cached = queryClient.getQueryData<ChartData>(queryKey);
  if (cached) return lastWeightOf(cached);
  if (!onlineManager.isOnline()) return null;

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
  });
  try {
    const fetched = queryClient
      .fetchQuery({
        queryKey,
        queryFn: () => progressionService.getChart(exerciseName, seriesType),
        // Sem retry aqui: quem espera é o usuário, no meio do descanso.
        retry: false,
      })
      .then(lastWeightOf, () => null);
    return await Promise.race([fetched, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
