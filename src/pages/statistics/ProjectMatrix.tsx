import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Download, FileDown, FolderOpen } from 'lucide-react';
import { TablePagination } from '../../components/TablePagination';
import { useTranslation } from '../../i18n';
import { matrixFieldsBySection } from './data';
import type { Section, StatRecord } from './data';
import './ProjectMatrix.css';

const fieldNamesEn: Record<string, string> = {
  '井坐标和井轨迹': 'Well coordinates and trajectories',
  '测井数据': 'Well logs',
  '时深关系': 'Time–depth relationship',
  '地质分层': 'Geological horizons',
  '测井岩性和油气水解释结论': 'Log-based lithology and fluid interpretations',
  '岩芯': 'Cores',
  '测井沉积微相解释结论': 'Log-based sedimentary microfacies',
  '试油成果': 'Well test results',
};

type CellData = StatRecord['matrix'][number];
type Status = 'entered' | 'optional' | 'missing';
const statusLabels = {
  entered: ['已录入', 'Entered'],
  optional: ['无需录入', 'Not required'],
  missing: ['缺失', 'Missing'],
};
function statusOf(value: CellData): Status {
  if (value === null) return 'optional';
  return value.files > 0 ? 'entered' : 'missing';
}

interface ActiveCell {
  rowId: string;
  column: number;
  anchor: HTMLButtonElement;
}

