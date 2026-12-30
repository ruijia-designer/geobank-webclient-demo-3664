import { Fragment, useCallback, useEffect, useId, useState, type PointerEvent } from 'react';
import { useTranslation } from '../../i18n';
import './Charts.css';

export type ChartSeries = {
  label: string;
  values: number[];
  color?: string;
  type?: 'bar' | 'line';
  axis?: 'left' | 'right';
  labelZero?: boolean;
  cumulativeOf?: ChartSeries;
  /** Standalone cumulative line without an annual counterpart in the chart. */
  cumulativeTotal?: boolean;
};

export type ChartDatum = { label: string; value: number; color?: string };
export type ChartBranch = ChartDatum & { children?: ChartDatum[] };

type DistributionProps<T extends ChartDatum = ChartDatum> = { data: T[]; unit?: string; label?: string };
export type ChartAxisLabels = { left: string[]; right: string[] };
type SeriesProps = {
  labels: string[];
  series: ChartSeries[];
  kind?: 'grouped' | 'stacked-bars' | 'stacked-area';
  metricBars?: boolean;
  unit?: string;
  rightUnit?: string;
  axisTitle?: string;
  rightAxisTitle?: string;
  reserveAxes?: ChartAxisLabels;
  legendLayout?: Pick<ChartSeries, 'label' | 'type'>[];
  label?: string;
};

const chartHues = ['blue', 'teal', 'slate', 'violet', 'green', 'periwinkle', 'indigo', 'aqua'];
export const chartColors = chartHues.map(color => `var(--gb-series-${color})`);
const paint = (item: { color?: string }, index: number) => item.color ?? chartColors[index % chartColors.length];
const positive = (value: number | undefined) => Number.isFinite(value) ? Math.max(0, value ?? 0) : 0;
const valueAt = (series: ChartSeries, index: number) => positive(series.values[index]);
const sum = (data: ChartDatum[]) => data.reduce((total, item) => total + positive(item.value), 0);
const amount = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });
function percentageValue(value: number, total: number) {
  if (!total || !value) return '0';
  if (value / total < 0.001) return '<0.1';
  if (value < total && value / total > 0.999) return '>99.9';
  return amount.format(Math.round(1000 * value / total) / 10);
}
const percentage = (value: number, total: number) => percentageValue(value, total) + '%';

function useChartSize(initialWidth: number, initialHeight: number, fillHeight: boolean) {
  const [size, setSize] = useState({ width: initialWidth, height: initialHeight });
  const ref = useCallback((element: HTMLDivElement | null) => {
    if (!element) return;
    const measure = () => {
      const rect = element.getBoundingClientRect();
      const height = fillHeight ? rect.height : initialHeight;
      if (rect.width <= 0 || height <= 0) return;
      setSize(previous => rect.width === previous.width && height === previous.height
        ? previous : { width: rect.width, height });
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [fillHeight, initialHeight]);
  return { ref, width: size.width, height: fillHeight ? size.height : initialHeight };
}

function chartHover<T>(value: T, setHovered: (value: T | null) => void) {
  return {
    onPointerEnter: (event: PointerEvent) => { if (event.pointerType !== 'touch') setHovered(value); },
    onPointerLeave: (event: PointerEvent) => { if (event.pointerType !== 'touch') setHovered(null); },
  };
}

function preventPointerFocus(event: PointerEvent) {
  if (event.button === 0) event.preventDefault();
}

function EmptyChart() {
  const { locale } = useTranslation();
  return <div className="gb-chart-empty">{locale === 'zh' ? '暂无统计数据' : 'No data in this range'}</div>;
}

type TipLine = { label: string; value: number; color: string };
function placeTooltip(anchor: number) {
  const right = anchor > 0.5;
  const distance = (right ? 1 - anchor : anchor) * 100;
  const offset = `clamp(0px, calc(${distance}% + var(--gb-tip-gap, 7px)), max(0px, calc(100% - var(--gb-tip-width))))`;
  return right ? { right: offset } : { left: offset };
}

function ChartTip({ title, rows, anchor }: { title: string; rows: TipLine[]; anchor: number }) {
  return <div className="gb-chart-tip gb-chart-list-tip" aria-hidden="true" style={placeTooltip(anchor)}>
    <strong className="gb-chart-tip-title">{title}</strong>
    <dl>{rows.map((row, i) => <Fragment key={i}>
      <dt><i aria-hidden="true" style={{ background: row.color }} />{row.label}</dt>
      <dd>{amount.format(row.value)}</dd>
    </Fragment>)}</dl>
  </div>;
}

type ComparisonRow = {
  label: string;
  annual: number[];
  cumulative: number[];
  annualColor?: string;
  annualLine?: boolean;
  lineColor?: string;
  total?: boolean;
};

function ComparisonValue({ value, color, line }: { value: number; color?: string; line?: boolean }) {
  return <>
    {color && <td className="gb-comparison-marker"><i aria-hidden="true"
      className={line ? 'gb-line-key' : undefined} style={{ backgroundColor: color }} /></td>}
    <td className="gb-comparison-value" colSpan={color ? undefined : 2}><b>{amount.format(value)}</b></td>
  </>;
}

function ComparisonTip({ year, index, anchor, rows }: {
  year: string; index: number; anchor: number; rows: ComparisonRow[];
}) {
  const { locale } = useTranslation();
  const zh = locale === 'zh';
  return <div className="gb-chart-tip gb-comparison-tip" aria-hidden="true" style={placeTooltip(anchor)}>
    <header className="gb-chart-tip-title"><strong>{year}</strong></header>
    <table>
      <thead><tr><td /><th colSpan={2}>{zh ? '当年' : 'Annual'}</th><th colSpan={2}>{zh ? '累积' : 'Cumulative'}</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.label} className={row.total ? 'gb-comparison-total' : undefined}>
        <th scope="row"><span>{row.label}</span></th>
        <ComparisonValue value={positive(row.annual[index])} color={row.annualColor} line={row.annualLine} />
        <ComparisonValue value={positive(row.cumulative[index])} color={row.lineColor} line />
      </tr>)}</tbody>
    </table>
  </div>;
}

