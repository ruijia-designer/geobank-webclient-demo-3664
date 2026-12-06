import { useMemo, useRef, useState } from 'react';
import { Building2, createLucideIcon, Database, Files, FolderCheck, FolderClock,
  Folders, LayoutDashboard, Mountain, Route } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { SingleSelect } from '../components/SingleSelect';
import type { Role } from '../types';
import { sections } from './statistics/data';
import { projectTypeIcons } from './statistics/projectTypeIcons';
import { allProjects, matchesProjectFilters, ProjectFilterFields, StatisticsFilters, useStatisticsScope } from './statistics/StatisticsFilters';
import type { ProjectFilters } from './statistics/StatisticsFilters';
import type { Section, StatRecord } from './statistics/data';
import { formatValue, storageUnit, sumBy, total, useStatText, volume } from './statistics/presentation';
import { SpecialtyPanels, SummaryPanels } from './statistics/StatisticsPanels';
import ProjectMatrix from './statistics/ProjectMatrix';
import kpiIllustrations from './statistics/kpi-illustrations.svg?url&no-inline';
import './statistics/StatisticsPage.css';

type Report = '主页' | Section;
const menu: Record<Report, LucideIcon> = {
  '主页': LayoutDashboard, ...projectTypeIcons,
};
type SummarySymbol = 'projects' | 'storage' | 'clients' | 'contractors' | 'owners';
type Kpi = [label: string, value: number, unit: string, icon: LucideIcon | SummarySymbol];

const AreaIcon = createLucideIcon('area', [
  ['path', { d: 'M7 4.5h10 M19.5 7v10 M17 19.5H7 M4.5 17V7', key: 'edges' }],
  ['path', { d: 'M4.5 13.5 13.5 4.5 M7 17 17 7 M10.5 19.5 19.5 10.5', key: 'hatching' }],
  ['rect', { x: '2', y: '2', width: '5', height: '5', key: 'top-left' }],
  ['rect', { x: '17', y: '2', width: '5', height: '5', key: 'top-right' }],
  ['rect', { x: '2', y: '17', width: '5', height: '5', key: 'bottom-left' }],
  ['rect', { x: '17', y: '17', width: '5', height: '5', key: 'bottom-right' }],
]);