export default function ProjectMatrix({ rows, section, title }: { rows: StatRecord[]; section: Section; title: string }) {
  const { locale, t } = useTranslation();
  const en = locale === 'en';
  const label = (zh: string, english: string) => en ? english : zh;
  const visibleFields = matrixFieldsBySection[section];
  const fields = visibleFields.map(({ name, group }) => {
    const field = en ? fieldNamesEn[name] ?? t(name) : name;
    return group ? t(group) + (en ? ' – ' : '：') + field : field;
  });
  const [pageSize, setPageSize] = useState(50);
  const [page, setPage] = useState(1);
  const [focusedCell, setFocusedCell] = useState({ row: 0, column: 0 });
  const [active, setActive] = useState<ActiveCell | null>(null);
  const [exportError, setExportError] = useState(false);
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollbarRef = useRef<HTMLDivElement>(null);
  const hasRows = rows.length > 0;
  const headingId = useId(), tooltipId = useId();
  const currentPage = Math.min(page, Math.max(1, Math.ceil(rows.length / pageSize)));
  const offset = (currentPage - 1) * pageSize;
  const pageRows = rows.slice(offset, offset + pageSize);
  const activeRow = active && pageRows.find(row => row.id === active.rowId);
  const activeValue = activeRow && active ? activeRow.matrix[visibleFields[active.column].sourceIndex] : null;
  const anchorRect = activeRow && active?.anchor.isConnected ? active.anchor.getBoundingClientRect() : null;
  const shown = Boolean(active && anchorRect);
  const count = (n: number) => n.toLocaleString(en ? 'en-US' : 'zh-CN', { maximumFractionDigits: 2 });
  const stateText = (cell: CellData) => statusLabels[statusOf(cell)][en ? 1 : 0];
  const archiveLabel = (row: StatRecord) => row.archived ? label('已归档', 'Archived') : label('未归档', 'Unarchived');
  const cancelDismiss = () => { clearTimeout(dismissTimer.current); };
  const dismissSoon = () => {
    cancelDismiss();
    dismissTimer.current = setTimeout(() => setActive(null), 120);
  };
  const openCell = (anchor: HTMLButtonElement, rowId: string, column: number) => {
    cancelDismiss();
    setActive({ anchor, rowId, column });
  };

  useLayoutEffect(() => {
    const viewport = scrollRef.current;
    const bar = scrollbarRef.current;
    const strip = bar?.parentElement;
    const table = viewport?.querySelector('table');
    if (!viewport || !bar || !strip || !table) return;

    const measure = () => {
      const overflow = viewport.scrollWidth - viewport.clientWidth;
      const nativeHeight = viewport.offsetHeight - viewport.clientHeight - viewport.clientTop;
      const stripHeight = Math.max(11, nativeHeight);
      strip.hidden = overflow <= 0;
      strip.style.setProperty('--matrix-track-height', `${stripHeight}px`);
      strip.style.setProperty('--matrix-overflow', `${overflow}px`);
      strip.style.paddingRight = `${viewport.offsetWidth - viewport.clientWidth}px`;
      // Overlay scrollbars occupy no layout space. Reserve room for the last row there too.
      viewport.style.paddingBottom = overflow > 0 ? `${stripHeight - nativeHeight}px` : '';
      bar.scrollLeft = viewport.scrollLeft;
    };
    let syncedLeft = viewport.scrollLeft;
    const sync = (source: HTMLElement, target: HTMLElement) => {
      if (source.scrollLeft === syncedLeft) return;
      syncedLeft = source.scrollLeft;
      target.scrollLeft = syncedLeft;
    };
    const fromTable = () => sync(viewport, bar);
    const fromBar = () => sync(bar, viewport);
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(viewport);
    observer?.observe(table);
    window.addEventListener('resize', measure);
    viewport.addEventListener('scroll', fromTable);
    bar.addEventListener('scroll', fromBar);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      viewport.removeEventListener('scroll', fromTable);
      bar.removeEventListener('scroll', fromBar);
    };
  }, [hasRows, section]);

  // A new filtered result starts at its first project; in-place rerenders keep the page.
  useEffect(() => { setPage(1); setExportError(false); }, [rows]);
  useEffect(() => {
    setActive(null);
    setFocusedCell({ row: 0, column: 0 });
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
      scrollRef.current.scrollLeft = 0;
    }
  }, [currentPage, pageSize, rows]);
  useEffect(() => {
    const close = () => setActive(null);
    const escape = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') close(); };
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    document.addEventListener('keydown', escape);
    return () => {
      clearTimeout(dismissTimer.current);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
      document.removeEventListener('keydown', escape);
    };
  }, []);

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, row: number, column: number) {
    const next = { row, column };
    switch (event.key) {
      case 'ArrowLeft': next.column--; break;
      case 'ArrowRight': next.column++; break;
      case 'ArrowUp': next.row--; break;
      case 'ArrowDown': next.row++; break;
      case 'Home': next.column = 0; break;
      case 'End': next.column = fields.length - 1; break;
      default: return;
    }
    event.preventDefault();
    next.column = Math.max(0, Math.min(fields.length - 1, next.column));
    next.row = Math.max(0, Math.min(pageRows.length - 1, next.row));
    scrollRef.current?.querySelector<HTMLButtonElement>(`[data-matrix-cell="${next.row}-${next.column}"]`)?.focus();
  }

  async function exportWorkbook(project?: StatRecord) {
    try {
      const { utils, writeFile } = await import('xlsx');
      const book = utils.book_new();
      let filename = title;
      if (project) {
        const reportTitle = label('数据治理报告', 'Data governance report');
        const details = visibleFields.map(({ sourceIndex }, i) => {
          const cell = project.matrix[sourceIndex];
          return [fields[i], stateText(cell), cell?.files ?? 0, cell?.sizeGB ?? 0];
        });
        const sheet = utils.aoa_to_sheet([
          [reportTitle], [label('项目', 'Project'), project.name],
          [label('归档状态', 'Archive status'), archiveLabel(project)], [],
          [label('资料项', 'Data item'), label('录入状态', 'Entry status'),
            label('文件数量', 'File count'), label('容量（GB）', 'Size (GB)')],
          ...details,
        ]);
        sheet['!merges'] = [utils.decode_range('A1:D1'), utils.decode_range('B2:D2')];
        sheet['!cols'] = [52, 24, 16, 18].map(wch => ({ wch }));
        utils.book_append_sheet(book, sheet, reportTitle);
        const projectName = project.name.replace(/[\\/:*?"<>|]/g, '_').slice(0, 80);
        filename = projectName + '-' + reportTitle;
      } else {
        const headings = [label('序号', 'No.'), label('项目', 'Project'), ...fields, label('归档状态', 'Archive status')];
        const data = rows.map((row, i) => [
          i + 1, row.name,
          ...visibleFields.map(({ sourceIndex }) => {
            const cell = row.matrix[sourceIndex];
            if (!cell || !cell.files) return stateText(cell);
            const files = en ? `${cell.files} ${cell.files === 1 ? 'file' : 'files'}` : `${cell.files} 个文件`;
            return [stateText(cell), files, `${count(cell.sizeGB)} GB`].join(en ? ', ' : '，');
          }),
          archiveLabel(row),
        ]);
        const sheet = utils.aoa_to_sheet([headings, ...data]);
        sheet['!autofilter'] = { ref: sheet['!ref']! };
        sheet['!cols'] = [7, 66, ...fields.map(() => 38), 16].map(wch => ({ wch }));
        utils.book_append_sheet(book, sheet, title);
      }
      writeFile(book, filename + '.xlsx');
      setExportError(false);
    } catch {
      setExportError(true);
    }
  }

  return <section className="project-matrix" aria-labelledby={headingId}>
    <header className="project-matrix-head">
      <h2 id={headingId}>{title}</h2>
      <div className="project-matrix-legend" aria-label={label('录入状态图例', 'Data entry legend')}>
        {(Object.keys(statusLabels) as Status[]).map(status =>
          <span key={status}><i className={`project-matrix-symbol ${status}`} aria-hidden="true"/>{statusLabels[status][en ? 1 : 0]}</span>
        )}
      </div>
      <button className="button project-matrix-export" type="button" disabled={!rows.length} onClick={() => exportWorkbook()}>
        <Download size={15} aria-hidden="true"/>{label('导出 Excel', 'Export Excel')}
      </button>
    </header>
    {exportError && <p role="alert" className="project-matrix-error">{label('导出失败，请重试。', 'Export failed. Please try again.')}</p>}
    {rows.length === 0 ? <div className="project-matrix-empty">
      <FolderOpen size={24} aria-hidden="true"/>{label('当前筛选条件下暂无勘探项目', 'No exploration projects match these filters.')}
    </div> : <>
      <div ref={scrollRef} className="project-matrix-scroll">
        <table aria-labelledby={headingId} style={{ minWidth:
          `calc(var(--matrix-number) + var(--matrix-name) + ${fields.length} * var(--matrix-field) + var(--matrix-archive) + var(--matrix-actions))` }}>
          <colgroup><col className="project-matrix-number"/><col className="project-matrix-name"/>
            {visibleFields.map(({ sourceIndex }) => <col key={sourceIndex}/>)}<col className="project-matrix-archive"/><col className="project-matrix-actions"/>
          </colgroup>
          <thead><tr>
            <th scope="col">{label('序号', 'No.')}</th><th scope="col">{label('项目', 'Project')}</th>
            {fields.map((field, i) => <th scope="col" key={visibleFields[i].sourceIndex}>{field}</th>)}
            <th scope="col">{label('归档状态', 'Archive status')}</th><th scope="col">{label('操作', 'Actions')}</th>
          </tr></thead>
          <tbody>{pageRows.map((row, rowIndex) => <tr key={row.id}>
            <td>{offset + rowIndex + 1}</td><th scope="row">{row.name}</th>
            {visibleFields.map(({ sourceIndex }, column) => {
              const cell = row.matrix[sourceIndex];
              return <td key={sourceIndex}>
                <button type="button" data-matrix-cell={`${rowIndex}-${column}`}
                  aria-label={[row.name, fields[column], stateText(cell)].join(en ? ', ' : '，')}
                  aria-describedby={shown && active?.rowId === row.id && active.column === column ? tooltipId : undefined}
                  tabIndex={focusedCell.row === rowIndex && focusedCell.column === column ? 0 : -1}
                  onKeyDown={event => moveFocus(event, rowIndex, column)}
                  onFocus={event => { setFocusedCell({ row: rowIndex, column }); openCell(event.currentTarget, row.id, column); }}
                  onBlur={dismissSoon} onMouseEnter={event => openCell(event.currentTarget, row.id, column)}
                  onMouseLeave={dismissSoon} onClick={event => openCell(event.currentTarget, row.id, column)}>
                  <i className={`project-matrix-symbol ${statusOf(cell)}`} aria-hidden="true"/>
                </button>
              </td>;
            })}
            <td><span className={row.archived ? 'project-matrix-archived' : 'project-matrix-unarchived'}>{archiveLabel(row)}</span></td>
            <td>
              <button type="button" className="project-matrix-report" onClick={() => exportWorkbook(row)}
                title={label('导出报告', 'Export report')}
                aria-label={en ? `Export report for ${row.name}` : `导出报告，${row.name}`}>
                <FileDown size={16} aria-hidden="true"/>
              </button>
            </td>
          </tr>)}</tbody>
        </table>
      </div>
      <div className="project-matrix-scrollbar-strip" hidden>
        <div ref={scrollbarRef} className="project-matrix-scrollbar" aria-hidden="true" tabIndex={-1}><div /></div>
      </div>
      <TablePagination label={title} total={rows.length} page={currentPage}
        pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize}/>
    </>}
    {active && anchorRect && createPortal(<div role="tooltip" id={tooltipId} className="project-matrix-tooltip"
      onMouseEnter={cancelDismiss} onMouseLeave={dismissSoon}
      style={{ left: Math.max(8, Math.min(window.innerWidth - 208, anchorRect.left + anchorRect.width / 2 - 100)),
        ...(anchorRect.top >= 125 ? { bottom: window.innerHeight - anchorRect.top + 4 } : { top: anchorRect.bottom + 4 }) }}>
      <strong>{fields[active.column]}</strong>
      {activeValue && activeValue.files > 0 ? <dl>
        <dt>{label('大小', 'Size')}</dt><dd>{count(activeValue.sizeGB)} GB</dd>
        <dt>{label('文件', 'Files')}</dt><dd>{count(activeValue.files)}{en ? '' : ' 个'}</dd>
      </dl> : <span>{stateText(activeValue)}</span>}
    </div>, document.body)}
  </section>;
}