// Dual axes share four intervals so regrouping bars cannot rescale their companion lines.
const axisIntervals = 4;
function axisScale(maximum: number, integer: boolean) {
  if (!(maximum > 0)) return { interval: 1, steps: axisIntervals };
  const target = maximum / axisIntervals;
  const base = 10 ** Math.floor(Math.log10(target));
  const factor = [1, 2, 2.5, 5, 10].find(value => value * base >= target) ?? 10;
  const interval = integer ? Math.max(1, Math.ceil(factor * base)) : factor * base;
  const steps = Math.ceil(maximum / interval);
  return { interval, steps };
}

function barOutline(center: number, width: number, top: number, bottom: number) {
  const left = center - width / 2, right = center + width / 2;
  const radiusX = Math.min(2.5, width / 4);
  const radiusY = Math.min(radiusX, (bottom - top) / 2);
  const shoulder = top + radiusY;
  return `M ${left} ${bottom} V ${shoulder} A ${radiusX} ${radiusY} 0 0 1 ${left + radiusX} ${top}` +
    ` H ${right - radiusX} A ${radiusX} ${radiusY} 0 0 1 ${right} ${shoulder} V ${bottom} Z`;
}

function areaPointSizes(layers: number[][], y: (value: number) => number) {
  const gaps = layers.slice(1).flatMap((layer, j) =>
    layer.map((value, i) => y(layers[j][i]) - y(value)));
  // Use one outer diameter across the chart so the points stay round and steady between years.
  const diameter = Math.min(5.6, 0.88 * Math.min(...gaps.filter(gap => gap > 0)));
  const strokeWidth = diameter * 0.14;
  return { idleRadius: Math.min(2.2, diameter * 0.4), activeRadius: (diameter - strokeWidth) / 2, strokeWidth };
}

