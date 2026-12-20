"use client";

import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import type { ComponentType } from "react";
import type { PlotParams } from "react-plotly.js/factory";

function ChartLoading() {
  const t = useTranslations("Benchmarks");
  return (
    <div className="flex h-72 items-center justify-center text-sm text-muted-foreground">
      {t("chartLoading")}
    </div>
  );
}

const Plot: ComponentType<PlotParams> = dynamic(
  async () => {
    const [{ default: createPlotlyComponent }, { default: Plotly }] =
      await Promise.all([
        import("react-plotly.js/factory"),
        import("plotly.js-basic-dist-min"),
      ]);
    return createPlotlyComponent(Plotly);
  },
  {
    ssr: false,
    loading: () => <ChartLoading />,
  },
);

export interface BenchmarkChartPoint {
  label: string;
  value: number;
  detail: string;
}

interface BenchmarkChartProps {
  metric: string;
  unit: string;
  higherIsBetter: boolean;
  scope: string;
  points: BenchmarkChartPoint[];
}

export function BenchmarkChart({
  metric,
  unit,
  higherIsBetter,
  scope,
  points,
}: BenchmarkChartProps) {
  const t = useTranslations("Common");

  if (points.length === 0) {
    return null;
  }

  const ordered = [...points].sort((a, b) =>
    higherIsBetter ? a.value - b.value : b.value - a.value,
  );
  const direction = higherIsBetter ? t("higherIsBetter") : t("lowerIsBetter");
  const height = Math.max(240, ordered.length * 56 + 110);

  return (
    <div className="w-full overflow-x-auto">
      <Plot
        data={[
          {
            type: "bar",
            orientation: "h",
            x: ordered.map((p) => p.value),
            y: ordered.map((p) => p.label),
            text: ordered.map(
              (p) => `${p.value.toLocaleString("en-US")} ${unit}`,
            ),
            textposition: "auto",
            hovertext: ordered.map((p) => p.detail),
            hovertemplate: `<b>%{y}</b><br>%{x} ${unit}<br>%{hovertext}<extra></extra>`,
            marker: {
              color: "#2563eb",
              line: { width: 0 },
            },
          },
        ]}
        layout={{
          autosize: true,
          height,
          margin: { l: 210, r: 32, t: 48, b: 48 },
          paper_bgcolor: "rgba(0,0,0,0)",
          plot_bgcolor: "rgba(0,0,0,0)",
          title: {
            text: `${metric} — ${scope} (${direction})`,
            font: { size: 14 },
          },
          xaxis: {
            title: { text: `${metric} (${unit})` },
            zeroline: true,
            gridcolor: "rgba(148,163,184,0.2)",
          },
          yaxis: {
            automargin: true,
          },
        }}
        config={{
          displaylogo: false,
          responsive: true,
          modeBarButtonsToRemove: ["lasso2d", "select2d"],
        }}
        useResizeHandler
        style={{ width: "100%", height }}
      />
    </div>
  );
}
