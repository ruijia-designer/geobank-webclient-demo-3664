import { SingleSelect } from '../components/SingleSelect';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ChevronDown, ChevronRight, ClipboardList, CloudUpload, FileText, Folder, FolderOpen, Import, Layers, Map as MapIcon, Maximize, Minimize, Download, Pencil, RefreshCw, Search, createLucideIcon, FolderUp, FileUp, Upload, X } from 'lucide-react';
import type { AppApi, Project } from '../types';
import { canRead, projectOptions, resolveProject } from '../services/demo';
import { Modal } from '../components/Modal';
import { ProjectArchiveControl } from '../components/ProjectArchiveControl';
import { ProjectUploadDialog } from '../components/ProjectUploadDialog';
import type { ProjectUploadEntry } from '../components/ProjectUploadDialog';
import { ResultFileTable } from '../components/ResultFileTable';
import { ResultFilePreview } from '../components/ResultFilePreview';
import { ResultTabs } from '../components/ResultTabs';
import { rememberResultFileSource, forgetResultFileSource } from '../services/resultPreview';
import { RelatedProjects } from '../components/RelatedProjects';
import { ResultsAccessEmptyState } from '../components/ResultsAccessEmptyState';
import { MapView } from '../components/MapView';
import { RESULT_DIRECTORIES, REMOTE_FILES, INITIAL_RESULT_FILES, getResultDirectories, getResultSummary, getDownloadSummary, resultFileBytes, bytesLabel, initialResultInfo, resultFilesCache, resultInfoCache, saveProjectInfo, saveDirectoryFiles, appendUploadedFiles, removeFiles } from '../services/results';
import type { ResultFile, ResultInfo, ResultDirectory } from '../services/results';
import {projectTypeColor,projectTypeLabel} from '../services/projectClassification';
import { useResultColumns } from '../hooks/useResultColumns';
import {useTranslation} from '../i18n';
import './ResultsPage.css';

// Match the 3–21 bounds and corner radius of the adjacent Maximize and Minimize icons.
const ResultsSplitIcon = createLucideIcon('ResultsSplit', [
    ['path', { d: 'M8 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3', key: 'left' }],
    ['path', { d: 'M16 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3', key: 'right' }],
    ['path', { d: 'M12 3v18', key: 'divider' }],
]);

