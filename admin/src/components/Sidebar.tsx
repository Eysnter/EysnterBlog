import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  User,
  FileText,
  Archive,
  MessageSquare,
  Link2,
  Library,
  Clock,
  Users,
  Lightbulb,
  Rocket,
  Tv,
  Music2,
  Gamepad2,
  Image as ImageIcon,
  CalendarClock,
  Info,
  Settings,
  Shield,
  ChevronRight,
  PanelLeftOpen,
  PanelLeftClose,
  ChevronDown,
  Globe2,
  Radio,
  HeartHandshake,
  Palette,
  Layout as LayoutIcon,
  Blocks,
  FileCode2,
  FolderCog,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { Service } from '../services';
import {
  ADMIN_BRANDING_EVENT,
  DEFAULT_ADMIN_BRANDING,
  extractAdminBranding,
  getCachedAdminBranding,
  type AdminBranding,
} from '../utils/branding';
import './Sidebar.css';

interface MenuItem {
  path: string;
  label: string;
  icon: LucideIcon;
  // 后端读接口即要求超管权限的页面，非超管用户不展示
  superuserOnly?: boolean;
}

interface MenuGroup {
  title: string;
  items: MenuItem[];
}

const menuGroups: MenuGroup[] = [
  {
    title: '总览',
    items: [
      { path: '/dashboard', label: '仪表板', icon: LayoutDashboard },
      { path: '/visitors', label: '访客分析', icon: Globe2, superuserOnly: true },
      { path: '/live-logs', label: '实时日志', icon: Radio, superuserOnly: true },
      { path: '/profile', label: '个人资料', icon: User },
    ],
  },
  {
    title: '内容管理',
    items: [
      { path: '/md-files', label: '博客文章', icon: FileText },
      { path: '/archives', label: '归档管理', icon: Archive },
      { path: '/moments', label: '日记', icon: MessageSquare },
      { path: '/links', label: '友人账', icon: Link2 },
      { path: '/resource-links', label: '资源链接', icon: Library },
      { path: '/timelines', label: '时间线', icon: Clock },
      { path: '/skills', label: '技能管理', icon: Lightbulb },
      { path: '/projects', label: '项目管理', icon: Rocket },
    ],
  },
  {
    title: '兴趣收藏',
    items: [
      { path: '/anime-watchlist', label: '追番追剧', icon: Tv },
      { path: '/albums', label: '相册', icon: ImageIcon },
      { path: '/music', label: '音乐馆', icon: Music2 },
      { path: '/games', label: '游戏', icon: Gamepad2 },
      { path: '/sponsors', label: '赞助鸣谢', icon: HeartHandshake },
    ],
  },
  {
    title: '博客个性化',
    items: [
      { path: '/appearance?tab=theme', label: '主题与背景', icon: Palette, superuserOnly: true },
      { path: '/appearance?tab=layout', label: '布局与卡片', icon: LayoutIcon, superuserOnly: true },
      { path: '/appearance?tab=widgets', label: '页面组件', icon: Blocks, superuserOnly: true },
      { path: '/appearance?tab=article', label: '字体与文章', icon: FileCode2, superuserOnly: true },
      { path: '/appearance?tab=manage', label: '高级与配置', icon: FolderCog, superuserOnly: true },
    ],
  },
  {
    title: '系统',
    items: [
      { path: '/users', label: '用户管理', icon: Users, superuserOnly: true },
      { path: '/scheduled-tasks', label: '定时任务', icon: CalendarClock, superuserOnly: true },
      { path: '/about-files', label: '关于文件', icon: Info, superuserOnly: true },
      { path: '/admin-style', label: '后台样式', icon: Sparkles, superuserOnly: true },
      { path: '/site-config', label: '网站配置', icon: Settings, superuserOnly: true },
      { path: '/admin', label: '系统管理', icon: Shield, superuserOnly: true },
    ],
  },
];

interface SidebarProps {
  isExpanded: boolean;
  onToggle: () => void;
  isSuperuser: boolean;
  mobileDialog?: boolean;
  onNavigate?: () => void;
}

const COLLAPSED_GROUPS_KEY = 'eysnter-sidebar-classic-collapsed-groups-v1';

function loadCollapsedGroups(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(COLLAPSED_GROUPS_KEY);
    if (raw) return JSON.parse(raw) as Record<string, boolean>;
  } catch {
    // ignore
  }
  return {};
}

function normalizeAppearanceTab(raw: string | null): string {
  if (raw === 'sidebar') return 'layout';
  if (raw === 'fonts') return 'article';
  if (raw === 'extras') return 'manage';
  return raw && ['theme','layout','widgets','article','manage'].includes(raw) ? raw : 'theme';
}