export function CartesianChart({ labels, series, kind = 'grouped', metricBars = false, unit = '', rightUnit = '', axisTitle = unit, rightAxisTitle = rightUnit, label, reserveAxes, legendLayout }: SeriesProps) {
  const { locale } = useTranslation();
  const { ref, width, height } = useChartSize(640, 178, true);
  const stackClipId = useId();
  const [active, setActive] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const stack = kind === 'stacked-area';
  const stackedBars = kind === 'stacked-bars';
  const left = series.filter(s => stack || s.axis !== 'right');
  const right = stack ? [] : series.filter(s => s.axis === 'right');
  const bars = stack ? [] : series.filter(s => s.type !== 'line');
  const hasBars = bars.length > 0;
  const totalBars = (collection: ChartSeries[]) => labels.map((_, i) =>
    collection.reduce((n, s) => n + (s.type === 'line' ? 0 : valueAt(s, i)), 0));
  const stackTotals = stackedBars ? { left: totalBars(left), right: totalBars(right) } : undefined;
  const chartValues = (collection: ChartSeries[], totals?: number[]) => labels.flatMap((_, i) => {
    if (stack) return [collection.reduce((n, s) => n + valueAt(s, i), 0)];
    if (!totals) return collection.map(s => valueAt(s, i));
    return [totals[i], ...collection.filter(s => s.type === 'line').map(s => valueAt(s, i))];
  });
  const values = chartValues(left, stackTotals?.left), secondValues = chartValues(right, stackTotals?.right);
  if (!labels.length || ![...values, ...secondValues].some(value => value > 0)) {
    return <div className="gb-chart-series"><div className="gb-chart-plot" ref={ref}><EmptyChart /></div></div>;
  }
  const primary = axisScale(Math.max(0, ...values), values.every(Number.isInteger));
  const secondary = axisScale(Math.max(0, ...secondValues), secondValues.every(Number.isInteger));
  const compact = new Intl.NumberFormat(locale === 'zh' ? 'zh-CN' : 'en', { notation: 'compact', maximumFractionDigits: 2 });
  const axisLabel = (n: number) => Math.abs(n) >= 10000 ? compact.format(n) : amount.format(n);
  const steps = right.length ? axisIntervals : primary.steps;
  const top = Math.min(27, height * 0.22), bottom = height - Math.min(27, height * 0.24);
  const ticks = Array.from({ length: steps + 1 }, (_, i) => bottom - (bottom - top) * i / steps);
  const axisInset = (title: string, interval: number, reserved: string[] = []) => {
    const texts = [title, ...reserved, ...ticks.map((_, i) => axisLabel(i * interval))];
    const textWidth = (text: string) => Array.from(text).reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 12 : 7), 0);
    return Math.max(32, ...texts.map(text => textWidth(text) + 12));
  };
  const x0 = axisInset(axisTitle, primary.interval, reserveAxes?.left);
  const rightInset = right.length ? axisInset(rightAxisTitle, secondary.interval, reserveAxes?.right) : 16;
  const x1 = Math.max(x0 + 10, width - rightInset);
  const alignEndpoints = stack && labels.length > 1;
  const step = (x1 - x0) / (alignEndpoints ? labels.length - 1 : labels.length);
  const x = (index: number) => x0 + step * (alignEndpoints ? index : index + 0.5);
  const hitBoundary = (index: number) => Math.max(x0, Math.min(x1, x(index) - step / 2));
  const y = (value: number, s?: Pick<ChartSeries, 'axis'>) => bottom - (bottom - top) * value /
    (steps * (s?.axis === 'right' && !stack ? secondary.interval : primary.interval));
  const labeledIndices = labels.map((_, i) => i);
  const lastLabel = labeledIndices.length - 1;
  const labelEvery = Math.max(1, Math.ceil(labeledIndices.length / Math.max(2, Math.floor((x1 - x0) / 52))));
  const visibleTicks = new Set(labeledIndices.filter((_, i) =>
    i === 0 || i === lastLabel || (i % labelEvery === 0 && i <= lastLabel - labelEvery)));
  const barGroupWidth = Math.min(88, step * 0.68);
  const barSlot = stackedBars ? barGroupWidth : barGroupWidth / Math.max(1, bars.length);
  const barWidth = Math.max(0.6, Math.min(48, barSlot * 0.83));
  const seriesColor = (s: Pick<ChartSeries, 'color' | 'type'>, i: number) => metricBars && s.type !== 'line' ? 'var(--gb-metric-fill)' : paint(s, i);
  const comparisons: ComparisonRow[] = series.flatMap((line, i) => {
    const annual = line.cumulativeOf;
    if (!annual) return [];
    const annualIndex = series.indexOf(annual);
    return [{ label: annual.label, annual: annual.values, cumulative: line.values, annualLine: annual.type === 'line',
      lineColor: seriesColor(line, i), annualColor: annualIndex >= 0 ? seriesColor(annual, annualIndex) : undefined }];
  });
  if (series.some(line => line.cumulativeTotal)) {
    const columnTotals = (column: 'annual' | 'cumulative') => labels.map((_, i) =>
      comparisons.reduce((sum, row) => sum + positive(row[column][i]), 0));
    comparisons.push({ label: locale === 'zh' ? '合计' : 'Total', total: true,
      annual: columnTotals('annual'), cumulative: columnTotals('cumulative') });
  }
  const tipRows = (at: number) => series.map((s, i) => ({
    label: s.label, color: seriesColor(s, i), value: valueAt(s, at),
  }));
  const accumulated = labels.map(() => 0);
  const barBases = { left: labels.map(() => 0), right: labels.map(() => 0) };
  const stackedValues = stack ? series.map(s => labels.map((_, i) => (accumulated[i] += valueAt(s, i)))) : [];
  const current = active ?? (comparisons.length || metricBars ? focused : null);
  const at = current !== null && current < labels.length ? current : null;
  const areaPoints = areaPointSizes(stackedValues, y);
  const cursor = at !== null && !metricBars && <line className="gb-chart-cursor" x1={x(at)} x2={x(at)} y1={top} y2={bottom} />;
  const describeYear = (i: number) => {
    const descriptions = comparisons.length ? comparisons.map(row => {
      const totalValue = [amount.format(positive(row.cumulative[i])), rightUnit].filter(Boolean).join(' ');
      const currentValue = [amount.format(positive(row.annual[i])), unit].filter(Boolean).join(' ');
      return locale === 'zh' ? `${row.label} 当年 ${currentValue}，累积 ${totalValue}` :
        `${row.label} annual ${currentValue}, cumulative ${totalValue}`;
    }) : series.map(s => [s.label, amount.format(valueAt(s, i)), s.axis === 'right' ? rightUnit : unit].filter(Boolean).join(' '));
    return [labels[i], ...descriptions].join(locale === 'zh' ? '，' : ', ');
  };
  const renderLegend = (items: Pick<ChartSeries, 'label' | 'color' | 'type'>[], sizing = false) =>
    <div className="gb-chart-key" aria-hidden={sizing || undefined}>{items.map((s, i) => <span key={s.label}>
      <i className={s.type === 'line' ? 'gb-line-key' : undefined} style={{ background: seriesColor(s, i) }} />{s.label}
    </span>)}</div>;
  const legend = series.length > 1 && renderLegend(series);
  return <div className="gb-chart-series" data-kind={kind}>
    <div className="gb-chart-plot" ref={ref}>
      <svg viewBox={`0 0 ${width} ${height}`} height={height} role="group" aria-label={label || (locale === 'zh' ? '年度统计图' : 'Annual statistics')}>
        {stackTotals && <defs>{(['left', 'right'] as const).map(axis =>
          <clipPath key={axis} id={`${stackClipId}-${axis}`}>
            {stackTotals[axis].map((total, i) => total > 0 &&
              <path key={i} d={barOutline(x(i), barWidth, y(total, { axis }), bottom)} />)}
          </clipPath>)}</defs>}
        {at !== null && <rect className="gb-chart-hover-band" x={hitBoundary(at)} y={top}
          width={hitBoundary(at + 1) - hitBoundary(at)} height={bottom - top}
          fill="var(--stat-hover, #eaf5ff)" pointerEvents="none" aria-hidden="true" />}
        {ticks.map((pos, i) => <line className="gb-chart-grid" key={i} x1={x0} x2={x1} y1={pos} y2={pos} />)}
        <g className="gb-chart-axis-left" textAnchor="middle" transform={`translate(${x0 / 2}, 0)`}>
          <text className="gb-chart-unit" y="12">{axisTitle}</text>
          {ticks.map((pos, i) => <text className="gb-chart-tick" key={i} y={pos} dominantBaseline="central">{axisLabel(i * primary.interval)}</text>)}
        </g>
        {right.length > 0 && <g className="gb-chart-axis-right" textAnchor="middle" transform={`translate(${x1 + rightInset / 2}, 0)`}>
          <text className="gb-chart-unit" y="12">{rightAxisTitle}</text>
          {ticks.map((pos, i) => <text className="gb-chart-tick" key={i} y={pos} dominantBaseline="central">{axisLabel(i * secondary.interval)}</text>)}
        </g>}
        {series.map((s, j) => {
          const color = seriesColor(s, j);
          if (stack) {
            const upper = stackedValues[j].map((value, i) => [x(i), y(value)]);
            const lower = labels.map((_, i) => [x(i), y(stackedValues[j - 1]?.[i] ?? 0)]);
            // A single selected year has no adjacent sample to form an area.
            if (labels.length === 1) {
              upper.unshift([x0, upper[0][1]]); upper.push([x1, upper[0][1]]);
              lower.unshift([x0, lower[0][1]]); lower.push([x1, lower[0][1]]);
            }
            return <g key={s.label}>
              <polygon fill={color} fillOpacity={.83}
                points={[...upper, ...lower.reverse()].map(point => point.join(',')).join(' ')} />
              <polyline fill="none" stroke={color} strokeWidth="1.6" points={upper.map(p => p.join(',')).join(' ')} />
            </g>;
          }
          if (s.type === 'line') return null;
          const position = bars.indexOf(s);
          const barCenter = (i: number) => stackedBars ? x(i) : x(i) - barGroupWidth / 2 + (position + 0.5) * barSlot;
          return <g color={color} fill="currentColor" key={s.label}>
            {labels.map((_, i) => {
              const value = valueAt(s, i);
              if (!value) return null;
              if (!stackedBars) return <path key={i} className="gb-chart-bar" data-year-active={at === i}
                d={barOutline(barCenter(i), barWidth, y(value, s), bottom)} />;
              const axis = s.axis ?? 'left';
              const base = barBases[axis][i];
              const end = base + value;
              barBases[axis][i] = end;
              return <rect key={i} className="gb-chart-bar" data-year-active={at === i}
                x={x(i) - barWidth / 2} y={y(end, s)} width={barWidth} height={y(base, s) - y(end, s)}
                clipPath={`url(#${stackClipId}-${axis})`} />;
            })}
            {s.labelZero && labels.map((_, i) => s.values[i] === 0 &&
              <text key={i} x={barCenter(i)} y={bottom - 5} textAnchor="middle" fontSize="11" aria-hidden="true">0</text>)}
          </g>;
        })}
        {hasBars && cursor}
        {!stack && series.map((s, j) => s.type === 'line' && <g key={s.label} stroke={paint(s, j)}>
          <polyline fill="none" strokeWidth="2.2" strokeLinejoin="round" points={labels.map((_, i) => [x(i), y(valueAt(s, i), s)].join(',')).join(' ')} />
          {labels.map((_, i) => <circle key={i} cx={x(i)} cy={y(valueAt(s, i), s)} r="2.8"
            data-year-active={hasBars ? at === i : undefined} fill="var(--stat-panel, #112538)" strokeWidth="1.6" />)}
        </g>)}
        {!hasBars && cursor}
        {labels.map((item, i) => <g key={i}>
          {visibleTicks.has(i) &&
            <text className="gb-chart-tick" x={x(i)} y={height - 6} textAnchor="middle">{item}</text>}
          <rect className="gb-chart-hit" x={hitBoundary(i)} y={top} width={hitBoundary(i + 1) - hitBoundary(i)} height={bottom - top}
            fill="transparent" tabIndex={i === (at ?? 0) ? 0 : -1} role="img"
            onKeyDown={event => {
              if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
              event.preventDefault();
              const next = event.key === 'Home' ? 0 : event.key === 'End' ? labels.length - 1 :
                Math.max(0, Math.min(labels.length - 1, i + (event.key === 'ArrowRight' ? 1 : -1)));
              const hits = event.currentTarget.ownerSVGElement?.querySelectorAll<SVGRectElement>('.gb-chart-hit');
              hits?.[next]?.focus();
            }}
            aria-label={describeYear(i)}
            onFocus={() => { setActive(i); setFocused(i); }} onBlur={() => { setActive(null); setFocused(null); }}
            {...chartHover(i, setActive)} onPointerDown={preventPointerFocus} />
        </g>)}
        {stackedValues.map((values, j) => <g className="gb-area-points" key={series[j].label} color={paint(series[j], j)} fill="currentColor"
          stroke="var(--stat-panel, #112538)" paintOrder="stroke" pointerEvents="none" aria-hidden="true">
          {values.map((value, i) => <circle key={i} className={at === i ? 'gb-area-point-active' : undefined}
            cx={x(i)} cy={y(value)}
            r={at === i ? areaPoints.activeRadius : areaPoints.idleRadius} strokeWidth={at === i ? areaPoints.strokeWidth : 0} />)}
        </g>)}
      </svg>
      {at !== null && (comparisons.length
        ? <ComparisonTip year={labels[at]} index={at} anchor={x(at) / width} rows={comparisons} />
        : <ChartTip title={labels[at]} rows={tipRows(at)} anchor={x(at) / width} />)}
    </div>
    {legendLayout ? <div className="gb-chart-key-slot">{legend}{renderLegend(legendLayout, true)}</div> : legend}
  </div>;
}

