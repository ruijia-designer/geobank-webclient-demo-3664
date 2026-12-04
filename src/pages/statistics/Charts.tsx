import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from '../../i18n';
import './Charts.css';

export type ChartSeries = {
  label: string;
  values: number[];
  color?: string;
  type?: 'bar' | 'line';
  axis?: 'left' | 'right';
  labelZero?: boolean;
  dimensionKey?: string;
};

export type ChartDatum = { label: string; value: number; color?: string };
export type ChartBranch = ChartDatum & { children?: ChartDatum[] };

type DistributionProps<T extends ChartDatum = ChartDatum> = { data: T[]; unit?: string; label?: string };
type SeriesProps = {
  labels: string[];
  axisLabels?: string[];
  series: ChartSeries[];
  kind?: 'grouped' | 'stacked-area';
  appearance?: 'annual-comparison' | 'metric-bars';
  fillHeight?: boolean;
  unit?: string;
  rightUnit?: string;
  label?: string;
};

const chartHues = ['blue', 'teal', 'slate', 'violet', 'green', 'periwinkle', 'indigo', 'aqua'];
export const chartColors = chartHues.map(color => `var(--gb-series-${color})`);
const paint = (item: { color?: string }, index: number) => item.color ?? chartColors[index % chartColors.length];
const positive = (value: number | undefined) => Number.isFinite(value) ? Math.max(0, value ?? 0) : 0;
const valueAt = (series: ChartSeries, index: number) => positive(series.values[index]);
const sum = (data: ChartDatum[]) => data.reduce((total, item) => total + positive(item.value), 0);
const amount = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });
function percentage(value: number, total: number) {
  if (!total || !value) return '0%';
  if (value / total < 0.001) return '<0.1%';
  if (value < total && value / total > 0.999) return '>99.9%';
  return amount.format(Math.round(1000 * value / total) / 10) + '%';
}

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

function EmptyChart() {
  const { locale } = useTranslation();
  return <div className="gb-chart-empty">{locale === 'zh' ? '暂无统计数据' : 'No data in this range'}</div>;
}

type TipLine = { label: string; text: string; color: string };
function ChartTip({ title, rows, anchor }: { title: string; rows: TipLine[]; anchor: number }) {
  const right = anchor > 0.5;
  const offset = Math.min(82, Math.max(3, (right ? 1 - anchor : anchor) * 100 + 1));
  return <div className="gb-chart-tip" aria-hidden="true" style={right ? { right: offset + '%' } : { left: offset + '%' }}>
    <strong>{title}</strong>
    {rows.map((row, i) => <div key={i}><i style={{ background: row.color }} /><span>{row.label}</span><b>{row.text}</b></div>)}
  </div>;
}

type ComparisonRow = { key: string; label: string; annual: number; cumulative: number; barColor: string; lineColor: string };

function comparisonRows(series: ChartSeries[], at: number): ComparisonRow[] {
  const rows: ComparisonRow[] = [];
  for (const [index, bar] of series.entries()) {
    if (bar.type === 'line' || !bar.dimensionKey) continue;
    const lineIndex = series.findIndex(s => s.dimensionKey === bar.dimensionKey && s.type === 'line');
    if (lineIndex < 0) continue;
    const line = series[lineIndex];
    rows.push({ key: bar.dimensionKey, label: bar.label, annual: valueAt(bar, at), cumulative: valueAt(line, at),
      barColor: paint(bar, index), lineColor: paint(line, lineIndex) });
  }
  return rows.length * 2 === series.length ? rows : [];
}

