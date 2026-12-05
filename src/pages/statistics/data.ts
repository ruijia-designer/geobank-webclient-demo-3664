import { RESULT_TYPE_CATEGORIES } from '../../services/resultTypes';

export const sections = ['采集', '处理', '解释', '井筒', '非地震'] as const;
export type Section = (typeof sections)[number];
export const years = [2020, 2021, 2022, 2023, 2024, 2025];
export const surveyDimensions = ['二维', '三维', '二维+三维', '四维', '其它'] as const;
export type SurveyDimension = (typeof surveyDimensions)[number];

// Year-end balances in the demo, expressed as shares of the latest local inventory.
export const demoStorageHistory = [
  { year: 2020, share: 0.530 },
  { year: 2021, share: 0.625 },
  { year: 2022, share: 0.630 },
  { year: 2023, share: 0.790 },
  { year: 2024, share: 0.900 },
  { year: 2025, share: 1.000 },
];

const originalMatrixFields = [
  '井坐标和井轨迹', '测井数据', '时深关系', '地质分层',
  '测井岩性和油气水解释结论', '岩芯', '测井沉积微相解释结论', '试油成果',
] as const;

// The original detail rows have eight storage slots. The report keeps their
// existing values, then adds the data items from the matching specialty catalogue.
export interface MatrixField { name: string; group?: string; sourceIndex: number }
function reportFields(section: Section): MatrixField[] {
  const fields: MatrixField[] = originalMatrixFields.map((name, sourceIndex) => ({ name, sourceIndex }))
    .filter(field => field.name !== '试油成果');
  const known = new Set<string>([...originalMatrixFields, '井位坐标、轨迹']);
  const category = RESULT_TYPE_CATEGORIES.find(category => category.name === section);
  const items = (category?.groups ?? []).filter(group => group.name !== '基本信息')
    .flatMap(group => group.items.map(item => ({ name: item.name || group.name, group: group.name })))
    .filter(item => !known.has(item.name));
  items.forEach((item, index) => {
    const needsGroup = items.some((other, i) => i !== index && other.name === item.name);
    fields.push({ name: item.name, group: needsGroup ? item.group : undefined, sourceIndex: originalMatrixFields.length + index });
  });
  return fields;
}
export const matrixFieldsBySection = Object.fromEntries(sections.map(section => [section, reportFields(section)])) as Record<Section, MatrixField[]>;

export type MatrixCell = { files: number; sizeGB: number } | null;

export interface StatRecord {
  id: string;
  name: string;
  year: number;
  month: number;
  basin: string;
  block: string;
  owner: string;
  client: string;
  contractor: string;
  section: Section;
  dimension: SurveyDimension | '其他' | null;
  archived: boolean;
  volumeGB: number;
  lengthKm: number;
  areaKm2: number;
  velocityFiles: number;
  horizonFiles: number;
  faultFiles: number;
  polygonFiles: number;
  wells: number;
  shots: [number, number, number, number];
  surveys: [number, number, number];
  maps: [number, number, number, number];
  matrix: MatrixCell[];
}

// Local prototype fixtures. Workloads and storage are distributed to individual
// projects so every date, region and specialty filter uses the same records.
const regions = [
  { name: '四川盆地', blocks: ['安岳', '川中', '川西', '川北', '威远', '涪陵'], count: 1156, gb: 1560000 },
  { name: '鄂尔多斯盆地', blocks: ['苏里格', '靖边', '榆林', '姬塬', '庆阳'], count: 809, gb: 916000 },
  { name: '塔里木盆地', blocks: ['塔中', '库车', '轮南', '顺北', '塔北'], count: 653, gb: 840200 },
  { name: '松辽盆地', blocks: ['大庆长垣', '古龙', '三肇', '长岭', '扶余'], count: 483, gb: 504800 },
  { name: '渤海湾盆地', blocks: ['黄骅', '济阳', '冀中', '辽河', '东营'], count: 326, gb: 331500 },
];
export const basins = regions.map(region => region.name);

export const ownerColors: Readonly<Record<string, string>> = {
  '勘探研究院': '#286296', '物探研究院': '#76A8D3', '工程技术研究院': '#3996B6',
  '地球物理研究所': '#4E77B5', '天然气研究院': '#91C9DD',
  '地质调查中心': '#236E71', '勘探开发研究中心': '#73B9A2', '油藏评价中心': '#3096A0',
  '地震资料中心': '#488C69', '测井研究中心': '#91C9C5',
  '勘探事业部': '#655B91', '油气开发事业部': '#AC98C2',
  '地质工程中心': '#49AA91', '工程监督中心': '#397D8C', '勘探信息中心': '#A9CC93',
};
const owners = Object.keys(ownerColors);
const clientPrefixes = ['北部', '东部', '南部', '西部', '中部'];
const clients = clientPrefixes.flatMap(prefix => owners.map(unit => prefix + unit));
const contractors = ['地球物理勘探', '地质调查', '测井工程', '数字勘探', '综合物探'].flatMap(
  field => ['一', '二', '三', '四', '五'].map(number => field + number + '队'),
);
const stageNames: Record<Section, string[]> = {
  采集: ['地震采集', '地震补充采集', '地震勘探采集'],
  处理: ['地震资料处理', '地震资料叠前处理', '地震资料保幅处理'],
  解释: ['地震构造解释', '地震储层解释', '地震资料综合解释'],
  井筒: ['井筒资料评价', '测井资料综合评价', '井筒地质分析'],
  非地震: ['重磁联合勘探', '电磁勘探', '重力勘探'],
};

function makeRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Cumulative rounding preserves every integer total, including zero-weight rows.
function distribute(total: number, weights: number[]) {
  const sum = weights.reduce((a, b) => a + b, 0);
  let cumulative = 0;
  let previous = 0;
  return weights.map(weight => {
    cumulative += weight;
    const rounded = sum ? Math.round(total * cumulative / sum) : 0;
    const amount = rounded - previous;
    previous = rounded;
    return amount;
  });
}

function sampleDimension(section: Section, draw: number): SurveyDimension {
  if (draw < 0.57) return '二维';
  if (draw < 0.92) return '三维';
  return section === '解释' ? '二维+三维' : '四维';
}

function makeRecords(region: typeof regions[number], regionIndex: number): StatRecord[] {
  const random = makeRandom(20251203 + regionIndex * 233);
  const pick = <T,>(items: T[]) => items[Math.floor(random() * items.length)];
  const sectionCounts = distribute(region.count, [29, 24, 20, 16, 11]);
  const rows: StatRecord[] = [];
  sections.forEach((section, sectionIndex) => {
    const group: StatRecord[] = [];
    const annualCounts = distribute(sectionCounts[sectionIndex], years.map((_, i) => 14 + i * 2 + random() * 5));
    const isSeismic = section === '采集' || section === '处理' || section === '解释';
    annualCounts.forEach((count, yearIndex) => {
      const year = years[yearIndex];
      for (let i = 0; i < count; i++) {
        const offset = rows.length + group.length;
        const block = pick(region.blocks);
        const dimension = isSeismic ? sampleDimension(section, random()) : null;
        const name = `${year}年${block}${String(i + 1).padStart(2, '0')}工区${dimension ?? ''}${pick(stageNames[section])}项目`;
        group.push({
          id: `stat-${regionIndex + 1}-${offset + 1}`, name, basin: region.name, block, year,
          month: 1 + Math.floor(random() * 12), section, dimension,
          owner: owners[(offset * 7 + regionIndex) % owners.length],
          client: clients[(offset * 17 + Math.floor(offset / 75) * 7 + regionIndex) % clients.length],
          contractor: contractors[(offset * 9 + Math.floor(offset / 25) * 3 + regionIndex) % contractors.length],
          archived: random() < (0.90 - yearIndex * 0.07),
          volumeGB: 0, lengthKm: 0, areaKm2: 0, velocityFiles: 0, horizonFiles: 0,
          faultFiles: 0, polygonFiles: 0, wells: 0, shots: [0, 0, 0, 0],
          surveys: [0, 0, 0], maps: [0, 0, 0, 0], matrix: [],
        });
      }
    });
    const scale = region.count / regions[0].count;
    const assign = (total: number, apply: (r: StatRecord, value: number) => void, eligible = (_: StatRecord) => true) => {
      const amounts = distribute(Math.round(total * scale), group.map(row => eligible(row) ? 1 + random() * 7 : 0));
      group.forEach((row, i) => apply(row, amounts[i]));
    };
    if (isSeismic) {
      assign(7500, (r, n) => { r.lengthKm = n; }, r => r.dimension === '二维');
      assign(250000, (r, n) => { r.areaKm2 = n; }, r =>
        r.dimension === '三维' || r.dimension === '四维' || r.dimension === '二维+三维');
    }
    if (section === '采集') {
      const shotTotals = distribute(7478652, [8250000, 2335521, 255585, 58224885]);
      shotTotals.forEach((total, index) => assign(total, (r, n) => { r.shots[index] = n; }));
      distribute(15000, [5646, 3131, 586]).forEach((total, index) => assign(total, (r, n) => { r.surveys[index] = n; }));
    }
    if (section === '处理') assign(15000, (r, n) => { r.velocityFiles = n; });
    if (section === '解释') {
      // Apportion existing line work to mixed surveys within the same year and visibility.
      for (const year of years) {
        const annual = group.filter(row => row.year === year);
        const lineProjects = annual.filter(row => row.dimension === '二维');
        const mixedProjects = annual.filter(row => row.dimension === '二维+三维');
        mixedProjects.forEach((mixed, index) => {
          const eligible = lineProjects.filter(line => line.archived === mixed.archived);
          if (!eligible.length) return;
          const line = eligible[index % eligible.length];
          mixed.lengthKm = Math.floor(line.lengthKm / 2);
          line.lengthKm -= mixed.lengthKm;
        });
      }
      assign(15000, (r, n) => { r.horizonFiles = n; });
      assign(6250, (r, n) => { r.faultFiles = n; });
      assign(2840, (r, n) => { r.polygonFiles = n; });
      assign(4220, (r, n) => { r.wells = n; });
      [4640, 3780, 2730, 1580].forEach((total, index) => assign(total, (r, n) => { r.maps[index] = n; }));
    }
    rows.push(...group);
  });
  const capacity = distribute(region.gb, rows.map(r => (r.dimension && r.dimension !== '二维' ? 3 : 1) * (1 + random() * 5)));
  const reportRandom = makeRandom(20251205 + regionIndex);
  rows.forEach((r, i) => {
    r.volumeGB = capacity[i];
    const cell = (draw: () => number): MatrixCell => {
      const coverage = draw();
      if (coverage < 0.18) return null;
      if (coverage < 0.31) return { files: 0, sizeGB: 0 };
      return { files: 1 + Math.floor(draw() * 200), sizeGB: Math.max(0.1, Math.round(r.volumeGB * draw() * 1.2) / 10) };
    };
    r.matrix = originalMatrixFields.map(() => cell(random));
    for (const field of matrixFieldsBySection[r.section]) {
      if (field.sourceIndex >= originalMatrixFields.length) r.matrix[field.sourceIndex] = cell(reportRandom);
    }
  });
  return rows;
}

export const records = regions.flatMap(makeRecords);