export default function Sidebar({ isExpanded, onToggle, isSuperuser, mobileDialog=false, onNavigate }: SidebarProps) {
  const location = useLocation();
  const [siteIcon, setSiteIcon] = useState<string | null>(getCachedAdminBranding().siteIcon ?? null);
  const [brandName, setBrandName] = useState<string>(getCachedAdminBranding().brandName || DEFAULT_ADMIN_BRANDING.brandName);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(loadCollapsedGroups);

  const ToggleIcon = mobileDialog ? ChevronRight : isExpanded ? PanelLeftClose : PanelLeftOpen;
  const toggleGroup = (title: string) => {
    setCollapsedGroups((prev) => {
      const next = { ...prev, [title]: !prev[title] };
      try {
        localStorage.setItem(COLLAPSED_GROUPS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    Service.readActiveSiteConfigApiV1SiteConfigActiveGet()
      .then((res) => {
        const branding = extractAdminBranding(res as unknown as Record<string, unknown>);
        if (branding.siteIcon) setSiteIcon(branding.siteIcon);
        setBrandName(branding.brandName);
      })
      .catch(() => {});

    const onBrandingUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<AdminBranding>).detail;
      if (!detail) return;
      if (detail.brandName) setBrandName(detail.brandName);
      if (detail.siteIcon !== undefined) setSiteIcon(detail.siteIcon);
    };
    window.addEventListener(ADMIN_BRANDING_EVENT, onBrandingUpdate);
    return () => window.removeEventListener(ADMIN_BRANDING_EVENT, onBrandingUpdate);
  }, []);

  const isActive = (path: string) => {
    if (path === '/dashboard') return location.pathname === '/dashboard';
    if (path === '/moments') {
      return location.pathname.startsWith('/moments') || location.pathname.startsWith('/diaries');
    }
    if (path.startsWith('/appearance?tab=')) {
      if (location.pathname !== '/appearance') return false;
      const targetTab = path.split('tab=')[1];
      const currentTab = normalizeAppearanceTab(new URLSearchParams(location.search).get('tab'));
      return currentTab === targetTab;
    }
    return location.pathname === path || location.pathname.startsWith(path + '/');
  };

  // 非超管用户过滤掉超管专属菜单；整组为空时隐藏该组标题
  const visibleGroups = menuGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.superuserOnly || isSuperuser),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <aside id="admin-primary-sidebar" className={`sidebar-glass ${isExpanded ? 'expanded' : 'collapsed'}`} role={mobileDialog?'dialog':undefined} aria-modal={mobileDialog||undefined} aria-label="后台导航">
      <div className="sidebar-header">
        <Link to="/dashboard" className="sidebar-brand" aria-label={brandName+'，返回仪表板'} onClick={onNavigate}>
          {siteIcon && (
            <div className="sidebar-brand-icon">
              <img src={siteIcon} alt="Site Icon" className="sidebar-site-icon-img" />
            </div>
          )}
          {isExpanded && (
            <div className="sidebar-brand-text">
              <span className="brand-title">{brandName}</span>
            </div>
          )}
        </Link>
        <button
          type="button"
          className="sidebar-toggle-btn"
          aria-label={isExpanded ? '收起侧边栏' : '展开侧边栏'}
          onClick={onToggle}
          aria-expanded={isExpanded}
          title={isExpanded ? '收起侧边栏' : '展开侧边栏'}
        >
          <ToggleIcon size={mobileDialog?16:17} strokeWidth={mobileDialog?2:1.65} aria-hidden="true" className="toggle-icon" />
        </button>
      </div>

      <div className="sidebar-scroll-area">
        <div className="sidebar-nav" role="navigation" aria-label="后台菜单">
          {visibleGroups.map((group, gIdx) => {
            const hasActive = group.items.some((it) => isActive(it.path));
            const isCollapsed = isExpanded && Boolean(collapsedGroups[group.title]) && !hasActive;
            return (
              <div key={group.title} className={`sidebar-group ${isCollapsed ? 'is-collapsed' : ''}`}>
                {isExpanded && (
                  <button
                    type="button"
                    className="sidebar-group-toggle"
                    onClick={() => toggleGroup(group.title)}
                    aria-expanded={!isCollapsed}
                  >
                    <span className="sidebar-group-title">{group.title}</span>
                    <ChevronDown
                      size={13}
                      className={`sidebar-group-chevron ${isCollapsed ? 'rotated' : ''}`}
                    />
                  </button>
                )}
                {(!isExpanded && gIdx > 0) && <div className="sidebar-group-divider" />}
                {!isCollapsed && (
                  <ul className="sidebar-menu">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = isActive(item.path);
                      return (
                        <li key={item.path}>
                          <Link
                            to={item.path}
                            onClick={onNavigate}
                            aria-label={item.label}
                            aria-current={active?'page':undefined}
                            className={`sidebar-menu-item ${active ? 'active' : ''}`}
                            title={!isExpanded ? item.label : undefined}
                          >
                            <Icon size={18} className="menu-icon" />
                            {isExpanded && <span className="menu-label">{item.label}</span>}
                            {active && isExpanded && <div className="menu-active-indicator" />}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