const TAU = Math.PI * 2;
function ringPath(start: number, end: number, inner: number, outer: number) {
  const point = (angle: number, radius: number) => [100 + Math.sin(angle) * radius, 100 - Math.cos(angle) * radius].join(' ');
  const mid = (start + end) / 2;
  // Two half arcs also represent a complete circle when one item owns the whole ring.
  const arc = `M ${point(start, outer)} A ${outer} ${outer} 0 0 1 ${point(mid, outer)} A ${outer} ${outer} 0 0 1 ${point(end, outer)}`;
  if (inner === 0) return arc + (end - start >= TAU - 1e-10 ? ' Z' : ' L 100 100 Z');
  return `${arc} L ${point(end, inner)} A ${inner} ${inner} 0 0 0 ${point(mid, inner)} A ${inner} ${inner} 0 0 0 ${point(start, inner)} Z`;
}

type RingSlice = { key: string; item: ChartDatum; start: number; end: number; inner: number; outer: number; color: string; opacity: number; parent?: string };
type DonutProps = DistributionProps & { interactiveLegend?: boolean };
type RingProps = DistributionProps<ChartBranch> & { variant: 'pie' | 'donut' | 'sunburst'; interactiveLegend?: boolean };

function highlightFill(color: string) {
  return `color-mix(in srgb, ${color} 88%, var(--stat-hover, #eaf5ff))`;
}

