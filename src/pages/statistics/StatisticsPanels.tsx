import { useEffect, useId, useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { ChartColumnIncreasing, ChartColumnStacked } from 'lucide-react';
import { CartesianChart, DonutChart, PieChart, SunburstChart, TreemapChart } from './Charts';
import type { ChartSeries } from './Charts';
import { getProjectTypeCatalogRows } from '../../services/projectTypeCatalog';
import AnnualReport, { AnnualQuantityChart } from './AnnualReport';
import { demoStorageHistory, ownerColors, sections, surveyDimensions } from './data';
import type { Section, StatRecord, SurveyDimension } from './data';
import {
  annualBuckets, cumulative, distribution, formatValue, projectCount, splitBy, storageUnit, sumBy, total, useStatText,
} from './presentation';

interface PanelProps {
  title: string;
  detail?: ReactNode;
  children: ReactNode;
}
function Panel({ title, detail, children }: PanelProps) {
  const id = useId();
  return <section className="card stat-panel" aria-labelledby={id}>
    <header><h2 id={id}>{title}</h2>{detail && <div className="stat-panel-detail">{detail}</div>}</header>
    {children}
  </section>;
}

function PanelValue({ value, unit }: { value: number; unit: string }) {
  return <span className="stat-panel-value">
    <strong>{formatValue(value)}</strong>{unit && <span>{unit}</span>}
  </span>;
}

const barModes = [
  { stacked: false, label: '分组柱状图', shortLabel: '分组', Icon: ChartColumnIncreasing },
  { stacked: true, label: '堆叠柱状图', shortLabel: '堆叠', Icon: ChartColumnStacked },
] as const;

function ProjectBarsPanel({ title, detail, ...chart }: Omit<ComponentProps<typeof CartesianChart>, 'kind' | 'label'> & {
  title: string; detail?: ReactNode;
}) {
  const t = useStatText();
  const [stacked, setStacked] = useState(false);
  const [hint, setHint] = useState<{ stacked: boolean; center: number; maxWidth: number; below: boolean } | null>(null);
  const hintId = useId();
  const multiple = chart.series.filter(s => s.type !== 'line').length > 1;
  const hintOpen = hint !== null;
  useEffect(() => {
    if (!hintOpen) return;
    const dismiss = (event: KeyboardEvent) => { if (event.key === 'Escape') setHint(null); };
    const close = () => setHint(null);
    window.addEventListener('keydown', dismiss);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('keydown', dismiss);
      window.removeEventListener('resize', close);
    };
  }, [hintOpen]);

  function showHint(button: HTMLButtonElement, mode: boolean) {
    const bounds = button.closest('.stat-workspace')!.getBoundingClientRect();
    const group = button.parentElement!.getBoundingClientRect();
    const trigger = button.getBoundingClientRect();
    const minLeft = Math.max(0, bounds.left) + 8;
    const maxRight = Math.min(document.documentElement.clientWidth, bounds.right) - 8;
    const maxWidth = Math.min(144, maxRight - minLeft);
    const center = Math.max(minLeft + maxWidth / 2, Math.min(maxRight - maxWidth / 2, trigger.left + trigger.width / 2));
    setHint({ stacked: mode, center: center - group.left, maxWidth, below: group.top - bounds.top < 40 });
  }

  return <Panel title={title} detail={<>
    {detail}
    {multiple && <div className="stat-bar-modes stat-report-view"
      role="group" aria-label={t('柱状图显示方式')}
      onMouseLeave={() => setHint(null)}>
      {barModes.map(({ stacked: mode, label, shortLabel, Icon }) => <button key={label} type="button"
        aria-label={t(label)} aria-pressed={stacked === mode} aria-describedby={hint?.stacked === mode ? hintId : undefined}
        onMouseEnter={event => showHint(event.currentTarget, mode)} onFocus={event => showHint(event.currentTarget, mode)}
        onBlur={() => setHint(null)} onClick={() => setStacked(mode)}>
        <Icon size={15} aria-hidden="true" />{t(shortLabel)}
      </button>)}
      {hint && <div className="stat-bar-mode-hint" role="tooltip" id={hintId}
        style={{ left: hint.center, maxWidth: hint.maxWidth }} data-below={hint.below}>
        {t(hint.stacked ? '堆叠柱状图' : '分组柱状图')}
      </div>}
    </div>}
  </>}>
    <CartesianChart {...chart} label={title} kind={multiple && stacked ? 'stacked-bars' : 'grouped'} />
  </Panel>;
}

