import { useId, useState } from 'react';
import { ChartColumn, Table2 } from 'lucide-react';
import { CartesianChart, DonutChart, type ChartAxisLabels } from './Charts';
import type { StatRecord } from './data';
import { cumulative, formatValue, sumBy, total, useStatText } from './presentation';
import type { Measure } from './presentation';
import { StatisticsTabs } from './StatisticsTabs';
import { SingleSelect } from '../../components/SingleSelect';
import './AnnualReport.css';

interface Column {
  label: string;
  read: Measure;
  unit?: string;
}

interface Breakdown {
  totalLabel: string;
  unit: string;
  trendType: 'bar' | 'line';
  seriesLabel: string;
  detailTitle: string;
  detailView: 'donut' | 'table';
}
interface Topic {
  title: string;
  columns: Column[];
  breakdown?: Breakdown;
}
type ReportSection = '采集' | '处理' | '解释';

function workload(length: string, area: string): Topic {
  return { title: '工作量统计', columns: [
    { label: length, unit: 'km', read: row => row.lengthKm },
    { label: area, unit: 'km²', read: row => row.areaKm2 },
  ] };
}

const reportTopics: Record<ReportSection, Topic[]> = {
  '采集': [
    workload('测线长度', '满覆盖面积'),
    { title: '激发点统计', columns: ['炸药震源', '可控震源', '气枪', '气爆震源'].map((label, i) => ({
      label, read: row => row.shots[i],
    })), breakdown: { totalLabel: '炮点总数', unit: '炮', trendType: 'bar', seriesLabel: '炮点',
      detailTitle: '震源类型', detailView: 'donut' } },
    { title: '表层调查', columns: ['小折射', '微测井', 'Q调查'].map((label, i) => ({
      label, read: row => row.surveys[i],
    })), breakdown: { totalLabel: '调查总数', unit: '个', trendType: 'line', seriesLabel: '表层调查',
      detailTitle: '调查类型', detailView: 'table' } },
  ],
  '处理': [
    workload('处理长度', '处理面积'),
    { title: '速度文件', columns: [{ label: '速度文件', unit: '份', read: row => row.velocityFiles }] },
  ],
  '解释': [
    workload('解释长度', '解释面积'),
    { title: '解释成果', columns: [
      { label: '层位文件', unit: '份', read: row => row.horizonFiles },
      { label: '断层文件', unit: '份', read: row => row.faultFiles },
      { label: '断层多边形文件', unit: '份', read: row => row.polygonFiles },
    ] },
    { title: '参与井', columns: [{ label: '参与井', unit: '口', read: row => row.wells }] },
    { title: '构造图', columns: ['地层构造图', '时间构造图', '深度构造图', '其它成图'].map((label, i) => ({
      label, unit: '幅', read: row => row.maps[i],
    })) },
  ],
};

export function AnnualQuantityChart({ years, values, label, unit, type = 'bar', metricBars = false, axisTitle, reserveAxes }: {
  years: number[]; values: number[]; label: string; unit: string;
  type?: 'bar' | 'line'; metricBars?: boolean; axisTitle?: string;
  reserveAxes?: ChartAxisLabels;
}) {
  const t = useStatText();
  const annual = { label, values, type };
  return <CartesianChart label={label} labels={years.map(String)} unit={unit} axisTitle={axisTitle || unit || t('数量')}
    rightUnit={unit} rightAxisTitle={unit ? t('累积（{unit}）', { unit }) : t('累积数量')}
    metricBars={metricBars} reserveAxes={reserveAxes}
    series={[
      annual,
      { label: t('{name}累积', { name: label }), values: cumulative(values), type: 'line', axis: 'right', cumulativeOf: annual },
    ]} />;
}

