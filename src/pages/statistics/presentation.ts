import { useTranslation } from '../../i18n';
import type { TranslationParams } from '../../locales/context';
import type { StatRecord } from './data';

const english: Record<string, string> = {
  '统计工具栏': 'Statistics toolbar', '统计页外观': 'Statistics appearance', '浅色': 'Light', '深色': 'Dark',
  '采集统计': 'Acquisition statistics', '采集统计类别': 'Acquisition topics',
  '处理统计': 'Processing statistics', '处理统计类别': 'Processing topics',
  '解释统计': 'Interpretation statistics', '解释统计类别': 'Interpretation topics', '显示方式': 'Display mode',
  '表格': 'Table', '图表': 'Chart', '合计': 'Total', '炮点总数': 'Total shots', '调查总数': 'Total surveys',
  '工作量指标': 'Workload measure', '年度炮点': 'Annual shot points', '年度调查数量': 'Annual survey counts',
  '科研院所': 'Research institutes', '事业部': 'Business divisions', '业务中心': 'Technical centers',
  '统计分析': 'Statistical analysis', '主页': 'Home', '采集': 'Acquisition', '处理': 'Processing',
  '解释': 'Interpretation', '井筒': 'Wellbore', '非地震': 'Non-seismic', '地区': 'Region',
  '起始年份': 'Start year', '结束年份': 'End year', '统计范围': 'Reporting filters', '统计分类': 'Report categories',
  '年份': 'Years', '至': 'to', '项目数': 'Projects', '数据量': 'Data volume',
  '甲方': 'Clients', '承包商': 'Contractors', '归属单位': 'Owning units', '已归档项目': 'Archived projects',
  '待归档项目': 'Unarchived projects', '个': '', '项': '', '家': '', '炮': 'shots', '口': 'wells', '份': 'files', '幅': 'maps',
  '增长趋势': 'Data growth', '数据分布': 'Data distribution', '项目统计': 'Project counts',
  '{year}年': '{year}', '分组柱状图': 'Grouped columns', '堆叠柱状图': 'Stacked columns',
  '分组': 'Grouped', '堆叠': 'Stacked',
  '柱状图显示方式': 'Column layout', '{name}项目列表': '{name} project list', '状态': 'Status',
  '按年度': 'By year', '盆地数据分布': 'Data by basin', '区块数据分布': 'Data by block',
  '归属单位分布': 'Owning units', '按项目数': 'By project count', '项目年度分布': 'Annual project counts',
  '二维': '2D', '三维': '3D', '二维+三维': '2D + 3D', '四维': '4D', '其它': 'Other',
  '已标注维度的项目': 'Projects with a recorded dimension', '{name}累积': 'Cumulative {name}',
  '维数': 'Dimension',
  '项目累积': 'Cumulative projects', '累积项目数': 'Cumulative projects', '累积数量': 'Cumulative count',
  '累积（{unit}）': 'Cumulative ({unit})', '项目维度占比': 'Survey dimensions', '工作量统计': 'Workload',
  '测线长度': 'Survey line length', '施工面积': 'Survey area', '处理长度': 'Processing length',
  '处理面积': 'Processing area', '解释长度': 'Interpretation length', '解释面积': 'Interpretation area',
  '激发点统计': 'Shot points', '炮点': 'Shot points', '震源类型': 'Source types',
  '炸药震源': 'Explosives', '可控震源': 'Vibroseis', '气枪': 'Air gun', '气爆震源': 'Gas explosion',
  '表层调查': 'Near-surface surveys', '调查类型': 'Survey types', '类型': 'Type', '数量': 'Count',
  '小折射': 'Shallow refraction', '微测井': 'Uphole survey', 'Q调查': 'Q survey',
  '速度文件': 'Velocity files', '解释成果': 'Interpretation outputs', '层位文件': 'Horizon files',
  '断层文件': 'Fault files', '断层多边形文件': 'Fault polygon files', '参与井': 'Wells involved',
  '构造图': 'Structure maps', '地层构造图': 'Stratigraphic maps', '时间构造图': 'Time structure',
  '深度构造图': 'Depth structure', '其它成图': 'Other maps', '归档状态': 'Archive status',
  '已归档': 'Archived', '未归档': 'Unarchived', '全部盆地': 'All basins', '重置': 'Reset',
  '四川盆地': 'Sichuan Basin', '鄂尔多斯盆地': 'Ordos Basin', '塔里木盆地': 'Tarim Basin',
  '松辽盆地': 'Songliao Basin', '渤海湾盆地': 'Bohai Bay Basin',
};

export function useStatText() {
  const { locale, t } = useTranslation();
  return (s: string, params?: TranslationParams) => t(locale === 'en' ? english[s] ?? s : s, params);
}

export const total = (values: readonly number[]) => values.reduce((sum, n) => sum + n, 0);
export type Measure = (r: StatRecord) => number;
export const sumBy = (rows: StatRecord[], value: Measure) => rows.reduce((sum, row) => sum + value(row), 0);
export const projectCount: Measure = () => 1;
export const volume: Measure = r => r.volumeGB;
export const formatValue = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 2 });
export function storageUnit(gb: number): [number, string] {
  if (gb >= 1000000) return [gb / 1000000, 'PB'];
  if (gb >= 1000) return [gb / 1000, 'TB'];
  return [gb, 'GB'];
}
export function splitBy<K>(rows: StatRecord[], key: (r: StatRecord) => K) {
  const groups = new Map<K, StatRecord[]>();
  for (const row of rows) {
    const k = key(row);
    const list = groups.get(k);
    if (list) list.push(row);
    else groups.set(k, [row]);
  }
  return groups;
}
export function distribution(rows: StatRecord[], key: (r: StatRecord) => string, value: Measure) {
  return [...splitBy(rows, key)].map(([label, group]) => ({ label, value: sumBy(group, value) }))
    .sort((a, b) => b.value - a.value);
}
export function annualBuckets(rows: StatRecord[], years: number[]) {
  const groups = splitBy(rows, row => row.year);
  return years.map(year => groups.get(year) ?? []);
}
export function cumulative(values: number[]) {
  let sum = 0;
  return values.map(value => (sum += value));
}