function ComparisonTip({ year, anchor, unit, rightUnit, rows }: {
  year: string; anchor: number; unit: string; rightUnit: string; rows: ComparisonRow[];
}) {
  const { locale } = useTranslation();
  const zh = locale === 'zh';
  const right = anchor > 0.5;
  const gap = (right ? 1 - anchor : anchor) * 100;
  const offset = `clamp(0px, calc(${gap}% + 7px), max(0px, calc(100% - var(--gb-comparison-width))))`;
  return <div className="gb-chart-tip gb-comparison-tip" aria-hidden="true" style={right ? { right: offset } : { left: offset }}>
    <strong>{year}</strong>
    <table>
      <thead><tr><td /><th scope="col" title={unit}>{zh ? '当年' : 'Annual'}</th>
        <th scope="col" title={rightUnit}>{zh ? '累计' : 'Cumulative'}</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.key}><th scope="row">{row.label}</th>
        <td><i style={{ backgroundColor: row.barColor }} />{amount.format(row.annual)}</td>
        <td><i className="gb-comparison-line" style={{ backgroundColor: row.lineColor }} />{amount.format(row.cumulative)}</td>
      </tr>)}</tbody>
    </table>
  </div>;
}

// Select a round tick interval, retaining scale for fractional units such as PB.
function axisScale(maximum: number, integer: boolean) {
  if (!(maximum > 0)) return { max: 4, steps: 4 };
  const target = maximum / 4;
  const base = 10 ** Math.floor(Math.log10(target));
  const factor = [1, 2, 2.5, 5, 10].find(value => value * base >= target) ?? 10;
  const interval = integer ? Math.max(1, Math.ceil(factor * base)) : factor * base;
  const steps = Math.ceil(maximum / interval);
  return { max: steps * interval, steps };
}