function Metrics({ rows, section, governance = false }: { rows: StatRecord[]; section: Report; governance?: boolean }) {
  const t = useStatText();
  const isSummary = section === '主页';
  const [value, unit] = storageUnit(sumBy(rows, volume));
  const amount: Kpi = ['数据量', value, unit, isSummary ? 'storage' : Database];
  const project: Kpi = ['项目数', rows.length, '个', isSummary ? 'projects' : Folders];
  const distinct = (key: 'owner' | 'contractor' | 'client') => new Set(rows.map(r => r[key])).size;
  const owners: Kpi = ['归属单位', distinct('owner'), '家', isSummary ? 'owners' : Building2];
  let cards: Kpi[];
  if (isSummary) {
    cards = [project, amount, ['甲方', distinct('client'), '家', 'clients'], ['承包商', distinct('contractor'), '家', 'contractors'], owners];
  } else if (governance || section === '井筒' || section === '非地震') {
    const filed = rows.filter(r => r.archived).length;
    cards = [project, amount, ['已归档项目', filed, '个', FolderCheck], ['待归档项目', rows.length - filed, '个', FolderClock]];
    if (!governance) cards.push(owners);
  } else {
    const length = section === '采集' ? '测线长度' : section + '长度';
    const area = section === '采集' ? '施工面积' : section + '面积';
    const files: Kpi = section === '采集' ? ['表层调查', sumBy(rows, r => total(r.surveys)), '个', Mountain] :
      section === '处理' ? ['速度文件', sumBy(rows, r => r.velocityFiles), '份', Files] :
        ['层位文件', sumBy(rows, r => r.horizonFiles), '份', Files];
    cards = [project, [length, sumBy(rows, r => r.lengthKm), 'km', Route],
      [area, sumBy(rows, r => r.areaKm2), 'km²', AreaIcon], files, amount];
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

function GovernanceReport({ role }: { role: Role }) {
  const t = useStatText();
  const scope = useStatisticsScope(role);
  const [section, setSection] = useState<Section>('采集');
  const [status, setStatus] = useState('all');
  const rows = useMemo(() => scope.rows.filter(row => row.section === section &&
    (status === 'all' || row.archived === (status === 'archived'))), [scope.rows, section, status]);
  const reset = () => { scope.reset(); setSection('采集'); setStatus('all'); };
  return <main className="stat-page" data-theme="light" aria-label={t('数据治理报告')}>
    <h1 className="stat-page-heading">{t('数据治理报告')}</h1>
    <div className="stat-workspace">
      <div className="stat-content stat-content-governance">
        <StatisticsFilters scope={scope} onReset={reset}
          typeControl={<label><span>{t('类型')}</span>
            <SingleSelect className="stat-select" aria-label={t('类型')} value={section}
              onChange={e => setSection(e.target.value as Section)}>
              {sections.map(name => <option key={name} value={name}>{t(name)}</option>)}
            </SingleSelect>
          </label>}
          statusControl={<label><span>{t('状态')}</span>
            <SingleSelect className="stat-select" aria-label={t('状态')} value={status}
              onChange={e => setStatus(e.target.value)}>
              <option value="all">{t('全部')}</option><option value="archived">{t('已归档')}</option>
              <option value="unarchived">{t('未归档')}</option>
            </SingleSelect>
          </label>} />
        <Metrics rows={rows} section={section} governance />
        <ProjectMatrix title={t('{name}项目列表', { name: t(section) })} section={section} rows={rows} />
      </div>
    </div>
  </main>;
}

export default function StatisticsPage({ role, governance = false }: { role: Role; governance?: boolean }) {
  return governance ? <GovernanceReport role={role} /> : <Dashboard role={role} />;
}

function Dashboard({ role }: { role: Role }) {
  const t = useStatText();
  const [section, setSection] = useState<Report>('主页');
  const scope = useStatisticsScope(role);
  const scroll = useRef<HTMLDivElement>(null);
  const [filtersBySection, setFiltersBySection] = useState<Partial<Record<Section, ProjectFilters>>>({});
  const seismic = section === '采集' || section === '处理' || section === '解释';
  const layout = section === '采集' ? 'acquisition' : seismic ? 'compact' : undefined;
  const filters = seismic ? filtersBySection[section] ?? allProjects : allProjects;
  const sectionRows = useMemo(() => section === '主页' ? scope.rows : scope.rows.filter(row => row.section === section), [scope.rows, section]);
  const rows = useMemo(() => seismic ? sectionRows.filter(row => matchesProjectFilters(row, filters)) : sectionRows, [sectionRows, seismic, filters]);
  const setFilters = (next: ProjectFilters) => {
    if (seismic) setFiltersBySection(previous => ({ ...previous, [section]: next }));
  };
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
            <Icon size={22} aria-hidden="true" />{t(name)}
          </button>;
        })}
      </nav>
    </aside>
    <div className="stat-workspace-frame">
      <div className="stat-workspace" ref={scroll}>
        <div className={section === '主页' ? 'stat-content stat-content-summary' : 'stat-content stat-content-specialty'}
          data-layout={layout}>
          <StatisticsFilters scope={scope} matchProjectWidths={section === '主页'} onReset={() => { scope.reset(); setFilters(allProjects); }}
            projectControls={seismic && <ProjectFilterFields section={section} rows={sectionRows} values={filters} onChange={setFilters} />} />
          <Metrics rows={rows} section={section} />
          {section === '主页' ? <SummaryPanels rows={rows} inventoryRows={scope.inventoryRows} years={scope.range} basin={scope.basin} /> :
            <SpecialtyPanels key={section} rows={rows} section={section} years={scope.range} />}
        </div>
      </div>
    </div>
  </main>;
}
