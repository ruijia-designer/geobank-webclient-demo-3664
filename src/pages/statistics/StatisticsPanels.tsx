import { useId } from 'react';
import type { ReactNode } from 'react';
import { CartesianChart, DonutChart, PieChart, SunburstChart, TreemapChart } from './Charts';
import type { ChartSeries } from './Charts';
import { getProjectTypeCatalogRows } from '../../services/projectTypeCatalog';
import AnnualReport from './AnnualReport';
import { demoStorageHistory, ownerColors, sections, surveyDimensions } from './data';
import type { Section, StatRecord, SurveyDimension } from './data';
import {
  annualBuckets, cumulative, distribution, projectCount, splitBy, sumBy, total, useStatText,
} from './presentation';

interface PanelProps {
  title: string;
  note?: string;
  children: ReactNode;
}
function Panel({ title, note, children }: PanelProps) {
  const id = useId();
  return <section className="card stat-panel" aria-labelledby={id}>
    <header><h2 id={id}>{title}</h2>{note && <span className="stat-panel-note">{note}</span>}</header>
    {children}
  </section>;
}

const ownerGroupColors = {
  '科研院所': '#397DA9', '业务中心': '#2C8B80', '事业部': '#766C9C',
};

export function SummaryPanels({ rows, inventoryRows, years, basin }: {
  rows: StatRecord[]; inventoryRows: StatRecord[]; years: number[]; basin: string;
}) {
  const t = useStatText();
  const yearGroups = annualBuckets(rows, years).map(group => splitBy(group, row => row.section));
  const inventoryBySection = splitBy(inventoryRows, row => row.section);
  const snapshots = demoStorageHistory.filter(point => years.includes(point.year));
  const dates = snapshots.map(({ year, month }) => year + '.' + String(month).padStart(2, '0'));
  const yearTicks = snapshots.map(({ year, month }) => month === 12 ? String(year) : '');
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
  const regionTitle = basin ? '区块数据分布' : '盆地数据分布';
  const regions = distribution(rows, basin ? r => r.block : r => r.basin, r => r.volumeGB / 1000);
  return <div className="stat-chart-grid">
    <Panel title={t('数据增长趋势')}>
      <CartesianChart fillHeight label={t('数据增长趋势')} kind="stacked-area" unit="TB"
        labels={dates} axisLabels={years.length === 1 && snapshots.length > 1 ? dates : yearTicks}
        series={categories.map(({ label, color, historicalTB }) => ({ label, color, values: historicalTB }))} />
    </Panel>
    <Panel title={t(regionTitle)}>
      <TreemapChart fillHeight label={t(regionTitle)} unit="TB" data={regions.map(d => ({ ...d, label: t(d.label) }))} />
    </Panel>
    <Panel title={t('项目统计')}>
      <CartesianChart fillHeight label={t('项目统计')} labels={years.map(String)} unit={t('项目数')}
        series={categories.map(({ label, color, counts }) => ({ label, color, values: counts }))} />
    </Panel>
    <Panel title={t('归属单位分布')}>
      <SunburstChart label={t('归属单位分布')} unit={t('项')} data={unitData} />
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
    dimensionKey: dimension, label: t(dimension), color: dimensionColors[dimension],
    values: byDimension.map(group => group.get(dimension)?.length ?? 0),
  })).filter(series => series.values.some(count => count > 0));
  const dimensionShares = annualSeries.map(series => ({
    label: series.label, color: series.color, value: total(series.values),
  }));
  const sharePanel = <Panel title={t('项目维度占比')}
    note={dimensionShares.length && rows.some(row => row.dimension === null) ? t('已标注维度的项目') : undefined}>
    <PieChart label={t('项目维度占比')} unit={t('项')} data={dimensionShares} />
  </Panel>;
  if (section === '井筒' || section === '非地震') {
    return <div className="stat-chart-grid">
      <Panel title={t('项目年度分布')}><CartesianChart label={t('项目数')} labels={labels} unit={t('项') || t('项目数')}
        series={[{ label: t('项目数'), values: buckets.map(group => group.length) }]} /></Panel>
      <Panel title={t('归档状态')}><DonutChart label={t('归档状态')} unit={t('项')}
        data={distribution(rows, r => t(r.archived ? '已归档' : '未归档'), projectCount)} /></Panel>
      {dimensionShares.length > 0 && sharePanel}
    </div>;
  }

  const cumulativeSeries: ChartSeries[] = annualSeries.map(series => ({
    ...series, label: t(series.dimensionKey + '累计'), values: cumulative(series.values), type: 'line', axis: 'right',
  }));
  if (section !== '采集') {
    cumulativeSeries.push({ label: t('项目累计'), values: cumulative(buckets.map(group => group.length)),
      color: 'var(--stat-muted)', type: 'line', axis: 'right' });
  }
  return <div className="stat-panels">
    <div className="stat-chart-grid">
      <Panel title={t('项目年度分布')}>
        <CartesianChart label={t('项目年度分布')} labels={labels} unit={t('项目数')} rightUnit={t('累计项目数')}
          appearance={section === '采集' ? 'annual-comparison' : undefined}
          series={[...annualSeries, ...cumulativeSeries]} />
      </Panel>
      {sharePanel}
    </div>
    <AnnualReport section={section} years={years} buckets={buckets} />
  </div>;
}
