import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { CalendarRange, MapPin, RotateCcw } from 'lucide-react';
import { SingleSelect } from '../../components/SingleSelect';
import type { Role } from '../../types';
import { basins, records, years } from './data';
import type { StatRecord } from './data';
import { useStatText } from './presentation';

export function useStatisticsScope(role: Role) {
  const [basin, setBasin] = useState(basins[0]);
  const [start, setStart] = useState(years[0]);
  const [end, setEnd] = useState(years[years.length - 1]);
  const range = useMemo(() => years.filter(y => y >= start && y <= end), [start, end]);
  const inventoryRows = useMemo(() => records.filter(row =>
    (!basin || row.basin === basin) && (role === 'admin' || row.archived)), [basin, role]);
  const rows = useMemo(() => inventoryRows.filter(row =>
    row.year >= start && row.year <= end), [inventoryRows, start, end]);
  const reset = () => { setBasin(basins[0]); setStart(years[0]); setEnd(years[years.length - 1]); };
  return { basin, setBasin, start, setStart, end, setEnd, range, inventoryRows, rows, reset };
}

const projectFields = [
  ['dimension', '维数'], ['client', '甲方'], ['contractor', '承包商'], ['owner', '归属单位'],
] as const;
type ProjectField = (typeof projectFields)[number][0];
export type ProjectFilters = Record<ProjectField, string>;
export const allProjects: ProjectFilters = { dimension: '', client: '', contractor: '', owner: '' };
const nameOrder = new Intl.Collator('zh-CN', { numeric: true });

export function matchesProjectFilters(row: StatRecord, filters: ProjectFilters, except?: ProjectField) {
  return projectFields.every(([key]) => key === except || !filters[key] || row[key] === filters[key]);
}

export function ProjectFilterFields({ section, rows, values, onChange }: {
  section: '采集' | '处理' | '解释'; rows: StatRecord[]; values: ProjectFilters; onChange: (values: ProjectFilters) => void;
}) {
  const t = useStatText();
  const choicesFor = (key: ProjectField) => {
    if (key === 'dimension') return ['二维', '三维', section === '解释' ? '二维+三维' : '四维'];
    const matching = rows.filter(row => matchesProjectFilters(row, values, key));
    const choices = new Set(matching.map(row => row[key]));
    // Keep the active choice visible if a change of year or region yields no matches.
    if (values[key]) choices.add(values[key]);
    return [...choices].sort(nameOrder.compare);
  };
  return <>{projectFields.map(([key, label]) => <label key={key}>
    <span>{t(label)}</span>
    <SingleSelect className="stat-select" aria-label={t(label)} title={values[key] ? t(values[key]) : undefined}
      value={values[key]} onChange={e => onChange({ ...values, [key]: e.target.value })}>
      <option value="">{t('全部')}</option>
      {choicesFor(key).map(choice => <option key={choice} value={choice}>{t(choice)}</option>)}
    </SingleSelect>
  </label>)}</>;
}

export function StatisticsFilters({ scope, typeControl, statusControl, projectControls, matchProjectWidths = false, onReset = scope.reset }: {
  scope: ReturnType<typeof useStatisticsScope>; typeControl?: ReactNode; statusControl?: ReactNode; projectControls?: ReactNode;
  matchProjectWidths?: boolean; onReset?: () => void;
}) {
  const t = useStatText();
  const { basin, setBasin, start, setStart, end, setEnd } = scope;
  return <div className={'card stat-filters' + (projectControls || matchProjectWidths ? ' stat-project-filters' : '')} role="group" aria-label={t('统计工具栏')}>
    {typeControl}
    <label><MapPin size={16} aria-hidden="true" /><span>{t('地区')}</span>
      <SingleSelect className="stat-select stat-region" value={basin} aria-label={t('地区')} onChange={e => setBasin(e.target.value)}>
        <option value="">{t('全部盆地')}</option>{basins.map(b => <option key={b} value={b}>{t(b)}</option>)}
      </SingleSelect>
    </label>
    {statusControl}
    {projectControls}
    {matchProjectWidths && projectFields.map(([key, caption]) =>
      <span key={key} className="stat-filter-sizer" aria-hidden="true">
        {t(caption)}<span className="stat-select" />
      </span>)}
    <div className="stat-filter-actions">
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
      <button type="button" className="button stat-reset" onClick={onReset}><RotateCcw size={15} />{t('重置')}</button>
    </div>
  </div>;
}