function RingArtwork({ slices, active }: { slices: RingSlice[]; active?: RingSlice }) {
  // Paint the raised slice last. The separate hit paths keep their original
  // boundaries and keyboard order even where the inner and outer rings meet.
  const paintOrder = active ? [...slices.filter(slice => slice !== active), active] : slices;
  return <g aria-hidden="true" pointerEvents="none" stroke="var(--stat-panel, #fff)">
    {paintOrder.map(slice => <path key={slice.key} className="gb-ring-slice" data-active={slice === active}
      d={ringPath(slice.start, slice.end, slice.inner, slice.outer)}
      fill={slice === active ? highlightFill(slice.color) : slice.color} fillOpacity={slice.opacity}
      strokeWidth={Math.min(1.6, (slice.end - slice.start) * 12)} />)}
  </g>;
}

function RingCenter({ total, caption }: { total: number; caption: string }) {
  return <g className="gb-ring-center" pointerEvents="none" textAnchor="middle">
    <text x="100" y="100" fontSize={amount.format(total).length > 8 ? 16 : 21}>{amount.format(total)}</text>
    <text x="100" y="122" className="gb-ring-caption">{caption}</text>
  </g>;
}

function InteractiveDonut({ data, slices, total, title, unit }: {
  data: ChartDatum[]; slices: RingSlice[]; total: number; title: string; unit: string;
}) {
  const { locale } = useTranslation();
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const current = data.find(item => item.label === (hovered ?? focused));
  const activeSlice = current && slices.find(slice => slice.item.label === current.label);
  const angle = activeSlice ? (activeSlice.start + activeSlice.end) / 2 : 0;
  const zh = locale === 'zh';
  const quantity = (item: ChartDatum) => [amount.format(positive(item.value)), unit].filter(Boolean).join(' ');
  const share = (item: ChartDatum) => percentage(positive(item.value), total);
  const describe = (item: ChartDatum) => [item.label, quantity(item), (zh ? '占比 ' : 'Share ') + share(item)].join(zh ? '，' : ', ');
  const inspect = (name: string) => ({
    ...chartHover(name, setHovered),
    onPointerDown: preventPointerFocus,
    onFocus: () => { setHovered(null); setFocused(name); },
    onBlur: () => setFocused(null),
  });
  useEffect(() => {
    if (hovered !== null && !data.some(item => item.label === hovered)) setHovered(null);
    if (focused !== null && !data.some(item => item.label === focused)) setFocused(null);
  }, [data, hovered, focused]);
  useEffect(() => {
    if (!current) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setHovered(null); setFocused(null); }
    };
    document.addEventListener('keydown', dismiss);
    return () => document.removeEventListener('keydown', dismiss);
  }, [current]);
  return <div className="gb-chart-ring gb-ring-interactive" onKeyDown={event => {
    const control = event.target as HTMLElement | SVGElement;
    if (!control.hasAttribute('data-source')) return;
    if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const controls = Array.from(control.parentElement!.querySelectorAll<HTMLElement | SVGElement>('[data-source]'));
    const step = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? controls.length - 1 :
      (controls.indexOf(control) + step + controls.length) % controls.length;
    controls[next]?.focus();
  }}>
    <div className="gb-chart-wheel">
      <svg viewBox="0 0 200 200" role="group" aria-label={title}>
        {!total && <circle cx="100" cy="100" r="77" fill="none" stroke="var(--stat-grid, #2b4357)" strokeWidth="32" />}
        <RingArtwork slices={slices} active={activeSlice} />
        {slices.map(s => <path key={s.item.label} className="gb-chart-sector" data-source={s.item.label}
          d={ringPath(s.start, s.end, s.inner, s.outer)} fill="transparent"
          tabIndex={0} role="img" aria-label={describe(s.item)} {...inspect(s.item.label)} />)}
        <RingCenter total={total} caption={[zh ? '合计' : 'Total', unit].filter(Boolean).join(' ')} />
      </svg>
      {/* Size the tooltip track before hover, so wrapped text cannot push a narrow legend away from the pointer. */}
      {data.map(item => {
        const shown = current === item;
        return <div key={item.label} className={'gb-ring-detail-box' + (shown ? ' gb-ring-detail' : '') +
          (shown && Math.cos(angle) >= 0 ? ' gb-ring-detail-lower' : '')}
          role={shown ? 'tooltip' : undefined} aria-hidden={shown ? undefined : true}>
          <strong className="gb-chart-tip-title">{item.label}</strong>
          <div><span>{zh ? '数量' : 'Count'}</span><b>{amount.format(positive(item.value))}</b></div>
          <div><span>{zh ? '占比' : 'Share'}</span><b>{percentageValue(positive(item.value), total)}</b></div>
        </div>;
      })}
    </div>
    <div className="gb-ring-legend" role="group" aria-label={zh ? '图例' : 'Legend'}>
      {data.map((item, i) => <div key={item.label} className="gb-ring-detail-item" role="img" tabIndex={0} data-source={item.label}
        data-active={current === item} aria-label={describe(item)} {...inspect(item.label)}>
        <i aria-hidden="true" style={{ background: paint(item, i) }} /><span>{item.label}</span><b>{share(item)}</b>
      </div>)}
    </div>
  </div>;
}

