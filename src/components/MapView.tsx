import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Layers, RotateCcw, ChevronUp, ChevronDown, Plus, Minus, Globe, Check, LocateFixed } from 'lucide-react';
import type { Project } from '../types';
import { isProjectInViewport, mapWorldTransform, projectLayer, projectMapPoint, projectViewportPoint, resolveMapGeometry } from '../services/mapView';
import type { Basemap } from '../services/mapView';
import type { MapProjectAnchor } from '../services/mapCardPosition';
import { projectTypeColor } from '../services/projectClassification';
import { useTranslation } from '../i18n';
import './map.css';

const basemapImages: Record<Basemap, string> = {
  map: './assets/schematic-map.svg',
  imagery: './assets/satellite-map.webp',
};

export interface MapViewProps {
  projects: Project[]; selectedId: string | null; zoom: number; collapsed: boolean;
  styleForYear?: (year: string) => { color: string; emphasis?: string };
  kind?: 'project' | 'data'; onToggle: () => void;
  onRefresh: () => void; onZoom: (n: number) => void; onLocate?: (id: string) => void;
  onVisibleProjectsChange?: (ids: string[]) => void;
  focusId?: string | null;
  renderProjectDetails?: (project: Project, anchor: MapProjectAnchor) => ReactNode;
}
export function MapView({ projects, selectedId, focusId, zoom, collapsed, styleForYear, kind = 'project', onToggle, onRefresh, onZoom, onLocate, onVisibleProjectsChange, renderProjectDetails }: MapViewProps) {
  const { t } = useTranslation();
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [acquisitionOpen, setAcquisitionOpen] = useState(true), [boundaryOpen, setBoundaryOpen] = useState(true);
  const [refreshing, setRefreshing] = useState(false), [basemap, setBasemap] = useState<Basemap>('imagery'), [basemapOpen, setBasemapOpen] = useState(false);
  const containerRef = useRef<HTMLElement>(null), menuRef = useRef<HTMLDivElement>(null), basemapButton = useRef<HTMLButtonElement>(null);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reportedVisibleIds = useRef<string[] | null>(null);
  const [geometry, setGeometry] = useState(() => resolveMapGeometry(1200, 800));
  const panelId = useId(), menuId = useId();
  const selected = projects.find(p => p.id === selectedId), label = kind === 'project' ? '项目类型' : '数据类型';
  const focused = projects.find(p => p.id === (focusId === undefined ? selectedId : focusId));

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const measure = () => {
      const rect = container.getBoundingClientRect();
      const next = resolveMapGeometry(rect.width || container.clientWidth, rect.height || container.clientHeight);
      setGeometry(current => current.viewportWidth === next.viewportWidth && current.viewportHeight === next.viewportHeight ? current : next);
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(container);
    window.addEventListener('resize', measure);
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
  }, []);
  useEffect(() => {
    if (!onVisibleProjectsChange) { reportedVisibleIds.current = null; return; }
    const ids = projects.filter(project => isProjectInViewport(project, geometry, zoom, focused)).map(project => project.id);
    const previous = reportedVisibleIds.current;
    if (previous && previous.length === ids.length && previous.every((id, index) => id === ids[index])) return;
    reportedVisibleIds.current = ids;
    onVisibleProjectsChange(ids);
  }, [projects, geometry, zoom, focused, onVisibleProjectsChange]);
  useEffect(() => () => { if (refreshTimer.current) clearTimeout(refreshTimer.current); }, []);
  useEffect(() => {
    if (!basemapOpen) return;
    const click = (event: MouseEvent) => { if (!menuRef.current?.contains(event.target as Node)) setBasemapOpen(false); };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setBasemapOpen(false); basemapButton.current?.focus(); }
    };
    document.addEventListener('click', click); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('click', click); document.removeEventListener('keydown', key); };
  }, [basemapOpen]);

  const reset = () => {
    setChecks({}); setAcquisitionOpen(true); setBoundaryOpen(true); setBasemapOpen(false);
    onRefresh(); setRefreshing(true);
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => setRefreshing(false), 450);
  };
  const toggleCheck = (name: string) => setChecks(v => ({ ...v, [name]: v[name] === false }));
  const nodes = kind === 'project' ? ['采集', '处理', '解释', '井筒', '非地震'] : ['采集', '边界', '障碍物', '观测系统', '表层调查点'];
  const row = (name: string, indent = false, depth = 1) => {
    const expandable = name === '采集' || kind === 'data' && name === '边界';
    const open = name === '边界' ? boundaryOpen : acquisitionOpen;
    return <div className={'layer-row' + (indent ? ' indent' : '')} key={name} style={indent ? { paddingLeft: 24 * depth } : undefined}>
      {expandable ? <button className="layer-disclosure" aria-label={t((open ? '收起' : '展开') + name)} aria-expanded={open} onClick={() => name === '边界' ? setBoundaryOpen(v => !v) : setAcquisitionOpen(v => !v)}>{kind === 'project' ? <svg className="layer-triangle" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M1 10.5 7 3.5 13 10.5Z" fill="currentColor"/></svg> : open ? <ChevronUp size={18}/> : <ChevronDown size={18}/>}</button> : <span className="layer-disclosure" aria-hidden="true"/>}
      <label><input type="checkbox" checked={checks[name] !== false} onChange={() => toggleCheck(name)}/>{!styleForYear && <span className="layer-color" style={{ background: kind === 'project' ? projectTypeColor({ type: name }) : name === '处理' ? '#8874b0' : name === '解释' ? '#c68457' : name === '井筒' ? '#49a397' : '#249bb9' }}/>}<span className="layer-name" title={t(name)}>{t(name)}</span></label>
    </div>;
  };
  const visibleProjects = projects.filter(p => checks[projectLayer(p.type, p.typePath)] !== false && checks[p.type] !== false);
  const selectedAnchor = selected ? { ...projectViewportPoint(selected, geometry, zoom, focused), viewportWidth: geometry.viewportWidth, viewportHeight: geometry.viewportHeight } : null;
  const markers = visibleProjects.map(project => {
    const yearStyle = styleForYear?.(project.year);
    return { project, color: yearStyle?.color ?? projectTypeColor(project), emphasis: yearStyle?.emphasis };
  });
  const chooseBasemap = (next: Basemap) => { setBasemap(next); setBasemapOpen(false); basemapButton.current?.focus(); };

  return <section ref={containerRef} className="map-view" aria-label={t('项目地图')} data-basemap={basemap}>
    <div className="map-scene" style={{ width: geometry.width, height: geometry.height, left: geometry.left, top: geometry.top, transform: mapWorldTransform(geometry, zoom, focused) }}>
      <img src={basemapImages[basemap]} alt={t(basemap === 'imagery' ? '项目区域卫星影像' : '地理示意地图（非测绘数据）')} draggable={false}/>
      {markers.map(({ project: p, color, emphasis }) => {
        const { x, y } = projectMapPoint(p);
        return <span key={p.id} className="region-polygon" data-year-emphasis={emphasis} aria-hidden="true" style={{ left: x * 100 + '%', top: y * 100 + '%', color }}/>;
      })}
    </div>
    <div className="map-marker-layer">
      {markers.map(({ project: p, color, emphasis }) => {
        const { x, y } = projectViewportPoint(p, geometry, zoom, focused);
        return <button key={p.id} data-year-emphasis={emphasis} className={'map-point' + (selectedId === p.id ? ' selected' : '')} style={{ left: x, top: y, color }} aria-label={t('定位项目：') + p.name} onClick={() => onLocate?.(p.id)}><span className="point-core"/>{(selectedId !== p.id || !renderProjectDetails) && <span className="point-caption">{selectedId === p.id ? p.basin + ' · ' + p.type : p.name}</span>}</button>;
      })}
    </div>
    {selected && selectedAnchor && visibleProjects.some(project => project.id === selected.id) &&
      isProjectInViewport(selected, geometry, zoom, focused) && renderProjectDetails?.(selected, selectedAnchor)}
    <div className="map-layer-controls"><div className="layer-toolbar"><button className="layer-pill" onClick={onToggle} aria-expanded={!collapsed} aria-controls={panelId} title={t((collapsed ? '展开' : '收起') + label)}><Layers size={25}/><span>{t(label)}</span>{collapsed ? <ChevronDown size={18}/> : <ChevronUp size={18}/>}</button></div>
      {!collapsed && <div id={panelId} className={'map-layer-panel' + (kind === 'project' ? ' project-layer-panel' : '')}><header>
        <button className={'layer-reset' + (refreshing ? ' rotating' : '')} onClick={reset} title={t('重置' + label)} aria-label={t('重置' + label)}><RotateCcw size={25} strokeWidth={2}/><span>{t('重置')}</span></button>
      </header><div>{row('采集')}{kind === 'project' ? <>{acquisitionOpen && ['三维陆上常规采集', '三维陆上混叠采集'].map(n => row(n, true))}{nodes.slice(1).map(n => row(n))}</> : acquisitionOpen && <>{row('边界', true)}{boundaryOpen && ['满覆盖边界', '激发点边界', '接收点边界'].map(n => row(n, true, 2))}{nodes.slice(2).map(n => row(n, true))}</>}</div></div>}
    </div>
    <div className="map-zoom"><button className="map-round" aria-label={t('放大地图')} onClick={() => onZoom(Math.min(4, zoom + .4))}><Plus/></button><button className="map-round" aria-label={t('缩小地图')} onClick={() => onZoom(Math.max(1, zoom - .4))}><Minus/></button>
      <div className="basemap-control" ref={menuRef}><button ref={basemapButton} className="map-round" title={t('切换底图')} aria-label={t('切换底图')} aria-haspopup="menu" aria-controls={menuId} aria-expanded={basemapOpen} onClick={() => setBasemapOpen(v => !v)}><Globe/></button>
        {basemapOpen && (
          <div id={menuId} className="basemap-options" role="menu" aria-label={t('底图类型')}>
            <strong>{t('切换底图')}</strong>
            {(['map', 'imagery'] as const).map(option => (
              <button key={option} role="menuitemradio" aria-checked={basemap === option} onClick={() => chooseBasemap(option)}>
                <img className="basemap-thumb" src={basemapImages[option]} alt="" width={47} height={37} draggable={false}/>
                <span className="basemap-label">{t(option === 'map' ? '地图' : '影像')}</span>
                {basemap === option && <Check size={16} aria-hidden="true"/>}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
    <div className="coordinates" title={t('固定演示坐标，非实时定位数据')}><LocateFixed size={20} aria-label={t('圆形定位图标')}/><span className="coordinates-divider" aria-hidden="true"/><span className="coordinates-value">136.23° E, 39.89° N, 10.81</span></div>
  </section>;
}
