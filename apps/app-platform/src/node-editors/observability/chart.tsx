import { useId } from "react";
import type { ReactNode } from "react";
import { sampleMetricTimes, sampleMetrics } from "./examples";

export function SampleNotice({ children }: { children: ReactNode }) {
  return <p className="observability-source"><strong>Sample</strong> {children}</p>;
}

export function TimeSeries({ values, title }: { values: number[]; title: string }) {
  const paint = useId();
  const width = 540, height = 142;
  const inset = { top: 12, right: 12, bottom: 25, left: 42 };
  const peak = Math.max(0.001, ...values);
  const tickMagnitude = 10 ** Math.floor(Math.log10(peak / 4));
  const max = Math.ceil(peak / 4 / tickMagnitude) * tickMagnitude * 4;
  const innerWidth = width - inset.left - inset.right;
  const innerHeight = height - inset.top - inset.bottom;
  const x = (index: number) => inset.left + index / Math.max(1, values.length - 1) * innerWidth;
  const y = (value: number) => inset.top + innerHeight * (1 - value / max);
  const line = values.map((value, index) => `${index ? "L" : "M"}${x(index)} ${y(value)}`).join(" ");
  return <svg viewBox={`0 0 ${width} ${height}`} className="observability-chart" role="img" aria-label={title}>
    <defs><linearGradient id={paint} x2="0" y2="1" gradientUnits="objectBoundingBox">
      <stop offset="0" stopColor="var(--observability-accent)" stopOpacity=".27" />
      <stop offset="1" stopColor="var(--observability-accent)" stopOpacity=".02" />
    </linearGradient></defs>
    {[0, 1, 2, 3, 4].map((index) => {
      const value = max / 4 * index;
      return <g key={index}>
        <line className="observability-gridline" x1={inset.left} x2={width - inset.right} y1={y(value)} y2={y(value)} />
        <text x={inset.left - 8} y={y(value) + 4} textAnchor="end">{Number(value.toPrecision(3))}</text>
      </g>;
    })}
    {values.length > 0 && <>
      <path d={`${line} L${x(values.length - 1)} ${y(0)} L${x(0)} ${y(0)} Z`} fill={`url(#${paint})`} />
      <path className="observability-series" d={line} />
      {values.map((value, index) => <circle key={index} cx={x(index)} cy={y(value)} r="3"><title>{value}</title></circle>)}
    </>}
    {sampleMetricTimes.map((time, index) => <text key={time} x={x(index)} y={height - 7}
      textAnchor={index === 0 ? "start" : index === sampleMetricTimes.length - 1 ? "end" : "middle"}>{time}</text>)}
  </svg>;
}

export function MetricTable({ values, unit }: { values: number[]; unit: string }) {
  return <div className="observability-table-wrap"><table className="observability-table">
    <caption>Sample data points</caption>
    <thead><tr><th scope="col">Time (UTC)</th><th scope="col">{unit}</th></tr></thead>
    <tbody>{values.map((value, index) => <tr key={sampleMetricTimes[index]}>
      <td>{sampleMetricTimes[index]}</td><td>{value}</td>
    </tr>)}</tbody>
  </table></div>;
}

export function SampleWidget({ metric, type }: { metric: string; type: "chart" | "table" }) {
  const sample = Object.hasOwn(sampleMetrics, metric) ? sampleMetrics[metric] : undefined;
  if (!sample) return <p className="observability-muted">{metric ? "No points available for this metric." : "Choose a metric to preview this widget."}</p>;
  const values = sample.series["All operations"];
  return <>
    <SampleNotice>Preview series</SampleNotice>
    {type === "chart" ? <TimeSeries title={`Sample ${metric} series in ${sample.unit}`} values={values} />
      : <MetricTable values={values} unit={sample.unit} />}
  </>;
}
