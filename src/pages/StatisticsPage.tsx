import { useMemo, useRef, useState } from 'react';
import { Activity, AudioLines, Building2, CalendarRange, Database, Files, FolderCheck, FolderClock,
  Folders, Layers, LayoutDashboard, MapPin, Mountain, Radar, RotateCcw, Route, Scan, Waypoints } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { SingleSelect } from '../components/SingleSelect';
import type { Role } from '../types';
import { basins, records, sections, years } from './statistics/data';
import type { Section, StatRecord } from './statistics/data';
import { formatValue, storageUnit, sumBy, total, useStatText, volume } from './statistics/presentation';
import { SpecialtyPanels, SummaryPanels } from './statistics/StatisticsPanels';
import ProjectMatrix from './statistics/ProjectMatrix';
import kpiIllustrations from './statistics/kpi-illustrations.svg?url&no-inline';
import './statistics/StatisticsPage.css';

type Report = '主页' | Section;
const menu: Record<Report, LucideIcon> = {
  '主页': LayoutDashboard, '采集': AudioLines, '处理': Layers, '解释': Waypoints, '井筒': Activity, '非地震': Radar,
};
type SummarySymbol = 'projects' | 'storage' | 'clients' | 'contractors' | 'owners';
type Kpi = [label: string, value: number, unit: string, icon: LucideIcon | SummarySymbol];

function Metrics({ rows, section }: { rows: StatRecord[]; section: Report }) {
  const t = useStatText();
  const isSummary = section === '主页';
  const [value, unit] = storageUnit(sumBy(rows, volume));
  const amount: Kpi = ['数据量', value, unit, isSummary ? 'storage' : Database];
  const project: Kpi = ['项目数', rows.length, '项', isSummary ? 'projects' : Folders];
  const distinct = (key: 'owner' | 'contractor' | 'client') => new Set(rows.map(r => r[key])).size;
  const owners: Kpi = ['归属单位', distinct('owner'), '家', isSummary ? 'owners' : Building2];
  let cards: Kpi[];
  if (isSummary) {
    cards = [project, amount, ['甲方', distinct('client'), '家', 'clients'], ['承包商', distinct('contractor'), '家', 'contractors'], owners];
  } else if (section === '井筒' || section === '非地震') {
    const filed = rows.filter(r => r.archived).length;
    cards = [project, amount, ['已归档项目', filed, '项', FolderCheck], ['待归档项目', rows.length - filed, '项', FolderClock], owners];
  } else {
    const length = section === '采集' ? '测线长度' : section + '长度';
    const area = section === '采集' ? '施工面积' : section + '面积';
    const files: Kpi = section === '采集' ? ['表层调查', sumBy(rows, r => total(r.surveys)), '个', Mountain] :
      section === '处理' ? ['速度文件', sumBy(rows, r => r.velocityFiles), '份', Files] :
        ['层位文件', sumBy(rows, r => r.horizonFiles), '份', Files];
    cards = [project, [length, sumBy(rows, r => r.lengthKm), 'km', Route],
      [area, sumBy(rows, r => r.areaKm2), 'km²', Scan], files, amount];
  }
  return <dl className={isSummary ? 'stat-metrics stat-metrics-summary' : 'stat-metrics stat-metrics-specialty'}>
    {cards.map(([label, n, u, Icon]) =>
    <div key={label} className="card stat-kpi">
      <dt>{t(label)}
        {typeof Icon === 'string'
          ? <svg className="stat-kpi-art" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><use href={kpiIllustrations + '#' + Icon} /></svg>
          : <Icon className="stat-kpi-art" aria-hidden="true" />}
      </dt>
      <dd>{formatValue(n)}{t(u) && <small>{t(u)}</small>}</dd>
    </div>)}</dl>;
}

export default function StatisticsPage({ role }: { role: Role }) {
  const t = useStatText();
  const [section, setSection] = useState<Report>('主页');
  const [basin, setBasin] = useState(basins[0]);
  const [start, setStart] = useState(years[0]);
  const [end, setEnd] = useState(years[years.length - 1]);
  const scroll = useRef<HTMLDivElement>(null);
  const range = useMemo(() => years.filter(y => y >= start && y <= end), [start, end]);
  const inventoryRows = useMemo(() => records.filter(row =>
    (!basin || row.basin === basin) && (role === 'admin' || row.archived)), [basin, role]);
  const rows = useMemo(() => inventoryRows.filter(row =>
    row.year >= start && row.year <= end && (section === '主页' || row.section === section)), [inventoryRows, start, end, section]);
  const reset = () => { setBasin(basins[0]); setStart(years[0]); setEnd(years[years.length - 1]); };
  const reports: Report[] = ['主页', ...sections];
  return <main className="stat-page" data-theme="light" data-section={section === '非地震' ? 'non-seismic' : undefined}>
    <h1 className="stat-page-heading">{t('统计分析')}</h1>
    <aside className="stat-sidebar">
      <nav aria-label={t('统计分类')}>
        {reports.map(name => {
          const Icon = menu[name];
          return <button type="button" key={name} className={section === name ? 'active' : undefined}
            aria-current={section === name ? 'page' : undefined}
            onClick={() => { setSection(name); if (scroll.current) scroll.current.scrollTop = 0; }}>
            <Icon size={18} aria-hidden="true" />{t(name)}
          </button>;
        })}
      </nav>
    </aside>
    <div className="stat-workspace" ref={scroll}>
      <div className={section === '主页' ? 'stat-content stat-content-summary' : 'stat-content'}>
        <div className="card stat-filters" role="group" aria-label={t('统计工具栏')}>
          <label><MapPin size={16} aria-hidden="true" /><span>{t('地区')}</span>
            <SingleSelect className="stat-select stat-region" value={basin} aria-label={t('地区')} onChange={e => setBasin(e.target.value)}>
              <option value="">{t('全部盆地')}</option>{basins.map(b => <option key={b} value={b}>{t(b)}</option>)}
            </SingleSelect>
          </label>
          <div className="stat-range"><CalendarRange size={16} aria-hidden="true" /><span>{t('年份')}</span>
            <SingleSelect className="stat-select" aria-label={t('起始年份')} value={start}
              onChange={e => { const y = Number(e.target.value); setStart(y); setEnd(Math.max(y, end)); }}>
              {years.map(y => <option key={y}>{y}</option>)}
            </SingleSelect><span className="stat-range-join">{t('至')}</span>
            <SingleSelect className="stat-select" aria-label={t('结束年份')} value={end}
              onChange={e => { const y = Number(e.target.value); setEnd(y); setStart(Math.min(y, start)); }}>
              {years.map(y => <option key={y}>{y}</option>)}
            </SingleSelect>
          </div>
          <button type="button" className="button stat-reset" onClick={reset}><RotateCcw size={15} />{t('重置')}</button>
        </div>
        <Metrics rows={rows} section={section} />
        {section === '主页' ? <SummaryPanels rows={rows} inventoryRows={inventoryRows} years={range} basin={basin} /> :
          <><SpecialtyPanels key={section} rows={rows} section={section} years={range} /><ProjectMatrix rows={rows} /></>}
      </div>
    </div>
  </main>;
}
