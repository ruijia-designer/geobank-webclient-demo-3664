import { useEffect,useRef,useState } from 'react';
import { Shield,LogOut,UserRound } from 'lucide-react';
import { LanguageMenu } from './LanguageMenu';
import { ToolsMenu, type ResultsPreviewControl } from './ToolsMenu';
import { useTranslation } from '../i18n';
import type { AppApi,Page } from '../types';
import { version } from '../../package.json';

const systemVersion = `V${version}`;

export function Header({api,onLogout,resultsPreview}:{api:AppApi;onLogout:()=>void;resultsPreview?:ResultsPreviewControl}){
 const {t}=useTranslation();
 const [open,setOpen]=useState(false),ref=useRef<HTMLDivElement>(null);const {state,navigate}=api;
 useEffect(()=>{setOpen(false)},[state.route]);
 useEffect(()=>{const click=(e:MouseEvent)=>{if(ref.current&&!ref.current.contains(e.target as Node))setOpen(false)};const key=(e:KeyboardEvent)=>{const t=e.target as HTMLElement;const editing=t.matches('input,textarea,select')||t.isContentEditable;const blocked=!!document.querySelector('[role="dialog"]');if(e.key==='Escape')setOpen(false);if(e.altKey&&!e.ctrlKey&&!e.metaKey&&(e.code==='KeyQ'||e.key.toLowerCase()==='q')&&!editing&&!blocked){e.preventDefault();setOpen(false);onLogout()}};document.addEventListener('click',click);document.addEventListener('keydown',key);return()=>{document.removeEventListener('click',click);document.removeEventListener('keydown',key)}},[onLogout]);
 const versionText = useRef<HTMLSpanElement>(null);
 async function copyVersion() {
   try {
     await navigator.clipboard.writeText(systemVersion);
     api.notify(t('版本号已复制'));
   } catch {
     if (versionText.current) window.getSelection()?.selectAllChildren(versionText.current);
     api.notify(t('请手动复制版本号'));
   }
 }
 const pages:[Page,string][]=[['overview','概览'],['results','项目'],['search','检索'],['statistics','统计'],['approval','审批'],['baseline','基准']];
 return <header className="site-header"><a className="brand" href="#/overview" onClick={e=>{e.preventDefault();navigate({page:'overview'})}}><img src="./assets/geobank-blue.png" alt="" width={32} height={32}/><div><strong>{t('物探数据银行')}</strong><small>{t('深耕数据价值　赋能智慧勘探')}</small></div></a><nav aria-label={t('顶部导航')}>{pages.map(([page,label])=><button key={page} className={state.route.page===page?'active':''} onClick={()=>navigate({page,section:page==='approval'?'pending':page==='baseline'?'types':undefined})}>{t(label)}</button>)}<ToolsMenu route={state.route} onOpen={()=>setOpen(false)} onOpenReport={()=>navigate({page:'governance'})} resultsPreview={resultsPreview}/></nav><LanguageMenu route={state.route} onOpen={()=>setOpen(false)}/><div className="account" ref={ref}><button className="demo-button" aria-label={t('Demo 用户菜单')} aria-expanded={open} aria-haspopup="menu" onClick={()=>{if(!document.querySelector('[role="dialog"]'))setOpen(v=>!v)}}><span>D</span>Demo</button>
    {open&&<div className="account-menu" role="menu">
      <div className="account-profile"><span className="account-avatar"><UserRound size={36}/><i/></span><div><strong>Demo</strong><small>{t('在线')}</small></div></div>
      <button role="menuitem" onClick={()=>{setOpen(false);navigate({page:'admin'})}}><Shield size={22}/>{t('系统管理')}</button>
      <button type="button" role="menuitem" onClick={()=>{setOpen(false);api.notify('用户中心暂未开放')}}><UserRound size={22}/>{t('用户中心')}</button>
      <button role="menuitem" onClick={()=>{setOpen(false);onLogout()}}><LogOut size={22}/>{t('退出登录')} <span>Alt Q</span></button>
      <button type="button" role="menuitem" className="account-version" onClick={copyVersion}
        title={t('复制系统版本号')} aria-label={`${t('复制系统版本号')} ${systemVersion}`}>
        {t('系统版本')}<span ref={versionText}>{systemVersion}</span>
      </button>
    </div>}
  </div></header>
}