function RingChart({ data, unit = '', label, variant, interactiveLegend = false }: RingProps) {
  const { locale } = useTranslation();
  const [active, setActive] = useState<string | null>(null);
  const total = sum(data);
  if (!total && !(interactiveLegend && data.length)) return <EmptyChart />;
  const slices: RingSlice[] = [];
  const hierarchical = variant === 'sunburst' && data.some(d => d.children && sum(d.children) > 0);
  let cursor = 0;
  data.forEach((item, index) => {
    if (!(item.value > 0)) return;
    const end = cursor + TAU * item.value / total;
    const color = paint(item, index);
    slices.push({ key: String(index), item, start: cursor, end, inner: variant === 'pie' ? 0 : hierarchical ? 31 : 61, outer: hierarchical ? 66 : 93, color, opacity: 1 });
    if (hierarchical) {
      let childCursor = cursor;
      const children = item.children?.filter(child => child.value > 0) ?? [];
      const childTotal = sum(children);
      if (!childTotal) slices[slices.length - 1].outer = 93;
      children.forEach((child, i) => {
        const childEnd = childCursor + (end - cursor) * child.value / childTotal;
        slices.push({ key: index + '-' + i, item: child, start: childCursor, end: childEnd, inner: 66, outer: 93,
          color: child.color ?? color, opacity: child.color ? 1 : [0.68, 0.88, 0.53, 0.78][i % 4], parent: item.label });
        childCursor = childEnd;
      });
    }
    cursor = end;
  });
  const focused = slices.find(s => s.key === active);
  const title = label || (locale === 'zh' ? '构成占比' : 'Distribution');
  if (interactiveLegend) return <InteractiveDonut data={data} slices={slices} total={total} title={title} unit={unit} />;
  return <div className="gb-chart-ring">
    <div className="gb-chart-wheel">
      <svg viewBox="0 0 200 200" role="group" aria-label={title}>
        <RingArtwork slices={slices} active={focused} />
        {slices.map(s => <path key={s.key} className="gb-chart-sector"
          d={ringPath(s.start, s.end, s.inner, s.outer)} fill="transparent"
          tabIndex={0} role="img" aria-label={[s.parent, s.item.label, amount.format(s.item.value) + ' ' + unit].filter(Boolean).join('，')}
          {...chartHover(s.key, setActive)} onPointerDown={preventPointerFocus}
          onFocus={() => setActive(s.key)} onBlur={() => setActive(null)} />)}
        {!hierarchical && variant !== 'pie' && <RingCenter total={total}
          caption={[locale === 'zh' ? '合计' : 'Total', unit].filter(Boolean).join(' ')} />}
      </svg>
    </div>
    <div className="gb-ring-legend">{data.map((d, i) => <span key={d.label}
      data-active={focused?.parent === d.label || focused?.key === String(i)}
      {...chartHover(String(i), setActive)}>
      <i style={{ background: paint(d, i) }} /><span title={d.label}>{d.label}</span><b>{percentage(positive(d.value), total)}</b>
    </span>)}</div>
    {focused && <ChartTip title={focused.parent ?? title} rows={[{ label: focused.item.label, color: focused.color,
      value: focused.item.value }]} anchor={0.06} />}
  </div>;
}

