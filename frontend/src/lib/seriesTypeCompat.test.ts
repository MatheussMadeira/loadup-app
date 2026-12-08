import { describe, expect, it } from "vitest";

import { legacySeriesTypes } from "./seriesTypeCompat";

describe("tipos de série novos da API nas telas atuais", () => {
  it("troca type e seriesType em qualquer nível, mantém o resto", () => {
    const fromApi = {
      days: [{ exercises: [{ name: "Supino", series: [{ type: "warmup" }, { type: "adaptation" }, { type: "work" }] }] }],
      records: [{ seriesType: "failure" }, { seriesType: "drop" }, { seriesType: "working" }],
      notification: { type: "rep_range" },
      activity: { type: "boxing" },
    };
    expect(legacySeriesTypes(fromApi)).toEqual({
      days: [{ exercises: [{ name: "Supino", series: [{ type: "warm-up" }, { type: "adjustment" }, { type: "working" }] }] }],
      records: [{ seriesType: "working" }, { seriesType: "working" }, { seriesType: "working" }],
      notification: { type: "rep_range" },
      activity: { type: "boxing" },
    });
  });

  it("valores soltos e nulos passam direto", () => {
    expect(legacySeriesTypes(null)).toBeNull();
    expect(legacySeriesTypes("work")).toBe("work");
    expect(legacySeriesTypes([1, { type: "work" }])).toEqual([1, { type: "working" }]);
  });
});