type Dialog = 'project-upload' | 'import' | 'local' | 'remote' | 'delete' | 'fields' | null;
const tabs = [{ id: 'overview', label: '成果概览', Icon: FileText }, { id: 'gis', label: '综合成图', Icon: MapIcon }, { id: 'doc', label: '设计文档.doc', Icon: FileText }, { id: 'las', label: 'B1-1.las', Icon: FileText }, { id: 'report', label: '设计文档.doc', Icon: FileText }];
const fileTabId = (projectId: string, fileId: string) => `file:${JSON.stringify([projectId, fileId])}`;
const infoLabels: [
    string,
    string
][] = [['name', '项目名称'], ['basin', '地区'], ['areaName', '工区'], ['location', '位置'], ['depression', '坳陷'], ['concavity', '凹陷'], ['year', '年度'], ['area', '大小(km² / km)'], ['client', '甲方'], ['contractor', '承包商'], ['start', '起始日期'], ['end', '结束日期']];
const seismicFields:[string,string][]=[['seismicName','数据名'],['seismicDomain','数据域类型'],['seismicDimension','地震数据维度'],['seismicSize','数据大小(GB)'],['seismicSample','线道间隔/采样率(ms)']];
const sgyFields:[string,string][]=[['iline','iline'],['xline','xline'],['xloc','xloc'],['istep','istep'],['xstep','xstep'],['yloc','yloc']];
const geologyFields:[string,string][]=[['normalFault','正断层'],['reverseFault','逆断层'],['strikeSlip','走滑断层'],['buriedHill','潜山'],['channel','河道'],['cave','溶洞'],['slope','坡体'],['saltDome','盐丘'],['intrusive','侵入体'],['unconformity','不整合面']];
const structureFields:[string,string][]=[['layerCount','层位(个)'],['faultCount','断层(条)']];
const wellFields:[string,string][]=[['wellCount','井数'],['curveCount','测井曲线'],['hasTimeDepth','是否有时深关系']];
const selectFields:Record<string,string[]>={areaName:['大安区块','川南低陡褶带南缘太阳工区'],depression:['东部坳陷','北部坳陷'],concavity:['田东凹陷','福山凹陷'],client:['浙江油田','胜利油田'],contractor:['北京市海天吉佳科技公司','东方地球物理公司西南物探分公司'],seismicDomain:['时间域','深度域'],seismicDimension:['二维','三维','二维+三维','四维']};
const numericFields=new Set(['area','seismicSize','seismicSample','layerCount','faultCount','wellCount','curveCount',...sgyFields.map(([key])=>key)]);
const integerFields=new Set(['layerCount','faultCount','wellCount','curveCount']);
function value(v?:string) { return v || '—'; }
type InfoErrors = Record<string, string>;
const projectInfoFields: [string, string][] = [...infoLabels, ...seismicFields, ...sgyFields, ...geologyFields, ...structureFields, ...wellFields, ['note', '备注']];
const infoFieldOrder = projectInfoFields.map(([key]) => key);
function infoChoices(key: string): string[] | undefined {
    return selectFields[key] || (geologyFields.some(([name]) => name === key) || key === 'hasTimeDepth' ? ['有', '无'] : undefined);
}
function validateInfo(data: ResultInfo): InfoErrors {
    const errors: InfoErrors = {};
    if (!data.name.trim()) errors.name = '请输入项目名称';
    if (data.start && data.end && data.start > data.end) errors.end = '结束日期不能早于起始日期';
    for (const key of numericFields) {
        if (data[key] === '' || data[key] === undefined) continue;
        const number = Number(data[key]);
        if (!Number.isFinite(number) || number < 0) errors[key] = '请输入非负数';
        else if (integerFields.has(key) && !Number.isInteger(number)) errors[key] = '请输入非负整数';
    }
    if (data.year && !/^\d{4}$/.test(data.year)) errors.year = '年度须为四位数字';
    return errors;
}
function InfoTable({data,fields,editing=false,onChange,errors={},className='result-facts'}:{data:Record<string,string>;fields:[string,string][];editing?:boolean;onChange?:(key:string,value:string)=>void;errors?:InfoErrors;className?:string}){
    const {t}=useTranslation();
    const tableId = useId();
    return <div className={className}>{fields.map(([key,label])=>{
        const choices=infoChoices(key);
        const current=data[key]||'', error=errors[key], errorId=`${tableId}-${key}-error`;
        const attributes = { 'aria-label': t(label), 'data-info-field': key, 'aria-invalid': error ? true : undefined, 'aria-describedby': error ? errorId : undefined };
        return <div key={key} className={key==='location'?'span-two project-location':key==='name'||key==='seismicName'?'span-two':''}><dt>{t(label)}</dt><dd>{editing?<>
            {key==='basin'?<input className="read-only-field" aria-label={t(label)} title={t("只读")} readOnly value={value(current)}/>
            :choices?<SingleSelect {...attributes} value={current} onChange={e=>onChange?.(key,e.target.value)}><option value="">{t("请选择")}</option>{[...new Set([...choices,...(current?[current]:[])])].map(option=><option key={option} value={option}>{['seismicDomain','seismicDimension','hasTimeDepth'].includes(key)||geologyFields.some(([name])=>name===key)?t(option):option}</option>)}</SingleSelect>
            :<input {...attributes} value={current} placeholder={t("请输入")} type={key==='start'||key==='end'?'date':numericFields.has(key)||key==='year'?'number':'text'} min={numericFields.has(key)?0:undefined} step={integerFields.has(key)?1:'any'} onChange={e=>onChange?.(key,e.target.value)}/>}
            {error&&<span id={errorId} className="field-error" role="alert">{t(error)}</span>}
        </>:['seismicDomain','seismicDimension','hasTimeDepth'].includes(key)||geologyFields.some(([name])=>name===key)?t(value(current)):value(current)}</dd></div>;
    })}</div>;
}
function Information({info,onEdit,onImport,editing,dirty,onChange,onSave,onCancel,errors}:{info:ResultInfo;onEdit:()=>void;onImport:()=>void;editing:boolean;dirty:boolean;onChange:(key:string,value:string)=>void;onSave:()=>void;onCancel:()=>void;errors:InfoErrors}){
    const {t}=useTranslation();
    const table=(fields:[string,string][],className?:string)=><InfoTable data={info} fields={fields} editing={editing} onChange={onChange} errors={errors} className={className}/>;
    return <><header className="information-heading"><h1>{t(editing?'编辑项目信息':'项目信息')}</h1>{!editing&&<div className="information-heading-actions"><button className="button small project-info-import" onClick={onImport}><Import size={16}/>{t("导入")}</button><button className="button small" onClick={onEdit}><Pencil size={16}/>{t("编辑")}</button></div>}</header><section className="card information-card"><h2><ClipboardList size={20}/>{t("基本信息")}</h2>{table(infoLabels)}</section><section className="card information-card"><h2><ClipboardList size={20}/>{t("地震数据信息")}</h2>{table(seismicFields)}</section><section className="card information-card"><h2><ClipboardList size={20}/>{t("SGY道头信息")}</h2>{table(sgyFields,'result-sgy')}</section><section className="card information-card"><h2><ClipboardList size={20}/>{t("地质体类型")}</h2>{table(geologyFields,'result-geology')}</section><div className="information-pair"><section className="card information-card"><h2><ClipboardList size={20}/>{t("构造成果数据")}</h2>{table(structureFields)}</section><section className="card information-card"><h2><ClipboardList size={20}/>{t("测井数据")}</h2>{table(wellFields)}</section></div><section className="card information-card"><h2><ClipboardList size={20}/>{t("备注")}</h2>{editing?<textarea className="project-note-editor" aria-label={t("备注")} value={info.note} onChange={e=>onChange('note',e.target.value)}/>:<p className="project-note">{value(info.note)}</p>}</section>{editing&&<footer className="information-edit-actions"><span role="status">{t(dirty?"有未保存的修改":"尚未修改")}</span><div><button className="button" onClick={onCancel}>{t("取消")}</button><button className="button primary" onClick={onSave}>{t("保存")}</button></div></footer>}</>;
}
function OverviewContent({api,info,project,files,directories,onDirectory}:{api:AppApi;info:ResultInfo;project:Project;files:ResultFile[];directories:ResultDirectory[];onDirectory:(name:string)=>void}){
    const {t}=useTranslation();
    const summary=getResultSummary(directories,files,project.id.startsWith('created-'));
    const downloads=getDownloadSummary(project.id);
    const recordedEntries=summary.entries.filter(entry=>entry.count>0);
    const recent=[...summary.files].sort((a,b)=>b.uploaded.localeCompare(a.uploaded)).slice(0,4);
    return <div className="result-overview"><header className="result-overview-heading"><h2>{t("成果概览")}</h2><ProjectArchiveControl key={project.id} api={api} project={project} fileCount={summary.files.length} totalBytes={summary.totalBytes}/></header><div className="card overview-summary"><div><span>{t("位置")}</span><strong>{value(info.location)}</strong></div><div><span>{t("大小(km² / km)")}</span><strong>{value(info.area)}</strong></div><div className="overview-summary-total"><span>{t("资产总量")}</span><strong>{summary.files.length} {t('项')} / {bytesLabel(summary.totalBytes)}</strong></div><div className="overview-summary-period"><span>{t("项目周期")}</span><strong>{info.start?info.start+' '+t('至')+' '+value(info.end):'—'}</strong></div></div>
    <h3><ClipboardList size={20}/>{t("资产详情")}</h3><div className="result-assets">{directories.filter(group=>group.name!=='基本信息').map(group=>{const groupFiles=summary.files.filter(file=>group.items.includes(file.directory));return <button key={group.name} className="card" onClick={()=>onDirectory(groupFiles[0]?.directory||group.items[0])}><span>{t(group.name)}<ChevronRight size={14} aria-hidden="true"/></span><strong>{groupFiles.length} {t('项')} / {bytesLabel(groupFiles.reduce((total,file)=>total+resultFileBytes(file),0))}</strong></button>;})}</div>
    <h3><ClipboardList size={20}/>{t("成果完整度")}</h3><section className="card result-completeness"><div className="completion-heading"><strong>{summary.percent}%</strong><div className="completion-status-legend"><span><i className="status-dot ready" aria-hidden="true"/>{t('已录入')} {summary.ready}</span><span><i className="status-dot pending" aria-hidden="true"/>{t('未录入')} {summary.pending}</span><span><i className="status-dot neutral" aria-hidden="true"/>{t('无需录入')} {summary.neutral}</span></div></div><progress aria-label={t("成果完整度")} value={summary.percent} max={100}/><div className="table-wrap completion-table-wrap"><table className="completion-table" aria-label={t("成果完整度明细")}><thead><tr>{['名称','数量','大小','备注'].map(label=><th key={label}>{t(label)}</th>)}</tr></thead><tbody>{recordedEntries.map(entry=><tr key={entry.name}><td><button className="completion-directory-link" onClick={()=>onDirectory(entry.name)}>{t(entry.name)}</button></td><td>{entry.count}</td><td>{bytesLabel(entry.totalBytes)}</td><td>{entry.note||'—'}</td></tr>)}{!recordedEntries.length&&<tr><td colSpan={4} className="completion-empty">{t('暂无已录入成果')}</td></tr>}</tbody></table></div></section>
    <h3><RefreshCw size={18}/>{t("最近上传")}</h3>{!recent.length?<div className="empty-state">{t("暂无上传记录")}</div>:<div className="recent-files recent-uploads">{recent.map(file=><div key={file.id}><FileText size={22}/><span><strong>{file.name}</strong><small>{file.user}　{file.uploaded}</small></span><b>{file.size}</b></div>)}</div>}
    <h3><Download size={18}/>{t("最近下载")}</h3><section className="card result-downloads"><div className="download-summary"><span>{t("下载次数")}<strong>{downloads.count}</strong></span><span>{t("下载总量")}<strong>{bytesLabel(downloads.totalBytes)}</strong></span><span>{t("下载人数")}<strong>{downloads.users}</strong></span></div>{!downloads.records.length?<div className="empty-state">{t("暂无下载记录")}</div>:<div className="recent-files">{downloads.records.map(record=><div key={record.id}><Download size={20}/><span><strong>{record.fileName}</strong><small>{record.user}　{record.time}</small></span><b>{bytesLabel(record.bytes)}</b></div>)}</div>}</section></div>;
}
function ProjectTypeBadge({project}: {project: Project}) {
    const {t} = useTranslation();
    return <span className="project-type-label" style={{background:projectTypeColor(project)}}>{t(projectTypeLabel(project))}</span>;
}