export function CartesianChart({ labels, axisLabels = labels, series, kind = 'grouped', appearance, fillHeight = false, unit = '', rightUnit = '', label }: SeriesProps) {
  const { locale } = useTranslation();
  const { ref, width, height } = useChartSize(640, 178, fillHeight);
  const [active, setActive] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const stack = kind === 'stacked-area';
  const metricBars = appearance === 'metric-bars' && !stack && series.length === 1 && series[0].type !== 'line';
  const left = series.filter(s => stack || s.axis !== 'right');
  const right = stack ? [] : series.filter(s => s.axis === 'right');
  const bars = stack ? [] : series.filter(s => s.type !== 'line');
  const chartValues = (collection: ChartSeries[]) => labels.flatMap((_, index) =>
    stack ? [collection.reduce((n, s) => n + valueAt(s, index), 0)] : collection.map(s => valueAt(s, index)));
  const values = chartValues(left), secondValues = chartValues(right);
  if (!labels.length || ![...values, ...secondValues].some(value => value > 0)) {
    return <div className="gb-chart-series"><div className="gb-chart-plot" ref={ref}><EmptyChart /></div></div>;
  }
  const primary = axisScale(Math.max(0, ...values), values.every(Number.isInteger));
  const secondary = axisScale(Math.max(0, ...secondValues), secondValues.every(Number.isInteger));
  const compact = new Intl.NumberFormat(locale === 'zh' ? 'zh-CN' : 'en', { notation: 'compact', maximumFractionDigits: 2 });
  const axisLabel = (n: number) => Math.abs(n) >= 10000 ? compact.format(n) : amount.format(n);
  const top = Math.min(24, height * 0.22), bottom = height - Math.min(27, height * 0.24);
  const inset = (max: number) => Math.max(33, axisLabel(max).length * 7 + 14);
  const x0 = inset(primary.max), x1 = Math.max(x0 + 10, width - (right.length ? inset(secondary.max) : 12));
  const alignEndpoints = stack && labels.length > 1;
  const step = (x1 - x0) / (alignEndpoints ? labels.length - 1 : labels.length);
  const x = (index: number) => x0 + step * (alignEndpoints ? index : index + 0.5);
  const hitBoundary = (index: number) => Math.max(x0, Math.min(x1, x(index) - step / 2));
  const y = (value: number, s?: ChartSeries) => bottom - (bottom - top) * value / (s?.axis === 'right' && !stack ? secondary.max : primary.max);
  const tick = (n: number, steps: number) => bottom - (bottom - top) * n / steps;
  const labeledIndices = labels.flatMap((_, i) => axisLabels[i] ? [i] : []);
  const lastLabel = labeledIndices.length - 1;
  const labelEvery = Math.max(1, Math.ceil(labeledIndices.length / Math.max(2, Math.floor((x1 - x0) / 52))));
  const visibleTicks = new Set(labeledIndices.filter((_, i) =>
    i === 0 || i === lastLabel || (i % labelEvery === 0 && i <= lastLabel - labelEvery)));
  const barGroupWidth = Math.min(88, step * 0.68);
  const barSlot = barGroupWidth / Math.max(1, bars.length);
  const barWidth = Math.max(0.6, Math.min(48, barSlot * 0.83));
  const tipRows = (at: number) => series.map((s, i) => ({
    label: s.label, color: metricBars ? 'var(--gb-metric-active)' : paint(s, i), text: [amount.format(valueAt(s, at)), s.axis === 'right' ? rightUnit : unit].filter(Boolean).join(' ')
  }));
  const accumulated = labels.map(() => 0);
  const stackedValues = stack ? series.map(s => labels.map((_, i) => (accumulated[i] += valueAt(s, i)))) : [];
  const current = active ?? (appearance ? focused : null);
  const at = current !== null && current < labels.length ? current : null;
  const comparison = at !== null && appearance === 'annual-comparison' ? comparisonRows(series, at) : [];
  return <div className="gb-chart-series">
    <div className="gb-chart-plot" ref={ref} onMouseLeave={() => setActive(null)}>
      <svg viewBox={`0 0 ${width} ${height}`} height={height} role="group" aria-label={label || (locale === 'zh' ? '年度统计图' : 'Annual statistics')}>
        {at !== null && <rect className="gb-chart-hover-band" x={hitBoundary(at)} y={top}
          width={hitBoundary(at + 1) - hitBoundary(at)} height={bottom - top}
          fill="var(--stat-hover, #eaf5ff)" pointerEvents="none" aria-hidden="true" />}
        <text className="gb-chart-unit" x={x0} y="12">{unit}</text>
        {right.length > 0 && <text className="gb-chart-unit" x={x1} y="12" textAnchor="end">{rightUnit}</text>}
        {Array.from({ length: primary.steps + 1 }, (_, i) => <g key={i}>
          <line className="gb-chart-grid" x1={x0} x2={x1} y1={tick(i, primary.steps)} y2={tick(i, primary.steps)} />
          <text className="gb-chart-tick" textAnchor="end" x={x0 - 7} y={tick(i, primary.steps) + 4}>{axisLabel(i * primary.max / primary.steps)}</text>
        </g>)}
        {right.length > 0 && Array.from({ length: secondary.steps + 1 }, (_, i) => <g key={i}>
          <line x1={x1} x2={x1 + 4} y1={tick(i, secondary.steps)} y2={tick(i, secondary.steps)} stroke="var(--stat-muted, #a8bdcc)" />
          <text className="gb-chart-tick" x={x1 + 7} y={tick(i, secondary.steps) + 4}>{axisLabel(i * secondary.max / secondary.steps)}</text>
        </g>)}
        {series.map((s, j) => {
          const color = paint(s, j);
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
          const barCenter = (i: number) => x(i) - barGroupWidth / 2 + (position + 0.5) * barSlot;
          return <g fill={color} key={s.label}>
            {labels.map((_, i) => <rect key={i} x={barCenter(i) - barWidth / 2}
              className={metricBars ? 'gb-metric-bar' + (at === i ? ' is-active' : '') : undefined}
              y={y(valueAt(s, i), s)} width={barWidth} height={bottom - y(valueAt(s, i), s)} rx={Math.min(2.5, barWidth / 4)} />)}
            {s.labelZero && labels.map((_, i) => s.values[i] === 0 &&
              <text key={i} x={barCenter(i)} y={bottom - 5} textAnchor="middle" fontSize="11" aria-hidden="true">0</text>)}
          </g>;
        })}
        {stackedValues.map((values, j) => <g key={series[j].label} fill={paint(series[j], j)} aria-hidden="true">
          {values.map((value, i) => <circle key={i} cx={x(i)} cy={y(value)} r="2.2" />)}
        </g>)}
        {!stack && series.map((s, j) => s.type === 'line' && <g key={s.label} stroke={paint(s, j)}>
          <polyline fill="none" strokeWidth="2.2" strokeLinejoin="round" points={labels.map((_, i) => [x(i), y(valueAt(s, i), s)].join(',')).join(' ')} />
          {labels.map((_, i) => <circle key={i} cx={x(i)} cy={y(valueAt(s, i), s)} r="2.8" fill="var(--stat-panel, #112538)" strokeWidth="1.6" />)}
        </g>)}
        {at !== null && !metricBars && <line className="gb-chart-cursor" x1={x(at)} x2={x(at)} y1={top} y2={bottom} />}
        {labels.map((item, i) => <g key={i}>
          {visibleTicks.has(i) &&
            <text className="gb-chart-tick" x={x(i)} y={height - 6} textAnchor="middle">{axisLabels[i]}</text>}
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
            aria-label={[item, ...tipRows(i).map(row => row.label + ' ' + row.text)].join('，')}
            onFocus={() => { setActive(i); setFocused(i); }} onBlur={() => { setActive(null); setFocused(null); }}
            onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)} onClick={() => setActive(i)} />
        </g>)}
      </svg>
      {at !== null && (comparison.length
        ? <ComparisonTip year={labels[at]} anchor={x(at) / width} unit={unit} rightUnit={rightUnit} rows={comparison} />
        : <ChartTip title={labels[at]} rows={tipRows(at)} anchor={x(at) / width} />)}
    </div>
    {series.length > 1 && <div className="gb-chart-key">{series.map((s, i) => <span key={s.label}>
      <i className={s.type === 'line' ? 'gb-line-key' : undefined} style={{ background: paint(s, i) }} />{s.label}
    </span>)}</div>}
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
    onMouseEnter: () => setHovered(name),
    onMouseLeave: () => setHovered(null),
    onFocus: () => { setHovered(null); setFocused(name); },
    onBlur: () => setFocused(null),
    onClick: () => { setHovered(null); setFocused(name); },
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
    const name = control.getAttribute('data-source');
    if (name === null) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setHovered(null); setFocused(name);
      return;
    }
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
          tabIndex={0} role="button" aria-label={describe(s.item)} {...inspect(s.item.label)} />)}
        <RingCenter total={total} caption={[zh ? '合计' : 'Total', unit].filter(Boolean).join(' ')} />
      </svg>
      {/* Size the tooltip track before hover, so wrapped text cannot push a narrow legend away from the pointer. */}
      {data.map(item => {
        const shown = current === item;
        return <div key={item.label} className={'gb-ring-detail-box' + (shown ? ' gb-ring-detail' : '') +
          (shown && Math.cos(angle) >= 0 ? ' gb-ring-detail-lower' : '')}
          role={shown ? 'tooltip' : undefined} aria-hidden={shown ? undefined : true}>
          <strong>{item.label}</strong>
          <div><span>{zh ? '数量' : 'Count'}</span><b>{quantity(item)}</b></div>
          <div><span>{zh ? '占比' : 'Share'}</span><b>{share(item)}</b></div>
        </div>;
      })}
    </div>
    <div className="gb-ring-legend" role="group" aria-label={zh ? '图例' : 'Legend'}>
      {data.map((item, i) => <button key={item.label} type="button" data-source={item.label}
        data-active={current === item} aria-label={describe(item)} {...inspect(item.label)}>
        <i aria-hidden="true" style={{ background: paint(item, i) }} /><span>{item.label}</span><b>{share(item)}</b>
      </button>)}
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
          onMouseEnter={() => setActive(s.key)} onMouseLeave={() => setActive(null)} onClick={() => setActive(s.key)} onFocus={() => setActive(s.key)} onBlur={() => setActive(null)} />)}
        {!hierarchical && variant !== 'pie' && <RingCenter total={total}
          caption={[locale === 'zh' ? '合计' : 'Total', unit].filter(Boolean).join(' ')} />}
      </svg>
    </div>
    <div className="gb-ring-legend">{data.map((d, i) => <span key={d.label}
      data-active={focused?.parent === d.label || focused?.key === String(i)}
      onMouseEnter={() => setActive(String(i))} onMouseLeave={() => setActive(null)}>
      <i style={{ background: paint(d, i) }} /><span title={d.label}>{d.label}</span><b>{percentage(positive(d.value), total)}</b>
    </span>)}</div>
    {focused && <ChartTip title={focused.parent ?? title} rows={[{ label: focused.item.label, color: focused.color,
      text: [amount.format(focused.item.value), unit].filter(Boolean).join(' ') }]} anchor={0.06} />}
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

