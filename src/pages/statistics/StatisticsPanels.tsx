import { useId } from 'react';
import type { ReactNode } from 'react';
import { CartesianChart, chartColors, DonutChart, PieChart, SunburstChart, TreemapChart } from './Charts';
import type { ChartSeries } from './Charts';
import AnnualReport from './AnnualReport';
import { sections } from './data';
import type { Section, StatRecord } from './data';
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

export function SummaryPanels({ rows, years, basin }: { rows: StatRecord[]; years: number[]; basin: string }) {
  const t = useStatText();
  const yearGroups = annualBuckets(rows, years);
  const monthGroups = splitBy(rows, r => r.year * 100 + r.month);
  const months = years.flatMap(year => Array.from({ length: 12 }, (_, i) => year * 100 + i + 1));
  const units = splitBy(rows, r => /[院所]$/.test(r.owner) ? '科研院所' : r.owner.endsWith('事业部') ? '事业部' : '业务中心');
  const unitData = [...units].map(([kind, group]) => ({
    label: t(kind), value: group.length, children: distribution(group, r => r.owner, projectCount),
  }));
  const regionTitle = basin ? '区块数据分布' : '盆地数据分布';
  const regions = distribution(rows, basin ? r => r.block : r => r.basin, r => r.volumeGB / 1000);
  return <div className="stat-chart-grid">
    <Panel title={t('数据增长趋势')} note={t('月度新增')}>
      <CartesianChart fillHeight label={t('数据增长趋势')} kind="stacked-area" unit="TB"
        labels={months.map(m => Math.floor(m / 100) + '.' + String(m % 100).padStart(2, '0'))}
        series={sections.map(section => ({ label: t(section), values: months.map(m =>
          sumBy(monthGroups.get(m) ?? [], r => r.section === section ? r.volumeGB / 1000 : 0)) }))} />
    </Panel>
    <Panel title={t(regionTitle)} note={t('数据量')}>
      <TreemapChart fillHeight label={t(regionTitle)} unit="TB" data={regions.map(d => ({ ...d, label: t(d.label) }))} />
    </Panel>
    <Panel title={t('项目统计')} note={t('按年度')}>
      <CartesianChart fillHeight label={t('项目统计')} labels={years.map(String)} unit={t('项目数')}
        series={sections.map(section => ({ label: t(section), values: yearGroups.map(group => group.filter(r => r.section === section).length) }))} />
    </Panel>
    <Panel title={t('归属单位分布')} note={t('按项目数')}>
      <SunburstChart label={t('归属单位分布')} unit={t('项')} data={unitData} />
    </Panel>
  </div>;
}

export function SpecialtyPanels({ rows, section, years }: { rows: StatRecord[]; section: Section; years: number[] }) {
  const t = useStatText();
  const buckets = annualBuckets(rows, years);
  const labels = years.map(String);
  if (section === '井筒' || section === '非地震') {
    return <div className="stat-chart-grid">
      <Panel title={t('项目年度分布')}><CartesianChart label={t('项目数')} labels={labels} unit={t('项') || t('项目数')}
        series={[{ label: t('项目数'), values: buckets.map(group => group.length) }]} /></Panel>
      <Panel title={t('归档状态')}><DonutChart label={t('归档状态')} unit={t('项')}
        data={distribution(rows, r => t(r.archived ? '已归档' : '未归档'), projectCount)} /></Panel>
    </div>;
  }

  const dimensions = ['二维', '三维'].map(label => ({
    dimensionKey: label, label: t(label), values: buckets.map(group => group.filter(r => r.dimension === label).length),
  }));
  const annualSeries: ChartSeries[] = [...dimensions];
  const cumulativeSeries: ChartSeries[] = dimensions.map((d, i) => ({ label: t(i ? '三维累计' : '二维累计'),
    dimensionKey: d.dimensionKey, color: chartColors[i + 2], values: cumulative(d.values), type: 'line', axis: 'right' }));
  const dimensionShares = dimensions.map((d, i) => ({ label: d.label, value: total(d.values), color: chartColors[i] }));
  if (section === '采集') {
    const combinedColor = chartColors[4];
    const combined = dimensions[0].values.map((count, i) => count + dimensions[1].values[i]);
    annualSeries.push({ dimensionKey: '二维+三维', label: t('二维+三维'), color: combinedColor, values: combined, labelZero: true });
    cumulativeSeries.push({ dimensionKey: '二维+三维', label: t('二维+三维累计'), color: combinedColor, values: cumulative(combined), type: 'line', axis: 'right' });

    // The pie counts each project's recorded dimension once.
    const mixedCount = rows.filter(row => row.dimension === '二维+三维').length;
    if (mixedCount > 0) dimensionShares.push({ label: t('二维+三维'), value: mixedCount, color: combinedColor });
  } else {
    cumulativeSeries.push({ label: t('项目累计'), values: cumulative(buckets.map(group => group.length)),
      color: chartColors[4], type: 'line', axis: 'right' });
  }
  return <div className="stat-panels">
    <div className="stat-chart-grid">
      <Panel title={t('项目年度分布')}>
        <CartesianChart label={t('项目年度分布')} labels={labels} unit={t('项目数')} rightUnit={t('累计项目数')}
          appearance={section === '采集' ? 'annual-comparison' : undefined}
          series={[...annualSeries, ...cumulativeSeries]} />
      </Panel>
      <Panel title={t('项目维度占比')}>
        <PieChart label={t('项目维度占比')} unit={t('项')} data={dimensionShares.filter(d => d.value > 0)} />
      </Panel>
    </div>
    <AnnualReport section={section} years={years} buckets={buckets} />
  </div>;
}