export function PieChart(props: DistributionProps) {
  return <RingChart {...props} variant="pie" />;
}

export function DonutChart(props: DonutProps) {
  return <RingChart {...props} variant="donut" />;
}

export function SunburstChart(props: DistributionProps<ChartBranch>) {
  return <RingChart {...props} variant="sunburst" />;
}

type TreeDatum = ChartDatum & { lightText?: boolean };
type Tile = { item: TreeDatum; index: number; x: number; y: number; w: number; h: number };
type WeightedItem = Pick<Tile, 'item' | 'index'>;
// Split the longest side nearest to half of the remaining weight; areas stay proportional.
function pack(items: WeightedItem[], x: number, y: number, w: number, h: number): Tile[] {
  if (!items.length) return [];
  if (items.length === 1) return [{ ...items[0], x, y, w, h }];
  const weight = items.reduce((all, entry) => all + entry.item.value, 0);
  let split = 1, left = items[0].item.value;
  while (split < items.length - 1 && Math.abs(left + items[split].item.value - weight / 2) < Math.abs(left - weight / 2)) {
    left += items[split].item.value;
    split++;
  }
  const ratio = left / weight, first = items.slice(0, split), rest = items.slice(split);
  if (w >= h) return [...pack(first, x, y, w * ratio, h), ...pack(rest, x + w * ratio, y, w * (1 - ratio), h)];
  return [...pack(first, x, y, w, h * ratio), ...pack(rest, x, y + h * ratio, w, h * (1 - ratio))];
}

// Group consecutive items along the shorter edge while the worst aspect ratio improves.
// A common reference frame keeps neighboring blocks together when the panel resizes.
function packDense(items: WeightedItem[], width: number, height: number, aspect = 16 / 9): Tile[] {
  const tiles: Tile[] = [];
  let remaining = items.reduce((n, entry) => n + entry.item.value, 0);
  let x = 0, y = 0, w = aspect, h = 1;
  for (let start = 0; start < items.length;) {
    const column = w >= h;
    const edge = Math.min(w, h);
    let end = start, weight = 0, worst = Infinity;
    while (end < items.length) {
      const next = weight + items[end].item.value;
      const depth = Math.max(w, h) * next / remaining;
      const ratio = Math.max(edge * items[start].item.value / next / depth,
        depth * next / (edge * items[end].item.value));
      if (ratio > worst) break;
      worst = ratio;
      weight = next;
      end++;
    }
    const depth = Math.max(w, h) * weight / remaining;
    let offset = 0;
    for (let i = start; i < end; i++) {
      const length = edge * items[i].item.value / weight;
      tiles.push({ ...items[i],
        x: (column ? x : x + offset) * width / aspect, y: (column ? y + offset : y) * height,
        w: (column ? depth : length) * width / aspect, h: (column ? length : depth) * height });
      offset += length;
    }
    if (column) { x += depth; w -= depth; }
    else { y += depth; h -= depth; }
    remaining -= weight;
    start = end;
  }
  // A narrower reference frame can fit two-character labels on thin end tiles.
  if (aspect > 5 / 3 && tiles.some(tile => tile.w < 30)) {
    const alternative = packDense(items, width, height, 5 / 3);
    if (Math.min(...alternative.map(t => t.w)) > Math.min(...tiles.map(t => t.w))) return alternative;
  }
  return tiles;
}