const ownerGroupColors = {
  '科研院所': '#397DA9', '业务中心': '#2C8B80', '事业部': '#766C9C',
};

// Demo breakdown for this chart only. Each set divides its source block's filtered
// capacity, without changing the project records used by the other reports.
type BlockShare = [name: string, percent: number, color: string, lightText?: boolean];
const sichuanBlocks: Record<string, BlockShare[]> = {
  川西: [['川西', 60, '#2E709A', true], ['新场', 24, '#7DC3D1'], ['彭州', 16, '#9AD9D6']],
  安岳: [['安岳', 51, '#247A77', true], ['磨溪', 28, '#C0BFDF'], ['高石', 21, '#B1D3DF']],
  涪陵: [['涪陵', 43, '#78B8D7'], ['南川', 25, '#F0C892'], ['武隆', 17, '#B5C6E5'], ['丰都', 15, '#E7D5A6']],
  川北: [['川北', 40, '#76C5BE'], ['元坝', 26, '#A3BAD8'], ['剑阁', 19, '#B7D7B6'], ['广元', 15, '#C9C4E5']],
  川中: [['川中', 38, '#A1B8DE'], ['龙岗', 34, '#8FCEB6'], ['合川', 28, '#8FC9DC']],
  威远: [['威远', 43, '#75ADCC'], ['长宁', 32, '#A9DBCC'], ['泸州', 25, '#EDB79E']],
};

function regionVolumes(rows: StatRecord[], basin: string) {
  const regions = distribution(rows, r => basin ? r.block : r.basin, r => r.volumeGB);
  return regions.flatMap(region => {
    const blocks = basin === '四川盆地' && sichuanBlocks[region.label];
    if (!blocks) return [{ label: region.label, value: region.value / 1000 }];
    // Round cumulative GB, so even the displayed TB values sum to the source total.
    let percent = 0, allocated = 0;
    return blocks.map(([label, share, color, lightText]) => {
      percent += share;
      const through = Math.round(region.value * percent / 100);
      const value = (through - allocated) / 1000;
      allocated = through;
      return { label, value, color, lightText };
    });
  }).filter(region => region.value > 0);
}

export function SummaryPanels({ rows, inventoryRows, years, basin }: {
  rows: StatRecord[]; inventoryRows: StatRecord[]; years: number[]; basin: string;
}) {
  const t = useStatText();
  const yearGroups = annualBuckets(rows, years).map(group => splitBy(group, row => row.section));
  const inventoryBySection = splitBy(inventoryRows, row => row.section);
  const snapshots = demoStorageHistory.filter(point => years.includes(point.year));
  const catalog = getProjectTypeCatalogRows();
  const categories = sections.map(section => {
    const byYear = yearGroups.map(group => group.get(section) ?? []);
    const inventoryGB = sumBy(inventoryBySection.get(section) ?? [], row => row.volumeGB);
    const color = catalog.find(type => type.level === 1 && type.name === section)?.color;
    return {
      label: t(section), color: typeof color === 'string' ? color : undefined,
      counts: byYear.map(group => group.length),
      historicalTB: snapshots.map(point => Math.round(inventoryGB * point.share) / 1000),
    };
  });
  const units = splitBy(rows, r => /[院所]$/.test(r.owner) ? '科研院所' : r.owner.endsWith('事业部') ? '事业部' : '业务中心');
  const unitData = [...units].map(([kind, group]) => ({
    label: t(kind), value: group.length, color: ownerGroupColors[kind],
    children: distribution(group, r => r.owner, projectCount).map(unit => ({ ...unit, color: ownerColors[unit.label] })),
  }));
  const regions = regionVolumes(rows, basin);
  const [latestStorage, storageSuffix] = storageUnit(total(categories.map(s => s.historicalTB.at(-1) ?? 0)) * 1000);
  const ownerCount = total(unitData.map(s => s.children.length));
  return <div className="stat-chart-grid">
    <Panel title={t('增长趋势')} detail={<PanelValue value={latestStorage} unit={storageSuffix} />}>
      <CartesianChart label={t('增长趋势')} kind="stacked-area" unit="TB" labels={snapshots.map(p => String(p.year))}
        series={categories.map(({ label, color, historicalTB }) => ({ label, color, values: historicalTB }))} />
    </Panel>
    <Panel title={t('数据分布')} detail={<PanelValue value={regions.length} unit={t('个')} />}>
      <TreemapChart fillHeight label={t('数据分布')} unit="TB" data={regions.map(d => ({ ...d, label: t(d.label) }))} />
    </Panel>
    <ProjectBarsPanel title={t('项目统计')} detail={<PanelValue value={rows.length} unit={t('个')} />}
      labels={years.map(String)} unit={t('个')} axisTitle={t('项目数')}
      series={categories.map(({ label, color, counts }) => ({ label, color, values: counts }))} />
    <Panel title={t('归属单位')} detail={<PanelValue value={ownerCount} unit={t('个')} />}>
      <SunburstChart label={t('归属单位')} unit={t('个')} data={unitData} />
    </Panel>
  </div>;
}

