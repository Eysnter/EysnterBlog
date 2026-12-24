import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import CommandPalette from './CommandPalette';
import { getCurrentUser } from '../utils/auth';
import { getTheme, setTheme, type Theme } from '../utils/theme';
import { getHue, setHue } from '../utils/hue';
import {
  ADMIN_UI_STYLE_EVENT,
  getCachedAdminUiStyle,
  type AdminUiStyle,
} from '../utils/adminUiStyle';
import type { User as UserModel } from '../services/models/User';
import Sidebar from './Sidebar';
import TopIsland from './TopIsland';
import './Layout.css';

const NAV_PREFERENCE='eysnter:admin-nav:classic-expanded:v1';
function navPreference():boolean|null{
  try{const value=localStorage.getItem(NAV_PREFERENCE);return value==='1'?true:value==='0'?false:null}catch{return null}
}

export default function Layout({ children }: { children: React.ReactNode }) {
  const { pathname,search }=useLocation();
  const workbenchRoute=(pathname==='/appearance'&&new URLSearchParams(search).get('tab')==='widgets')||/^\/md-files\/(?:new|[^/]+\/edit)\/?$/.test(pathname);
  const [narrow,setNarrow]=useState(()=>window.matchMedia('(max-width:768px)').matches);
  const [touchWorkbench,setTouchWorkbench]=useState(()=>window.matchMedia('(pointer:coarse) and (max-width:1024px)').matches);
  const compact=narrow||(workbenchRoute&&touchWorkbench);
  useEffect(()=>{
    const narrowQuery=window.matchMedia('(max-width:768px)');
    const touchQuery=window.matchMedia('(pointer:coarse) and (max-width:1024px)');
    const sync=()=>{setNarrow(narrowQuery.matches);setTouchWorkbench(touchQuery.matches)};
    narrowQuery.addEventListener('change',sync);touchQuery.addEventListener('change',sync);
    return()=>{narrowQuery.removeEventListener('change',sync);touchQuery.removeEventListener('change',sync)};
  },[]);
  const [mobileNav,setMobileNav]=useState(false);
  const openMobile=compact&&mobileNav;
  const lastMobile=useRef(false);
  useEffect(()=>{setMobileNav(false)},[pathname,search,compact]);
  useEffect(()=>{
    if(!openMobile){
      if(lastMobile.current && !document.querySelector('dialog[open]'))
        document.querySelector<HTMLButtonElement>('#admin-primary-sidebar .sidebar-toggle-btn')?.focus({preventScroll:true});
      lastMobile.current=false;return;
    }
    lastMobile.current=true;
    const drawer=document.getElementById('admin-primary-sidebar');
    if(!drawer)return;
    const items=()=>Array.from(drawer.querySelectorAll<HTMLElement>('a[href],button:not([disabled])')).filter(el=>el.offsetParent!==null);
    (drawer.querySelector<HTMLElement>('.sidebar-menu-item[aria-current=page]')??items()[0])?.focus({preventScroll:true});
    const keys=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){e.preventDefault();setMobileNav(false);return}
      if(e.key!=='Tab')return;
      const nodes=items(), start=nodes[0],end=nodes.at(-1);
      if(e.shiftKey&&document.activeElement===start){e.preventDefault();end?.focus()}
      else if(!e.shiftKey&&document.activeElement===end){e.preventDefault();start?.focus()}
    };
    document.addEventListener('keydown',keys);return()=>document.removeEventListener('keydown',keys);
  },[openMobile]);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [sidebarExpanded, setSidebarExpanded] = useState(
    () => navPreference()??true,
  );
  
  // A tab already open on the previous navigation may retain React state during HMR.
  // Only the classic menu preference is applicable after the restoration.
  useEffect(()=>{setSidebarExpanded(navPreference()??true)},[]);
  const [user, setUser] = useState<UserModel | null>(null);
  const [theme, setThemeState] = useState<Theme>(() => getTheme());
  const [hue, setHueState] = useState<number>(() => getHue());

  useEffect(() => {
    getCurrentUser().then(setUser).catch(() => setUser(null));
  }, []);

  useEffect(() => {
    let lastDefault = getCachedAdminUiStyle().sidebarDefaultExpanded;
    const onStyleChange = (ev: Event) => {
      const detail = (ev as CustomEvent<AdminUiStyle>).detail;
      if (!detail) return;
      if (detail.sidebarDefaultExpanded !== lastDefault) {
        lastDefault = detail.sidebarDefaultExpanded;
        if(window.location.pathname==='/admin-style')setSidebarExpanded(detail.sidebarDefaultExpanded);
      }
      setThemeState(getTheme());
      setHueState(getHue());
    };
    window.addEventListener(ADMIN_UI_STYLE_EVENT, onStyleChange);
    return () => window.removeEventListener(ADMIN_UI_STYLE_EVENT, onStyleChange);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setMobileNav(false);
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleToggleTheme = () => {
    const next: Theme = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    setThemeState(next);
  };

  const handleHueChange = (next: number) => {
    setHue(next);
    setHueState(next);
  };

  const navExpanded=compact?mobileNav:sidebarExpanded;
  const toggleNav=()=>{
    if(compact){setMobileNav(v=>!v);return}
    const next=!sidebarExpanded;setSidebarExpanded(next);
    try{localStorage.setItem(NAV_PREFERENCE,next?'1':'0')}catch{/* session-only preference */}
  };
  return (
    <div className={'layout'+(workbenchRoute?' layout--workbench':'')+(compact?' layout--compact':'')}>
      {/* 悬浮侧边栏 */}
      <Sidebar
        isExpanded={navExpanded}
        onToggle={toggleNav}
        mobileDialog={openMobile}
        onNavigate={()=>setMobileNav(false)}
        isSuperuser={!!user?.is_superuser}
      />

      {openMobile&&<div className="admin-nav-backdrop" aria-hidden="true" onClick={()=>setMobileNav(false)}/>}
      {/* 顶部动态岛 (原右上方操作组) */}
      <div style={{display:'contents'}} inert={openMobile}>
      <TopIsland
        onOpenCmd={() => setCmdOpen(true)}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        hue={hue}
        onHueChange={handleHueChange}
        user={user} compactWorkbench={compact&&workbenchRoute}
      />

      </div>

      {/* 命令盘 / 快捷导航 Modal */}
      <CommandPalette isOpen={cmdOpen} onClose={() => setCmdOpen(false)} isSuperuser={!!user?.is_superuser} />

      {/* 居中内容容器 */}
      <main inert={openMobile} className={`main-content ${navExpanded ? 'sidebar-expanded' : 'sidebar-collapsed'}`}>
        <div className="content-wrapper">{children}</div>
      </main>
    </div>
  );
}