type Tile = { item: ChartDatum; index: number; x: number; y: number; w: number; h: number };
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

export function TreemapChart({ data, unit = '', label, fillHeight = false }: DistributionProps & { fillHeight?: boolean }) {
  const { locale } = useTranslation();
  const { ref, width, height } = useChartSize(360, 182, fillHeight);
  const [active, setActive] = useState<number | null>(null);
  const total = sum(data);
  if (!total) return <div className="gb-chart-tree" ref={ref}><EmptyChart /></div>;
  const sorted = data.map((item, index) => ({ item, index })).filter(entry => entry.item.value > 0).sort((a, b) => b.item.value - a.item.value);
  const tiles = pack(sorted, 0, 0, width, height);
  const hovered = tiles.find(tile => tile.index === active);
  const paintOrder = hovered ? [...tiles.filter(tile => tile !== hovered), hovered] : tiles;
  const title = label || (locale === 'zh' ? '数据分布' : 'Data distribution');
  return <div ref={ref} className="gb-chart-tree">
    <svg viewBox={`0 0 ${width} ${height}`} height={height} role="group" aria-label={title}>
      {paintOrder.map(({ item, index, x, y, w, h }) => {
        const nameWidth = Array.from(item.label).reduce((n, ch) => n + (ch.charCodeAt(0) > 255 ? 14 : 7.8), 0);
        const showLabel = w > nameWidth + 14 && h > 25;
        const showRatio = w > 47 && h > 43;
        const color = paint(item, index);
        const isActive = index === active;
        // Cap the expansion at four pixels per side on large tiles.
        const scale = isActive ? 1 + Math.min(0.055, 8 / Math.max(w, h)) : 1;
        return <g key={item.label} className="gb-tile-shape" data-hue={chartHues[index % chartHues.length]}
          data-active={isActive} pointerEvents="none" aria-hidden="true"
          style={{ color: isActive ? highlightFill(color) : color, scale }}>
          <rect x={x + 1} y={y + 1} width={Math.max(0, w - 2)} height={Math.max(0, h - 2)} rx="3"
            fill="currentColor" />
          {showLabel && <text x={x + 8} y={y + (showRatio ? h / 2 - 1 : h / 2 + 5)}>{item.label}</text>}
          {showRatio && <text className="gb-tile-ratio" x={x + 8} y={y + h / 2 + (showLabel ? 19 : 5)}>{percentage(item.value, total)}</text>}
        </g>;
      })}
      {tiles.map(({ item, index, x, y, w, h }) => <rect key={item.label} className="gb-chart-tile"
        x={x} y={y} width={w} height={h} fill="transparent" tabIndex={0} role="img"
        aria-label={[item.label, amount.format(item.value), unit, percentage(item.value, total)].filter(Boolean).join(' ')}
        onMouseEnter={() => setActive(index)} onMouseLeave={() => setActive(null)} onClick={() => setActive(index)}
        onFocus={() => setActive(index)} onBlur={() => setActive(null)} />)}
    </svg>
    {hovered && <ChartTip title={title} rows={[{ label: hovered.item.label, color: paint(hovered.item, hovered.index),
      text: [amount.format(hovered.item.value), unit].filter(Boolean).join(' ') }]} anchor={(hovered.x + hovered.w / 2) / width} />}
  </div>;
}