export default function ResultsPage({api,previewNoAccess=false}:{api:AppApi;previewNoAccess?:boolean}) {
    if (!projectOptions(api.state).some(project=>canRead(project,api.state.role))) return <ResultsAccessEmptyState/>;
    return <ResultsWorkspace api={api} previewNoAccess={import.meta.env.DEV&&previewNoAccess}/>;
}
function ResultsWorkspace({api,previewNoAccess}:{api:AppApi;previewNoAccess:boolean}) {
    const {t, locale}=useTranslation();
    const { state, setState } = api;
    const project = resolveProject(state) || projectOptions(state)[0];
    const id = project?.id || 'current';
    const blank = id.startsWith('created-');
    const directories=project?getResultDirectories(project):RESULT_DIRECTORIES;
    const [info, setInfo] = useState<ResultInfo>(project ? {...initialResultInfo(project),...resultInfoCache[id]} : initialResultInfo({ id: '', name: '', basin: '', area: '', year: '', type: '', readable: false, archived: false, point: [0, 0] }));
    const requestedDirectory = state.route.section === 'wells' ? '测井数据' : state.route.section;
    const [directory, setDirectory] = useState(requestedDirectory && directories.some(group => group.items.includes(requestedDirectory)) ? requestedDirectory : '项目信息');
    const layoutMode = state.rightMaximized ? 'right' : state.informationMaximized ? 'information' : 'split';
    const columns = useResultColumns(layoutMode, layoutMode !== 'right');
    const [collapsedGroups, setCollapsedGroups] = useState<string[]>([]);
    const directoryId = useId();
    const [selectorOpen, setSelectorOpen] = useState(false);
    const [projectQuery, setProjectQuery] = useState('');
    const [closedTabs, setClosedTabs] = useState<string[]>([]);
    const [fileTabs, setFileTabs] = useState<{projectId:string;fileIds:string[]}>({projectId:id,fileIds:[]});
    const previewPanelId = useId();
    const [dialog, setDialog] = useState<Dialog>(null);
    const [draft, setDraft] = useState(info);
    const [editing,setEditing]=useState(false);
    const dirty = editing && [...new Set([...Object.keys(info), ...Object.keys(draft)])].some(key => (draft[key] || '') !== (info[key] || ''));
    const dirtyRef = useRef(dirty);
    dirtyRef.current = dirty;
    const [pendingChange, setPendingChange] = useState<(() => void) | null>(null);
    useEffect(() => {
        if (!dirty) return;
        const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
        window.addEventListener('beforeunload', beforeUnload);
        return () => window.removeEventListener('beforeunload', beforeUnload);
    }, [dirty]);
    useEffect(() => {
        if (!dirty || !api.registerNavigationGuard) return;
        return api.registerNavigationGuard(proceed => {
            if (dirtyRef.current) setPendingChange(() => proceed);
            else proceed();
        });
    }, [dirty, api.registerNavigationGuard]);
    const visibleLayoutBeforeHide=useRef(false);
    const [formError, setFormError] = useState('');
    const [importing, setImporting] = useState(false);
    const importVersion = useRef(0);
    useLayoutEffect(() => {
        setImporting(false);
        // An import that finishes after closing, switching projects or changing roles must not save.
        return () => { importVersion.current += 1; };
    }, [dialog, id, state.role]);
    const [fieldErrors, setFieldErrors] = useState<InfoErrors>({});
    const errorFocus = useRef<string | null>(null);
    const [menuOpen, setMenuOpen] = useState(false);
    const [localFiles, setLocalFiles] = useState<File[]>([]);
    const [remoteSource, setRemoteSource] = useState('');
    const [directoryQuery, setDirectoryQuery] = useState('');
    const [remoteDirectory, setRemoteDirectory] = useState('');
    const [remoteQuery, setRemoteQuery] = useState('');
    const [remoteChosen, setRemoteChosen] = useState<string[]>([]);
    const [remoteExpanded, setRemoteExpanded] = useState(true);
    const [fileRows, setFileRows] = useState<ResultFile[]>(resultFilesCache[id] || (blank ? [] : INITIAL_RESULT_FILES));
    const [selectedFiles, setSelectedFiles] = useState<string[]>([]);
    useEffect(() => { setSelectedFiles([]); }, [id, directory]);
    const [activeFile, setActiveFile] = useState<ResultFile | null>(null);
    const [deleteIds, setDeleteIds] = useState<string[]>([]);
    const [dataPanelCollapsed, setDataPanelCollapsed] = useState(false);
    const [mapZoom, setMapZoom] = useState(1);
    const infoRef = useRef<HTMLElement>(null), rightRef = useRef<HTMLDivElement>(null);
    const uploadButtonRef = useRef<HTMLButtonElement>(null);
    useLayoutEffect(() => {
        const upload = uploadButtonRef.current;
        const heading = infoRef.current?.querySelector('header');
        if (!upload || !heading || previewNoAccess) return;

        const uploadIcon = upload.querySelector('svg');
        // Follow the reference button when translations, pane sizes or view controls change.
        const alignActions = () => {
            const reference = upload.getBoundingClientRect();
            if (!reference.width) return;
            heading.style.setProperty('--results-action-width', reference.width + 'px');
            if (uploadIcon) {
                const contentInset = uploadIcon.getBoundingClientRect().left - reference.left - upload.clientLeft;
                heading.style.setProperty('--results-upload-content-inset', contentInset + 'px');
            }
            heading.style.setProperty('--results-action-end-gap', (heading.getBoundingClientRect().right - reference.right) + 'px');
        };
        alignActions();
        if (typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(alignActions);
        observer.observe(upload);
        observer.observe(upload.parentElement!);
        observer.observe(heading, { box: 'border-box' });
        return () => observer.disconnect();
    }, [directory, layoutMode, id, state.role, previewNoAccess, locale]);
    useLayoutEffect(() => {
        const key = errorFocus.current;
        if (!key) return;
        errorFocus.current = null;
        const field = infoRef.current?.querySelector<HTMLElement>(`[data-info-field="${key}"]`);
        field?.focus({ preventScroll: true });
        field?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }, [fieldErrors]);
    const scrollPositions = useRef({ info: 0, right: 0 });
    const maximizedScrollPositions = useRef<{ info: number | null; right: number | null }>({ info: null, right: null });
    const section = state.route.section;
    useEffect(() => { if (project) {
        setInfo({...initialResultInfo(project),...resultInfoCache[id]});
        setFileRows(resultFilesCache[id] || (blank ? [] : INITIAL_RESULT_FILES));
        setSelectedFiles([]);
        setFileTabs({projectId:id,fileIds:[]});
        setState(previous=>previous.resultTab.startsWith('file:')?{...previous,resultTab:'overview'}:previous);
        setDialog(null);
        setEditing(false);
        setPendingChange(null);
        setFormError('');
        setFieldErrors({});
        errorFocus.current = null;
    } }, [id]);
    useEffect(() => {
        const requested=section==='wells'?'测井数据':section;
        setDirectory(requested&&directories.some(group=>group.items.includes(requested))?requested:'项目信息');
    }, [section,id]);
    useEffect(() => { const click = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest('.result-project-selector'))
        setSelectorOpen(false); if (!(e.target as HTMLElement).closest('.file-upload-dropdown'))
        setMenuOpen(false); }; const key = (e: KeyboardEvent) => { if (e.key === 'Escape') {
        setSelectorOpen(false);
        setMenuOpen(false);
    } }; document.addEventListener('click', click); document.addEventListener('keydown', key); return () => { document.removeEventListener('click', click); document.removeEventListener('keydown', key); }; }, []);
    // Restore synchronously after a layout change: a delayed animation frame could
    // overwrite a scroll the user makes before the next unrelated render (e.g. locale).
    useLayoutEffect(() => {
        if (infoRef.current && layoutMode !== 'right')
            infoRef.current.scrollTop = (layoutMode === 'information' ? maximizedScrollPositions.current.info : null) ?? scrollPositions.current.info;
        if (rightRef.current && layoutMode !== 'information')
            rightRef.current.scrollTop = (layoutMode === 'right' ? maximizedScrollPositions.current.right : null) ?? scrollPositions.current.right;
    }, [layoutMode]);
    useLayoutEffect(() => {
        if (state.resultTab.startsWith('file:') && rightRef.current) rightRef.current.scrollTop = 0;
    }, [state.resultTab]);
    if (!project || !canRead(project, state.role))
        return <div className="results-denied empty-state"><Folder size={44}/><h2>{t("您无浏览此项目数据的权限")}</h2><button className="button primary" onClick={() => api.navigate({ page: 'overview' })}>{t("返回概览")}</button></div>;
    const selectDirectory = (n: string) => { setDirectory(n); setMenuOpen(false); setState(s => ({ ...s, rightMaximized: false, route: { ...s.route, section: n === '测井数据' ? 'wells' : n === '项目信息' ? undefined : n } })); api.navigate({ page: 'results', projectId: id, section: n === '测井数据' ? 'wells' : n === '项目信息' ? undefined : n }); };
    const openDialog = (d: Dialog) => { setDialog(d); setSelectorOpen(false); setMenuOpen(false); setFormError(''); if (d === 'local')
        setLocalFiles([]); if (d === 'remote') {
        setRemoteSource('');
        setRemoteDirectory('');
        setRemoteQuery('');
        setDirectoryQuery('');
        setRemoteChosen([]);
    } };
    const saveInfo = (data: ResultInfo) => { const next = {...data, basin: project.basin}; setInfo(saveProjectInfo(id,next)); setState(s => ({ ...s, projects: [...s.projects.filter(p => p.id !== id), { ...project, name: next.name, basin: next.basin, year: next.year, area: next.area, dimension: next.seismicDimension || undefined }] })); setDialog(null); setEditing(false); };
    const changeInfoField = (key: string, value: string) => {
        const next = { ...draft, [key]: value };
        setDraft(next);
        const errors = validateInfo(next);
        setFieldErrors(previous => Object.fromEntries(Object.keys(previous).filter(field => errors[field]).map(field => [field, errors[field]])));
    };
    const editSave = (beforeNavigation = false) => {
        const errors = validateInfo(draft);
        setFieldErrors(errors);
        if (Object.keys(errors).length) {
            errorFocus.current = infoFieldOrder.find(key => errors[key]) || null;
            return false;
        }
        const commit = () => {
            dirtyRef.current = false;
            saveInfo({ ...draft, name: draft.name.trim() });
            api.notify(t('项目信息已保存'));
        };
        // Navigation/logout may immediately snapshot app state; commit this edit first.
        if (beforeNavigation) flushSync(commit);
        else commit();
        return true;
    };
    const requestChange = (proceed: () => void) => {
        if (dirtyRef.current) setPendingChange(() => proceed);
        else proceed();
    };
    const chooseProject = (next: Project) => {
        setSelectorOpen(false);
        if (!canRead(next, state.role)) { api.deny(); return; }
        if (next.id === id) return;
        requestChange(() => {
            setState(s => ({ ...s, rightMaximized: false, informationMaximized: false }));
            api.navigate({ page: 'results', projectId: next.id });
        });
    };
    const continueChange = (save: boolean) => {
        const proceed = pendingChange;
        setPendingChange(null);
        if (save && !editSave(true)) {
            setDirectory('项目信息');
            setState(s => ({ ...s, rightMaximized: false }));
            if (state.route.section) api.navigate({ page: 'results', projectId: id });
            return;
        }
        if (!save) { setEditing(false); setDraft({ ...info }); setFieldErrors({}); }
        dirtyRef.current = false;
        proceed?.();
    };
    const importFile = async (file?: File) => {
        if (!file) return;
        const version = ++importVersion.current;
        setFormError('');
        setImporting(true);
        try {
            const { readProjectInfoWorkbook } = await import('../services/projectInfoImport');
            const patch = await readProjectInfoWorkbook(file, projectInfoFields, key => {
                const choices = infoChoices(key);
                return choices && [...choices, ...(info[key] ? [info[key]] : [])];
            }, t);
            if (version !== importVersion.current) return;
            const next = { ...info, ...patch };
            const errors = validateInfo(next);
            const field = projectInfoFields.find(([key]) => errors[key]);
            if (field) throw new Error(t('{field}：{reason}', { field: t(field[1]), reason: t(errors[field[0]]) }));
            saveInfo(next);
            api.notify(t('项目信息已导入'));
        } catch (error) {
            if (version === importVersion.current) setFormError(error instanceof Error ? error.message : t('无法读取 Excel 文件，请检查文件格式及是否加密。'));
        } finally {
            if (version === importVersion.current) setImporting(false);
        }
    };
    const directorySummary = getResultSummary(directories, fileRows, blank);
    const directoryEntries = new Map(directorySummary.entries.map(entry => [entry.name, entry]));
    const statusLabels = {ready: t('已录入'), pending: t('未录入'), neutral: t('无需录入')};
    const currentFiles = fileRows.filter(f => f.directory === directory);
    const currentTotalBytes = currentFiles.reduce((total, file) => total + resultFileBytes(file), 0);
    const setFiles = (next: ResultFile[]) => { setFileRows(saveDirectoryFiles(id,next)); };
    const addFiles = (files: ResultFile[]) => { setFiles(appendUploadedFiles(fileRows,files,directory)); setDialog(null); api.notify(t('文件已加入当前成果目录（本地演示）')); };
    const uploadEntries = (entries: ProjectUploadEntry[], wholeProject = false) => {
        if (!entries.length) return;
        // Allocate all IDs in one batch, then retain each file's matched destination.
        const uploaded = appendUploadedFiles([], entries.map(({file,directory:target}) => ({
            id:'', name:file.name, format:file.name.split('.').at(-1)||'', size:bytesLabel(file.size),
            bytes:file.size, uploaded:'', user:'', directory:target,
        })), '').map((file,index) => ({...file,directory:entries[index].directory}));
        uploaded.forEach((file,index) => rememberResultFileSource(id,file.id,entries[index].file));
        setFiles([...fileRows,...uploaded]);
        setDialog(null);
        api.notify(t(wholeProject ? '项目成果已加入对应目录（本地演示）' : '文件已加入当前成果目录（本地演示）'));
    };
    const uploadLocal = () => uploadEntries(localFiles.map(file=>({file,directory,path:file.name})));
    const deleteFiles = () => {
        setFiles(removeFiles(fileRows,deleteIds));
        setSelectedFiles(previous=>previous.filter(fileId=>!deleteIds.includes(fileId)));
        setFileTabs(previous=>({...previous,fileIds:previous.fileIds.filter(fileId=>!deleteIds.includes(fileId))}));
        deleteIds.forEach(fileId=>forgetResultFileSource(id,fileId));
        if (deleteIds.some(fileId=>fileTabId(id,fileId)===state.resultTab)) setState(previous=>({...previous,resultTab:'overview'}));
        setDialog(null);
        api.notify(t('已删除所选文件'));
    };
    const rememberScroll = () => {
        if (layoutMode !== 'right' && infoRef.current)
            (layoutMode === 'information' ? maximizedScrollPositions : scrollPositions).current.info = infoRef.current.scrollTop;
        if (layoutMode !== 'information' && rightRef.current)
            (layoutMode === 'right' ? maximizedScrollPositions : scrollPositions).current.right = rightRef.current.scrollTop;
    };
    const maximize = () => {
        rememberScroll();
        setSelectorOpen(false);
        setState(s => ({ ...s, rightMaximized: !s.rightMaximized, informationMaximized: false }));
    };
    const toggleRight = () => {
        rememberScroll();
        if(layoutMode === 'information'){
            setState(s=>({...s,informationMaximized:false,rightMaximized:visibleLayoutBeforeHide.current}));
        }else{
            visibleLayoutBeforeHide.current=state.rightMaximized;
            setState(s=>({...s,informationMaximized:true,rightMaximized:false}));
        }
    };
    const openFilePreview = (file: ResultFile) => {
        rememberScroll();
        setFileTabs(previous=>({projectId:id,fileIds:[...new Set([...(previous.projectId===id?previous.fileIds:[]),file.id])]}));
        setState(previous=>({...previous,resultTab:fileTabId(id,file.id),informationMaximized:false,rightMaximized:false}));
        setMenuOpen(false);
        setSelectorOpen(false);
    };
    const nextLayout=layoutMode === 'information'?'显示成果视图':'隐藏成果视图';
    const matchingProjects = projectOptions(state).filter(p => canRead(p, state.role) && [p.name, p.basin, p.year].join(' ').toLowerCase().includes(projectQuery.trim().toLowerCase()));
    const previewFiles = fileTabs.projectId===id ? fileTabs.fileIds.flatMap(fileId=>{const file=fileRows.find(row=>row.id===fileId);return file?[file]:[];}) : [];
    const activeTabs = [...tabs.filter(tab=>!closedTabs.includes(tab.id)),...previewFiles.map(file=>({id:fileTabId(id,file.id),label:file.name,Icon:FileText}))];
    const tab = activeTabs.some(item=>item.id===state.resultTab) ? state.resultTab : 'overview';
    const previewFile = previewFiles.find(file=>fileTabId(id,file.id)===tab);
    const closeTab = (tabId: string) => {
        const file = previewFiles.find(file=>fileTabId(id,file.id)===tabId);
        if (file) setFileTabs(previous=>({...previous,fileIds:previous.fileIds.filter(fileId=>fileId!==file.id)}));
        else setClosedTabs(previous=>[...previous,tabId]);
        if (tab===tabId) {
            const previousTab = activeTabs[Math.max(0,activeTabs.findIndex(item=>item.id===tabId)-1)].id;
            setState(previous=>({...previous,resultTab:previousTab}));
        }
    };
    const directoryPath = t(directories.find(g => g.items.includes(directory))?.name||'') + ' / ' + t(directory);
    const visibleRemote = remoteSource && remoteDirectory ? REMOTE_FILES.filter(f => f.name.toLowerCase().includes(remoteQuery.toLowerCase())) : [];
    return <><div ref={columns.containerRef} hidden={previewNoAccess} style={columns.style} className={'results-layout layout-' + layoutMode + (columns.resizing ? ' is-resizing' : '')}>
        <div className={'results-toolbar' + (layoutMode === 'information' ? ' information-maximized' : layoutMode === 'right' ? ' right-maximized' : '')}>
            <div className="result-project-tools" style={{display: layoutMode === 'right' ? 'none' : undefined}}><div className="result-project-selector"><button className="project-trigger" title={project.name} aria-haspopup="listbox" aria-expanded={selectorOpen} onClick={() => setSelectorOpen(!selectorOpen)}><Search size={19} aria-hidden="true"/><ProjectTypeBadge project={project}/><span className="project-trigger-name">{project.name}</span><ChevronDown size={16} aria-hidden="true"/></button>{selectorOpen && <div className="result-project-options"><label><Search size={17}/><input autoFocus aria-label={t("筛选项目")} value={projectQuery} onChange={e => setProjectQuery(e.target.value)} placeholder={t("搜索项目名称、地区或年度…")}/></label><div role="listbox" aria-label={t("项目")}>{matchingProjects.map(p => <button role="option" aria-selected={p.id === id} key={p.id} onClick={() => chooseProject(p)}><strong>{p.name}</strong><small><ProjectTypeBadge project={p}/><span>{p.year}　{p.basin}</span><span>{p.area||'—'} km²</span></small></button>)}</div>{!matchingProjects.length&&<div className="project-picker-empty" role="status"><p>{t('未找到匹配项目')}</p><button className="button small" onClick={e=>{e.stopPropagation();setProjectQuery('');}}>{t('清空搜索')}</button></div>}</div>}</div>{!state.rightMaximized && <button ref={uploadButtonRef} className="button primary result-upload-primary" onClick={() => openDialog('project-upload')}><FolderUp size={18}/>{t("一键上传")}</button>}</div>
            <div className="result-tabbar"><div className="result-tabs-host" style={{display:layoutMode==='information'?'none':undefined}}><ResultTabs
                items={activeTabs.map(item=>({...item,label:['overview','gis'].includes(item.id)?t(item.label):item.label,closable:!['overview','gis'].includes(item.id)}))}
                activeId={tab} panelId={previewPanelId} onSelect={tabId=>setState(previous=>({...previous,resultTab:tabId}))} onClose={closeTab}/></div><div className="result-view-actions">{layoutMode !== 'information'&&<button className="icon-button" title={t(state.rightMaximized ? '还原' : '最大化当前右侧栏目')} aria-label={t(state.rightMaximized ? '还原' : '最大化当前右侧栏目')} onClick={maximize}>{state.rightMaximized?<Minimize size={19}/>:<Maximize size={19}/>}</button>}<button className="icon-button result-layout-toggle" title={t(nextLayout)} aria-label={t(nextLayout)} onClick={toggleRight}><ResultsSplitIcon size={19}/>{layoutMode === 'information' && <span className="result-tab-count" aria-label={t('已打开{count}个页签',{count:activeTabs.length})}>{activeTabs.length}</span>}</button></div></div>
        </div><div className="results-body">
        <aside className="results-directory" style={{display: layoutMode === 'right' ? 'none' : undefined}}>
            <h2>{t('成果目录')}</h2>
            <nav aria-label={t('成果目录')}>
                {directories.map((group, index) => {
                    const collapsed = collapsedGroups.includes(group.name);
                    const current = group.items.includes(directory);
                    const groupId = directoryId + '-' + index;
                    const Icon = group.icon === 'map' ? MapIcon : group.icon === 'layers' ? Layers : group.icon === 'file' ? FileText : group.icon === 'well' ? ClipboardList : Folder;
                    const ready = group.items.filter(name => directoryEntries.get(name)?.status === 'ready').length;
                    return <section key={group.name}>
                        <button type="button" className="directory-group" aria-expanded={!collapsed} aria-controls={groupId}
                            aria-current={collapsed && current ? 'true' : undefined}
                            onClick={() => setCollapsedGroups(groups => collapsed ? groups.filter(name => name !== group.name) : [...groups, group.name])}>
                            <Icon size={18} aria-hidden="true"/>
                            <strong>{t(group.name)}</strong>
                            {group.name !== '基本信息' && <small>{ready}/{group.items.length}</small>}
                            <ChevronDown className="directory-chevron" size={16} aria-hidden="true"/>
                        </button>
                        <div id={groupId} className="directory-children" hidden={collapsed}>
                            {group.items.map(name => {
                                const entry = directoryEntries.get(name);
                                const countText = entry && t('{count} 条数据', {count: entry.count});
                                return <button type="button" className={'directory-leaf' + (directory === name ? ' active' : '')}
                                    key={name} onClick={() => selectDirectory(name)} aria-current={!collapsed && directory === name ? 'true' : undefined}
                                    aria-label={t(name)} aria-description={entry ? statusLabels[entry.status] + ' ' + countText : undefined}>
                                    {entry && <i className={'status-dot ' + entry.status} title={statusLabels[entry.status]} aria-hidden="true"/>}
                                    <span className="directory-leaf-label">{t(name)}</span>
                                    {entry && entry.count > 0 && <small className="directory-leaf-count" title={countText}>{entry.count}</small>}
                                </button>;
                            })}
                        </div>
                    </section>;
                })}
            </nav>
            <footer>
                <span><i className="status-dot ready"/>{statusLabels.ready} {directorySummary.ready}</span>
                <span><i className="status-dot pending"/>{statusLabels.pending} {directorySummary.pending}</span>
                <span><i className="status-dot neutral"/>{statusLabels.neutral} {directorySummary.neutral}</span>
            </footer>
        </aside>
 <div className={'results-workspace' + (layoutMode === 'right' ? ' right-maximized' : layoutMode === 'information' ? ' information-maximized' : '')}>
     <section ref={infoRef} className={'results-information' + (directory === '项目信息' ? (editing?' is-editing':'') : ' directory-details')} style={{ display: state.rightMaximized ? 'none' : undefined }}>
         {directory === '项目信息' ? <Information info={editing?draft:info} editing={editing} dirty={dirty} onEdit={()=>{setDraft({...info});setEditing(true);setFormError('');setFieldErrors({});}} onImport={()=>openDialog('import')} onChange={changeInfoField} onSave={()=>editSave()} onCancel={()=>{setEditing(false);setDraft({...info});setFormError('');setFieldErrors({});errorFocus.current=null;}} errors={fieldErrors}/> : directory === '关联项目' ? <RelatedProjects project={project} projects={projectOptions(state)} role={state.role} onOpen={chooseProject} onNotify={api.notify}/> : <section className="results-file-content">
             <header className="files-heading">
                 <div className="files-heading-info">
                     <h1>{t(directory)}</h1>
                     {currentFiles.length > 0 && <div className="files-summary" aria-live="polite">
                         <span>{currentFiles.length === 1 ? t('1 个文件') : t('{count} 个文件', {count: currentFiles.length})}</span>
                         <span aria-hidden="true">·</span>
                         <span>{bytesLabel(currentTotalBytes)}</span>
                     </div>}
                 </div>
                 <div className="files-actions file-upload-dropdown">
                     <button className="button" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
                         <FileUp size={18} aria-hidden="true"/>{t('上传成果')}
                         <ChevronDown className="file-upload-chevron" size={15} aria-hidden="true"/>
                     </button>
                     {menuOpen && <div className="file-upload-menu">
                         <button onClick={() => openDialog('local')}><Upload size={17}/>{t('本地上传')}</button>
                         <button onClick={() => openDialog('remote')}><CloudUpload size={17} aria-hidden="true"/>{t('远程上传')}</button>
                     </div>}
                 </div>
                 {selectedFiles.length > 0 && <div className="file-batch-actions">
                     <span className="file-selection-count" aria-live="polite">{t('已选 {count} 个文件', {count: selectedFiles.length})}</span>
                     <button className="button danger-primary" onClick={() => { setDeleteIds(selectedFiles); openDialog('delete'); }}>{t('删除')}</button>
                     <button className="button" onClick={() => setSelectedFiles([])}>{t('取消')}</button>
                 </div>}
             </header>
             <ResultFileTable key={id+':'+directory} files={currentFiles} selected={selectedFiles}
                 onSelect={setSelectedFiles} onView={openFilePreview}
                 onFields={file => { setActiveFile(file); openDialog('fields'); }}
                 onDelete={file => { setDeleteIds([file.id]); openDialog('delete'); }}/>
         </section>}
     </section>
     <section className="results-right"><div ref={rightRef} id={previewPanelId} className="result-right-content" role="tabpanel" aria-label={t(activeTabs.find(item=>item.id===tab)?.label||'成果概览')} tabIndex={0}>{previewFile ? <ResultFilePreview key={fileTabId(id,previewFile.id)} file={previewFile} projectId={id} projectName={project.name}/> : tab === 'overview' ? <OverviewContent api={api} info={info} project={project} files={fileRows} directories={directories} onDirectory={selectDirectory}/> : tab === 'gis' ? <div className="result-gis"><MapView projects={[project]} selectedId={project.id} zoom={mapZoom} collapsed={dataPanelCollapsed} kind="data" onToggle={() => setDataPanelCollapsed(!dataPanelCollapsed)} onRefresh={() => setMapZoom(1)} onZoom={setMapZoom}/></div> : tab === 'las' ? <div className="result-document"><h2>B1-1.las</h2><h3>{t("测井数据")}</h3><pre>{'~Version Information\nVERS.  2.0\nWRAP.  NO\n\n~Well Information\nWELL.  B1-1\n\n~Curve Information\nDEPT.M\nGR.API\nRHOB.G/C3'}</pre></div> : <div className="result-document"><FileText size={42}/><h2>设计文档.doc</h2><p>{t('项目')}：{project.name}</p><p className="muted">{t("文档预览")}</p><section className="card"><h3>{t("项目基本信息")}</h3><InfoTable data={info} fields={infoLabels.slice(0, 8)}/></section></div>}</div></section>
 </div>
 </div>
 {layoutMode !== 'right' && <><div {...columns.separatorProps('directory')}/>{layoutMode === 'split' && <div {...columns.separatorProps('information')}/>}</>}
 </div>
 {previewNoAccess&&<ResultsAccessEmptyState/>}
 {pendingChange && <Modal title={t('未保存的修改')} onClose={() => setPendingChange(null)} footer={<><button className="button" onClick={() => setPendingChange(null)}>{t('继续编辑')}</button><button className="button" onClick={() => continueChange(false)}>{t('放弃修改')}</button><button className="button primary" onClick={() => continueChange(true)}>{t('保存并继续')}</button></>}><p>{t('当前项目有未保存的修改，请选择如何继续。')}</p><p className="unsaved-project-name">{project.name}</p></Modal>}
 {dialog === 'project-upload' && <ProjectUploadDialog projectName={project.name} directories={directories} onClose={()=>setDialog(null)} onUpload={entries=>uploadEntries(entries,true)}/>}
 {dialog === 'import' && <Modal title="导入项目信息" onClose={() => setDialog(null)} footer={<button className="button" onClick={() => setDialog(null)}>{t('取消')}</button>}>
   <p>{t('在 Excel 首张工作表按项目信息字段名填写：首行表头、次行数据，或每行填写一个字段名和对应值。')}</p>
   <p>{t('支持 .xlsx、.xls 文件。空白单元格和只读地区会保留原值。')}</p>
   <label className="result-file-picker"><Import size={30} aria-hidden="true"/><strong>{t('选择 Excel 文件')}</strong>
     <input type="file" accept=".xlsx,.xls" aria-label={t('选择Excel文件')} disabled={importing} onChange={event => {
       const file = event.currentTarget.files?.[0];
       event.currentTarget.value = '';
       void importFile(file);
     }}/>
   </label>
   {importing && <p className="muted" role="status">{t('正在读取 Excel 文件…')}</p>}
   {formError && <p className="form-error" role="alert">{formError}</p>}
 </Modal>}
 {dialog === 'local' && <Modal title={t("本地上传")} onClose={() => setDialog(null)} footer={<><button className="button" onClick={() => setDialog(null)}>{t("取消")}</button><button className="button primary" disabled={!localFiles.length} onClick={uploadLocal}>{t("上传")}</button></>}><div className="upload-context"><p>{t("当前项目")}　<strong>{project.name}</strong></p><p>{t("成果目录")}　<strong>{directoryPath}</strong></p></div><label className="result-file-picker"><Upload size={30}/><strong>{t("选择本地文件上传至当前成果目录")}</strong><input type="file" multiple aria-label={t("选择本地文件")} onChange={e => setLocalFiles(Array.from(e.target.files || []))}/></label><h3>{t("待上传文件")}</h3><table className="upload-files"><thead><tr><th>{t("文件名")}</th><th>{t("大小")}</th><th>{t("状态")}</th></tr></thead><tbody>{localFiles.length ? localFiles.map((file,index)=><tr key={file.name+index}><td>{file.name}</td><td>{bytesLabel(file.size)}</td><td>{t("待上传")}</td></tr>) : <tr><td colSpan={3} className="muted">{t("尚未选择文件")}</td></tr>}</tbody></table></Modal>}
 {dialog === 'remote' && <Modal title={t("远程上传")} wide onClose={() => setDialog(null)} footer={<><button className="button" onClick={() => setDialog(null)}>{t("取消")}</button><button className="button primary" disabled={!remoteChosen.length} onClick={() => addFiles(REMOTE_FILES.filter(f => remoteChosen.includes(f.id)))}>{t("上传")}</button></>}><div className="upload-context"><p>{t("当前项目")}　<strong>{project.name}</strong></p><p>{t("成果目录")}　<strong>{directoryPath}</strong></p></div><div className="remote-source"><label className="field">{t("数据来源")}<SingleSelect value={remoteSource} onChange={e => { setRemoteSource(e.target.value); setRemoteDirectory(''); setRemoteChosen([]); }}><option value="">{t("请选择远程挂载数据")}</option><option>57服务器-华北-解释项目</option><option>57服务器-处理中心-处理项目</option></SingleSelect></label><button className="button" onClick={() => { setDialog(null); api.navigate({ page: 'baseline', section: 'disks' }); }}>{t("管理")}</button></div><div className="remote-panels"><section className="remote-directories"><header><h3>{t("目录")}</h3><small>{remoteSource ? 1 : 0} {t('个')}</small></header><input aria-label={t("搜索目录")} placeholder={t("搜索目录…")} value={directoryQuery} onChange={e => setDirectoryQuery(e.target.value)}/>{remoteSource && (!directoryQuery || ['测井数据',t('测井数据')].some(name=>name.toLowerCase().includes(directoryQuery.toLowerCase()))) ? <div className="remote-tree"><button onClick={() => setRemoteExpanded(!remoteExpanded)}>{remoteExpanded ? <ChevronDown size={14}/> : <ChevronRight size={14}/>}<Folder size={17}/>{remoteSource.includes('华北') ? 'diyan_huabei' : 'chulizhongxin'}</button>{remoteExpanded && <button className={remoteDirectory ? 'active' : ''} onClick={() => { setRemoteDirectory('测井数据'); setRemoteChosen([]); }}><FolderOpen size={17}/>{t("测井数据")}</button>}</div> : <p className="remote-empty">{t("暂无目录")}</p>}</section><section className="remote-file-list"><header><h3>{t("文件列表")}</h3><small>{visibleRemote.length} {t('项')}</small><button className="icon-button" title={t("刷新文件列表")} aria-label={t("刷新文件列表")} onClick={() => api.notify(t('远程演示文件列表已刷新'))}><RefreshCw size={18}/></button></header><div className="remote-file-search"><input aria-label={t("搜索文件名")} placeholder={t("搜索文件名…")} value={remoteQuery} onChange={e => setRemoteQuery(e.target.value)}/><button className="button small" onClick={() => setRemoteChosen([])}>{t("取消选择")}</button></div><table className="upload-files"><thead><tr><th></th><th>{t("文件名")}</th><th>{t("大小")}</th><th>{t("修改时间")}</th></tr></thead><tbody>{visibleRemote.map(f => <tr key={f.id}><td><input type="checkbox" aria-label={t('选择远程{file}',{file:f.name})} checked={remoteChosen.includes(f.id)} onChange={e => setRemoteChosen(s => e.target.checked ? [...s, f.id] : s.filter(id => id !== f.id))}/></td><td>{f.name}</td><td>{f.size}</td><td>{f.uploaded}</td></tr>)}</tbody></table>{!visibleRemote.length && <p className="remote-empty">{t("暂无文件")}</p>}</section></div><section className="remote-selected"><header><h3>{t("已选文件")} <span>{remoteChosen.length}</span></h3><button className="link-button" onClick={() => setRemoteChosen([])}>{t("清空")}</button></header>{remoteChosen.length ? REMOTE_FILES.filter(f => remoteChosen.includes(f.id)).map(f => <span key={f.id}>{f.name}<button aria-label={t('取消{file}',{file:f.name})} onClick={() => setRemoteChosen(x => x.filter(id => id !== f.id))}><X size={14}/></button></span>) : <p className="muted">{t("尚未选择文件")}</p>}</section></Modal>}
 {dialog === 'delete' && <Modal title={t("删除文件")} onClose={() => setDialog(null)} footer={<><button className="button" onClick={() => setDialog(null)}>{t("取消")}</button><button className="button danger-primary" onClick={deleteFiles}>{t("确认删除")}</button></>}><p>{t('确定删除')}{deleteIds.length === 1 ? '“' + fileRows.find(f => f.id === deleteIds[0])?.name + '”' : deleteIds.length + ' '+t('个文件')}{t('吗？')}</p></Modal>}
 {dialog === 'fields' && activeFile && <Modal title={t('扩展字段')} onClose={() => setDialog(null)} footer={<button className="button" onClick={() => setDialog(null)}>{t("关闭")}</button>}><InfoTable data={{ name: activeFile.name, format: activeFile.format, size: activeFile.size, date: activeFile.uploaded, user: activeFile.user }} fields={[['name', '文件名'], ['format', '格式'], ['size', '大小'], ['date', '上传时间'], ['user', '上传人']]}/>{dialog === 'fields' && <div className="empty-state result-extra-fields"><p>{t("暂无扩展字段")}</p></div>}</Modal>}
 </>;
}