const dimensionColors: Record<SurveyDimension, string> = {
  '二维': '#306DB5',
  '三维': '#198574',
  '二维+三维': '#8959AD',
  '四维': '#BD6A22',
  '其它': '#8B8071',
};

export function SpecialtyPanels({ rows, section, years }: { rows: StatRecord[]; section: Section; years: number[] }) {
  const t = useStatText();
  const buckets = annualBuckets(rows, years);
  const labels = years.map(String);
  const byDimension = buckets.map(group => splitBy(group, row => row.dimension === '其他' ? '其它' : row.dimension));
  const annualSeries = surveyDimensions.map(dimension => ({
    label: t(dimension), color: dimensionColors[dimension],
    values: byDimension.map(group => group.get(dimension)?.length ?? 0),
  })).filter(series => series.values.some(count => count > 0));
  const dimensionShares = annualSeries.map(series => ({
    label: series.label, color: series.color, value: total(series.values),
  }));
  const sharePanel = <Panel title={t('项目维度占比')}
    detail={dimensionShares.length > 0 && rows.some(row => row.dimension === null) && <span className="stat-panel-note">{t('已标注维度的项目')}</span>}>
    <PieChart label={t('项目维度占比')} unit={t('个')} data={dimensionShares} />
  </Panel>;
  if (section === '井筒' || section === '非地震') {
    return <div className="stat-chart-grid">
      <Panel title={t('项目年度分布')}><AnnualQuantityChart years={years} label={t('项目数')} unit={t('个')}
        axisTitle={t('项目数')} values={buckets.map(group => group.length)} /></Panel>
      <Panel title={t('归档状态')}><DonutChart label={t('归档状态')} unit={t('个')}
        data={distribution(rows, r => t(r.archived ? '已归档' : '未归档'), projectCount)} /></Panel>
      {dimensionShares.length > 0 && sharePanel}
    </div>;
  }

  // The longest dimension labels and the optional total determine how much room
  // the annual legend needs in this language and at the current card width.
  const dimensionLabels = ['二维', '三维', '二维+三维'].map(name => t(name));
  const legendLayout = [
    ...dimensionLabels.map(label => ({ label })),
    ...dimensionLabels.map(name => ({ label: t('{name}累积', { name }), type: 'line' as const })),
    { label: t('项目累积'), type: 'line' as const },
  ];
  const cumulativeSeries: ChartSeries[] = annualSeries.map(series => ({
    label: t('{name}累积', { name: series.label }), values: cumulative(series.values), color: series.color,
    type: 'line', axis: 'right', cumulativeOf: series,
  }));
  if (section === '处理' || section === '解释') {
    cumulativeSeries.push({ label: t('项目累积'), values: cumulative(buckets.map(group => group.length)),
      color: 'var(--stat-muted)', type: 'line', axis: 'right', cumulativeTotal: true });
  }
  return <div className="stat-panels">
    <div className="stat-chart-grid">
      <ProjectBarsPanel title={t('项目年度分布')} labels={labels} unit={t('个')} rightUnit={t('个')}
        axisTitle={t('项目数')} rightAxisTitle={t('累积项目数')} legendLayout={legendLayout}
        series={[...annualSeries, ...cumulativeSeries]} />
      {sharePanel}
    </div>
    <AnnualReport section={section} years={years} buckets={buckets} />
  </div>;
}