interface Props {
  section: ReportSection;
  years: number[];
  buckets: StatRecord[][];
}
export default function AnnualReport({ section, years, buckets }: Props) {
  const t = useStatText();
  const id = useId();
  const metricId = useId();
  const [active, setActive] = useState(0);
  const [view, setView] = useState<'table' | 'chart'>('chart');
  const [metricByTopic, setMetricByTopic] = useState<Record<string, number>>({});
  const topics = reportTopics[section];
  const topic = topics[active];
  const metricIndex = metricByTopic[topic.title] ?? 0;
  const setMetricIndex = (i: number) => setMetricByTopic(prev => ({ ...prev, [topic.title]: i }));
  const values = buckets.map(group => topic.columns.map(col => sumBy(group, col.read)));
  const totals = topic.columns.map((_, i) => total(values.map(row => row[i])));
  const annualTotals = values.map(total);
  const categories = topic.columns.map((col, i) => ({ label: t(col.label), value: totals[i] }));
  const metric = topic.columns[metricIndex];
  const breakdown = topic.breakdown;
  const multiMetric = topic.columns.length > 1;
  const isWorkload = topic.title === '工作量统计';
  // Shared gutters keep the year positions fixed across sections and metrics.
  const units = [...new Set(Object.values(reportTopics).flat().flatMap(item =>
    item.breakdown ? [t(item.breakdown.unit)] : item.columns.map(col => t(col.unit ?? ''))))];
  const reserveAxes = {
    left: ['9,999', ...units],
    right: ['9,999', ...units.map(unit => unit ? t('累积（{unit}）', { unit }) : t('累积数量'))],
  };

  return <section className="card stat-annual-report" data-report-section={section} aria-label={t(section + '统计')}>
    <header className="stat-report-head">
      <StatisticsTabs className="stat-report-tabs" id={id} label={t(section + '统计类别')}
        items={topics.map(topic => t(topic.title))} active={active} onChange={setActive} />
      {view === 'chart' && multiMetric && !isWorkload && !breakdown && <div className="stat-report-metrics">
        <StatisticsTabs className="stat-metric-tabs" id={metricId} label={t(topic.title)}
          items={topic.columns.map(col => t(col.label))} active={metricIndex} onChange={setMetricIndex} />
        <div className="stat-report-metric-picker">
          <SingleSelect className="stat-select" aria-label={t(topic.title)} value={metricIndex}
            aria-controls={metricId + '-panel'} onChange={e => setMetricIndex(Number(e.target.value))}>
            {topic.columns.map((col, i) => <option key={col.label} value={i}>{t(col.label)}</option>)}
          </SingleSelect>
        </div>
      </div>}
      <div className="stat-report-view" role="group" aria-label={t('显示方式')}>
        <button type="button" aria-pressed={view === 'table'} onClick={() => setView('table')}>
          <Table2 size={15} aria-hidden="true" />{t('表格')}
        </button>
        <button type="button" aria-pressed={view === 'chart'} onClick={() => setView('chart')}>
          <ChartColumn size={15} aria-hidden="true" />{t('图表')}
        </button>
      </div>
    </header>
    <div role="tabpanel" id={id + '-panel'} aria-labelledby={id + '-tab-' + active}
      data-acquisition-workload={section === '采集' && isWorkload ? '' : undefined}>
      {view === 'table' ? <div className="stat-report-table-wrap">
        <table className="stat-report-table" aria-label={t(topic.title)}>
          <thead><tr><th scope="col">{t('年度')}</th>
            {topic.columns.map(col => <th scope="col" key={col.label}>{t(col.label)}
              {col.unit && <span className="stat-report-unit">{t(col.unit)}</span>}
            </th>)}
            {breakdown && <th scope="col">{t(breakdown.totalLabel)} <span className="stat-report-unit">{t(breakdown.unit)}</span></th>}
          </tr></thead>
          <tbody>{years.map((year, i) => <tr key={year}><th scope="row">{year}</th>
            {values[i].map((n, j) => <td key={topic.columns[j].label}>{formatValue(n)}</td>)}
            {breakdown && <td>{formatValue(annualTotals[i])}</td>}
          </tr>)}</tbody>
          <tfoot><tr><th scope="row">{t('合计')}</th>
            {totals.map((n, i) => <td key={topic.columns[i].label}>{formatValue(n)}</td>)}
            {breakdown && <td>{formatValue(total(totals))}</td>}
          </tr></tfoot>
        </table>
      </div> : isWorkload ? <div className="stat-report-trend">
        <CartesianChart reserveAxes={reserveAxes} label={t(topic.title)} labels={years.map(String)} unit={topic.columns[1].unit} rightUnit={topic.columns[0].unit}
          series={[
            { label: t(topic.columns[1].label), values: values.map(row => row[1]), type: 'bar' },
            { label: t(topic.columns[0].label), values: values.map(row => row[0]), type: 'line', axis: 'right' },
          ]} />
      </div> : !breakdown ? <div className="stat-report-trend">
        <div role={multiMetric ? 'tabpanel' : undefined} id={multiMetric ? metricId + '-panel' : undefined}
          aria-labelledby={multiMetric ? metricId + '-tab-' + metricIndex : undefined}>
          <AnnualQuantityChart years={years} label={t(metric.label)} unit={t(metric.unit ?? '')}
            values={values.map(row => row[metricIndex])} reserveAxes={reserveAxes} metricBars />
        </div>
      </div> : <div className="stat-report-breakdown">
        <div>
          <AnnualQuantityChart years={years} label={t(breakdown.seriesLabel)} unit={t(breakdown.unit)}
            values={annualTotals} reserveAxes={reserveAxes} type={breakdown.trendType} metricBars={breakdown.trendType === 'bar'} />
        </div>
        <div><h3>{t(breakdown.detailTitle)}</h3>
          {breakdown.detailView === 'donut' ? <DonutChart interactiveLegend label={t(breakdown.detailTitle)}
            unit={t(breakdown.unit)} data={buckets.some(group => group.length > 0) ? categories : []} /> :
            <table className="stat-survey-table" aria-label={t(breakdown.detailTitle)}>
              <thead><tr><th scope="col">{t('类型')}</th><th scope="col">{t('数量')}</th></tr></thead>
              <tbody>{categories.map(item => <tr key={item.label}><th scope="row">{item.label}</th><td>{formatValue(item.value)}</td></tr>)}</tbody>
            </table>}
        </div>
      </div>}
    </div>
  </section>;
}
