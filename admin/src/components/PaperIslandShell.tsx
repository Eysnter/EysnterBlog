import { publicBlogHref } from '../utils/publicBlogNavigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, ChevronRight, Search, Sun, Moon, ExternalLink, PanelLeftClose, PanelLeftOpen, Menu, X, LogOut, ShieldCheck, Leaf } from 'lucide-react';
import { ADMIN_NAV_GROUPS, isNavItemActive, resolveActiveNavGroup } from '../config/adminNavigation';
import { ADMIN_BRANDING_EVENT, DEFAULT_PROFILE_IMAGE, getCachedAdminBranding, type AdminBranding } from '../utils/branding';
import { logout } from '../utils/auth';
import type { AdminUiStyle } from '../utils/adminUiStyle';
import type { Theme } from '../utils/theme';
import type { User } from '../services/models/User';
import AdminImage from './AdminImage';
import { PaperButton, PaperMark, IslandTaskSticker, PaperDateStamp } from './PaperIslandPrimitives';
import './PaperIslandShell.css';

const GROUP_ART = {overview:'home',content:'notebook',life:'heart',studio:'palette',system:'settings'} as const;
const PAGE_ART: Record<string,string> = {
  '/dashboard':'layout-dashboard', '/visitors':'bar-chart', '/live-logs':'radio', '/profile':'user', '/account-security':'shield',
  '/md-files':'file-text','/archives':'archive','/moments':'message-square','/comments':'message-square','/chat-admin':'messages-square','/links':'link','/resource-links':'book-open',
  '/timelines':'clock','/changelogs':'notebook','/skills':'book-open','/projects':'rocket','/anime-watchlist':'tv','/albums':'image','/music':'music','/sponsors':'heart','/bills':'receipt',
  '/appearance?tab=theme':'palette','/appearance?tab=layout':'layout-dashboard','/appearance?tab=widgets':'grid','/appearance?tab=article':'file-code','/appearance?tab=manage':'folder',
  '/admin-style':'sparkles','/site-config':'settings','/about-files':'info','/scheduled-tasks':'calendar','/users':'users','/admin':'shield',
};
function PaperNavIcon({name}:{name:string}) { return <img className="paper-nav-art" src={'/paper-island/naive/'+name+'.svg'} alt="" width="20" height="20" />; }
interface Props { children: ReactNode; uiStyle: AdminUiStyle; theme: Theme; onToggleTheme: () => void; onOpenCmd: () => void; user: User | null; workbenchRoute: boolean }
export default function PaperIslandShell({children, theme, onToggleTheme, onOpenCmd, user, workbenchRoute}: Props) {
  const {pathname, search} = useLocation();
  const isSuper = !!user?.is_superuser;
  const groups = ADMIN_NAV_GROUPS.map(group => ({ ...group, items: group.items.filter(item => !item.superuserOnly || isSuper) })).filter(group => group.items.length);
  const active = resolveActiveNavGroup(pathname, search, isSuper);
  const item = active.items.find(item => isNavItemActive(item, pathname, search));
  const [branding, setBranding] = useState(getCachedAdminBranding);
  const [expanded, setExpanded] = useState<string[]>([active.id]);
  const [sidebar, setSidebar] = useState(true);
  const [mobile, setMobile] = useState(false);
  const [profile, setProfile] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setExpanded([active.id]);
  }, [active.id]);
  useEffect(() => { setMobile(false); setProfile(false); mainRef.current?.scrollTo({top:0}); }, [pathname, search]);
  useEffect(() => {
    const onBrand = (e: Event) => setBranding((e as CustomEvent<AdminBranding>).detail);
    window.addEventListener(ADMIN_BRANDING_EVENT, onBrand);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setProfile(false); setMobile(false); } };
    const onOutside = (e: PointerEvent) => { if (!profileRef.current?.contains(e.target as Node)) setProfile(false); };
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onOutside);
    return () => { window.removeEventListener(ADMIN_BRANDING_EVENT, onBrand); window.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onOutside); };
  }, []);
  const publicUrl = publicBlogHref();
  return <div className={'paper-island-shell' + (workbenchRoute ? ' paper-shell--workbench' : '') + (!sidebar ? ' paper-shell--collapsed' : '') + (mobile ? ' paper-shell--mobile-open' : '')}>
    <header className="paper-head">
      <button className="paper-mobile-menu paper-icon-button" aria-label="打开导航" aria-expanded={mobile} onClick={() => setMobile(v=>!v)}>{mobile ? <X/> : <Menu/>}</button>
      <Link className="paper-brand" to="/dashboard"><PaperMark/><span><strong>{branding.brandName}</strong><small>PAPER ISLAND / 纸岛工作室</small></span></Link>
      <div className="paper-breadcrumb"><span>{active.title}</span><ChevronRight size={14}/><strong>{item?.label || '工作台'}</strong></div>
      <div className="paper-head-actions">
        <PaperButton className="paper-search" onClick={onOpenCmd} aria-label="搜索功能"><Search size={16}/><span>搜索功能</span><kbd>Ctrl K</kbd></PaperButton>
        <a className="paper-icon-button" href={publicUrl} target="_blank" rel="noopener noreferrer" title="打开前台" aria-label="打开前台"><ExternalLink size={17}/></a>
        <button className="paper-icon-button" onClick={onToggleTheme} aria-label="切换浅色深色模式" title="切换明暗">{theme === 'dark' ? <Sun size={18}/> : <Moon size={18}/>}</button>
        <div ref={profileRef} className="paper-account">
          <button className="paper-avatar-button" onClick={()=>setProfile(v=>!v)} aria-label="账号菜单" aria-expanded={profile}><AdminImage src={branding.profileImage || DEFAULT_PROFILE_IMAGE} alt="" className="paper-avatar"/><span>{user?.username || 'Eysnter'}</span><ChevronDown size={13}/></button>
          {profile && <div className="paper-account-menu"><Link to="/account-security"><ShieldCheck size={16}/> 账号与安全</Link>{isSuper && <Link to="/admin-style"><Leaf size={16}/> 后台样式</Link>}<button onClick={()=>logout()}><LogOut size={16}/> 退出登录</button></div>}
        </div>
      </div>
    </header>
    {mobile && <button className="paper-drawer-mask" aria-label="点击空白处关闭菜单" onClick={()=>setMobile(false)}/>}
    <aside className="paper-sidebar" aria-label="后台导航">
      <div className="paper-sidebar-top"><span>工作台</span>{mobile && <button className="paper-icon-button paper-drawer-close" aria-label="关闭导航" onClick={()=>setMobile(false)}><X size={18}/></button>}<button className="paper-icon-button paper-sidebar-toggle" aria-label={sidebar?'收起侧栏':'展开侧栏'} onClick={()=>setSidebar(v=>!v)}>{sidebar?<PanelLeftClose size={16}/>:<PanelLeftOpen size={16}/>}</button></div>
      <div className="paper-pinned">
        <Link to="/md-files/new" className={'paper-pin paper-pin--writing' + (pathname.startsWith('/md-files/') ? ' is-active' : '')}><IslandTaskSticker kind="write"/><span><strong>文章创作</strong><small>开始写作</small></span></Link>
        {isSuper && <Link to="/appearance?tab=widgets" className={'paper-pin paper-pin--widgets' + (pathname==='/appearance'&&new URLSearchParams(search).get('tab')==='widgets' ? ' is-active' : '')}><IslandTaskSticker kind="widgets"/><span><strong>页面组件</strong><small>布置博客</small></span></Link>}
      </div>
      <nav className="paper-categories">
        {groups.map(group => <section key={group.id} className="paper-nav-group" style={{'--group-accent':group.accent} as React.CSSProperties}>
          <button className={'paper-group-button'+(group.id===active.id?' is-active':'')} aria-expanded={expanded.includes(group.id)} onClick={()=>{setSidebar(true);setExpanded(old=>old.includes(group.id)&&sidebar?old.filter(x=>x!==group.id):[...new Set([...old,group.id])]);}}>
            <PaperNavIcon name={GROUP_ART[group.id]}/><span>{group.title}</span><ChevronDown size={14} className={expanded.includes(group.id)?'paper-chevron is-open':'paper-chevron'}/>
          </button>
          {expanded.includes(group.id) && <div className="paper-group-items">{group.items.map(link=><Link key={link.path} to={link.path} className={'paper-nav-link'+(isNavItemActive(link,pathname,search)?' is-active':'')} aria-current={isNavItemActive(link,pathname,search)?'page':undefined}>{PAGE_ART[link.path] ? <PaperNavIcon name={PAGE_ART[link.path]}/> : <link.icon size={15}/>} <span>{link.label}</span></Link>)}</div>}
        </section>)}
      </nav>
      <div className="paper-sidebar-footer"><PaperDateStamp/><span>一页一页，慢慢生长</span><img src="/paper-island/tree.webp" alt="" loading="lazy"/></div>
    </aside>
    <main ref={mainRef} className={'paper-main'+(workbenchRoute?' paper-main--workbench':'')}><div className="paper-main-inner">{children}</div></main>
    {workbenchRoute && <button className="paper-workbench-nav paper-icon-button" aria-label="打开后台导航" onClick={()=>setMobile(v=>!v)}><Menu size={18}/></button>}
  </div>;
}