function tileTipPosition(tile: Tile, width: number, height: number) {
  const anchor = (tile.x + tile.w / 2) / width * 100;
  const above = tile.y + tile.h / 2 > height / 2;
  return {
    left: `${anchor}%`,
    top: above ? tile.y - 6 : tile.y + tile.h + 6,
    transform: `translate(-${anchor}%, ${above ? '-100%' : '0'})`,
  };
}

export function TreemapChart({ data, unit = '', label, fillHeight = false }: DistributionProps<TreeDatum> & { fillHeight?: boolean }) {
  const { locale } = useTranslation();
  const { ref, width, height } = useChartSize(360, 182, fillHeight);
  const [active, setActive] = useState<number | null>(null);
  const total = sum(data);
  if (!total) return <div className="gb-chart-tree" ref={ref}><EmptyChart /></div>;
  const sorted = data.map((item, index) => ({ item, index })).filter(entry => entry.item.value > 0).sort((a, b) => b.item.value - a.item.value);
  const dense = sorted.length > 8;
  const tiles = dense ? packDense(sorted, width, height) : pack(sorted, 0, 0, width, height);
  const inset = dense && width >= 410 ? 1.5 : 1;
  const hovered = tiles.find(tile => tile.index === active);
  const paintOrder = hovered ? [...tiles.filter(tile => tile !== hovered), hovered] : tiles;
  const title = label || (locale === 'zh' ? '数据分布' : 'Data distribution');
  return <div ref={ref} className="gb-chart-tree" data-dense={dense}>
    <svg viewBox={`0 0 ${width} ${height}`} height={height} role="group" aria-label={title}>
      {paintOrder.map(({ item, index, x, y, w, h }) => {
        const compact = dense && (w < 55 || h < 52);
        const textSize = compact ? 12 : 14;
        const nameWidth = Array.from(item.label).reduce((n, ch) => n + (ch.charCodeAt(0) > 255 ? 1 : 0.56), 0) * textSize;
        const showLabel = dense ? w >= nameWidth + 5 && h >= 21 : w > nameWidth + 14 && h > 25;
        const showRatio = dense ? w >= 36 && h >= 35 : w > 47 && h > 43;
        const textX = x + (dense ? w / 2 : 8);
        const centerY = y + h / 2 + (dense ? 0 : showLabel && showRatio ? 9 : 5);
        const offset = showLabel && showRatio ? (dense ? (compact ? 7.5 : 9.5) : 10) : 0;
        const color = paint(item, index);
        const isActive = index === active;
        // Cap the expansion at four pixels per side on large tiles.
        const scale = isActive ? 1 + Math.min(0.055, 8 / Math.max(w, h)) : 1;
        return <g key={item.label} className="gb-tile-shape" data-hue={chartHues[index % chartHues.length]}
          data-ink={item.color ? (item.lightText ? 'light' : 'dark') : undefined}
          data-active={isActive} pointerEvents="none" aria-hidden="true"
          style={{ color: isActive && !dense ? highlightFill(color) : color, scale, fontSize: textSize }}>
          <rect x={x + inset} y={y + inset} width={Math.max(0, w - 2 * inset)} height={Math.max(0, h - 2 * inset)} rx={inset + 2}
            fill="currentColor" />
          {showLabel && <text x={textX} y={centerY - offset}>{item.label}</text>}
          {showRatio && <text className="gb-tile-ratio" x={textX} y={centerY + offset}>{percentage(item.value, total)}</text>}
        </g>;
      })}
      {tiles.map(({ item, index, x, y, w, h }) => <rect key={item.label} className="gb-chart-tile"
        x={x} y={y} width={w} height={h} fill="transparent" tabIndex={0} role="img"
        aria-label={[item.label, amount.format(item.value), unit, percentage(item.value, total)].filter(Boolean).join(' ')}
        {...chartHover(index, setActive)} onPointerDown={preventPointerFocus}
        onFocus={() => setActive(index)} onBlur={() => setActive(null)} />)}
    </svg>
    {hovered && !dense && <ChartTip title={title} rows={[{ label: hovered.item.label, color: paint(hovered.item, hovered.index),
      value: hovered.item.value }]} anchor={(hovered.x + hovered.w / 2) / width} />}
    {hovered && dense && <div className="gb-chart-tip gb-tree-tip" aria-hidden="true"
      style={tileTipPosition(hovered, width, height)}>
      <i style={{ background: paint(hovered.item, hovered.index) }} />
      <strong>{hovered.item.label}</strong>
      <span>{amount.format(hovered.item.value)} {unit}</span>
      <span>{percentage(hovered.item.value, total)}</span>
    </div>}
  </div>;
}
