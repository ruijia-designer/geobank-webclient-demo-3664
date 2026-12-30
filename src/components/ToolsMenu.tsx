import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { ChevronDown, Eye, EyeOff, FileChartColumn } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useTranslation } from '../i18n';
import type { Route } from '../types';

function ToolContent({icon: Icon, label, description, descriptionId}: {
  icon: LucideIcon; label: string; description?: string; descriptionId?: string;
}) {
  return <>
    <span className="tools-menu-icon" aria-hidden="true"><Icon size={24} strokeWidth={1.8}/></span>
    <span className="tools-menu-copy"><strong>{label}</strong>
      {description && <small id={descriptionId}>{description}</small>}
    </span>
  </>;
}

export interface ResultsPreviewControl { active:boolean;onToggle:()=>void }

export function ToolsMenu({route,onOpen,onOpenReport,resultsPreview}:{route:Route;onOpen:()=>void;onOpenReport:()=>void;resultsPreview?:ResultsPreviewControl}) {
  const {t}=useTranslation();
  const menuLabel=t('应用');
  const [mode,setMode]=useState<'hover'|'first'|'last'|null>(null);
  const open=mode!==null;
  const root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
  const menuId=useId();
  const reportDescriptionId = menuId + '-governance-description';
  const close=(restoreFocus=false)=>{setMode(null);if(restoreFocus)trigger.current?.focus();};
  const show=(intent:'hover'|'first'|'last'='first')=>{onOpen();setMode(intent);};
  useEffect(()=>{setMode(null);},[route]);
  useEffect(()=>{
    if(!mode)return;
    if(mode!=='hover'){
      const items=root.current?.querySelectorAll<HTMLElement>('[role="menuitem"]');
      (mode==='last'?items?.[items.length-1]:items?.[0])?.focus();
    }
    const outside=(event:MouseEvent)=>{if(!root.current?.contains(event.target as Node))setMode(null);};
    const escape=(event:globalThis.KeyboardEvent)=>{
      if(event.key==='Escape'){event.preventDefault();close(mode!=='hover');}
    };
    document.addEventListener('mousedown',outside);
    document.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('mousedown',outside);document.removeEventListener('keydown',escape);};
  },[mode]);
  const moveFocus=(event:KeyboardEvent<HTMLDivElement>)=>{
    if(event.key==='Tab'){close(true);return;}
    if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
    event.preventDefault();
    const items=Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    const index=items.indexOf(document.activeElement as HTMLElement);
    const next=event.key==='Home'?0:event.key==='End'?items.length-1:(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length;
    items[next]?.focus();
  };
  return <div className="tools-picker" ref={root}
    onPointerEnter={event=>{
      if((route.page==='statistics' || route.page==='governance') && event.pointerType==='mouse' && !open &&
        !document.querySelector('.language-menu, [role="dialog"]'))show('hover');
    }}
    onPointerLeave={()=>{if(mode==='hover')close();}}>
    <button ref={trigger} className={route.page==='governance'?'tools active':'tools'} aria-haspopup="menu" aria-expanded={open} aria-controls={open?menuId:undefined}
      onClick={()=>open && mode!=='hover'?close():show()}
      onKeyDown={event=>{if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();show(event.key==='ArrowUp'?'last':'first');}}}>
      {menuLabel}<ChevronDown size={16}/>
    </button>
    {open&&<div id={menuId} className="tools-menu" role="menu" aria-label={menuLabel} onKeyDown={moveFocus}>
      <div className="tools-menu-heading" aria-hidden="true">{menuLabel}</div>
      <button type="button" role="menuitem" className="tools-menu-item" tabIndex={-1}
        aria-current={route.page==='governance'?'page':undefined} onClick={()=>{close(true);onOpenReport();}}
        aria-label={t('数据治理报告')} aria-describedby={reportDescriptionId}>
        <ToolContent icon={FileChartColumn} label={t('数据治理报告')} descriptionId={reportDescriptionId}
          description={t('支持采集、处理、解释、井筒、非地震五类项目治理结果查看，一键生成并导出数据治理报告。')}/>
      </button>
      {import.meta.env.DEV&&route.page==='results'&&resultsPreview&&<button type="button" className="tools-menu-item" role="menuitem" tabIndex={-1}
        onClick={()=>{resultsPreview.onToggle();close(true);}}>
        <ToolContent label={t(resultsPreview.active?'退出无权限预览':'预览无权限页面')} icon={resultsPreview.active?EyeOff:Eye}/></button>}
    </div>}
  </div>;
}
