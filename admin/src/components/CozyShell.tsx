import { publicBlogHref } from '../utils/publicBlogNavigation';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Search,
  Sun,
  Moon,
  LogOut,
  ExternalLink,
  Menu,
  X,
  Sparkles,
} from 'lucide-react';
import { Service } from '../services';
import { logout } from '../utils/auth';
import type { User as UserModel } from '../services/models/User';
import type { Theme } from '../utils/theme';
import {
  ADMIN_BRANDING_EVENT,
  DEFAULT_PROFILE_IMAGE,
  extractAdminBranding,
  getCachedAdminBranding,
  type AdminBranding,
} from '../utils/branding';
import {
  applyAdminUiStyle,
  getCachedAdminUiStyle,
  saveAdminUiStyleToServer,
  type AdminCozyPalette,
  type AdminUiStyle,
} from '../utils/adminUiStyle';
import {
  ADMIN_NAV_GROUPS,
  isNavItemActive,
  resolveActiveNavGroup,
  type AdminNavGroup,
} from '../config/adminNavigation';
import { BloomLogoMark, PaletteSwatchDot } from './CozyIcons';
import { hasAdminStyleEditor,saveImmediateAdminStyle } from '../utils/adminStyleEditor';
import { useToast } from './useToast';
import AdminImage from './AdminImage';
import './CozyShell.css';

interface CozyShellProps {
  children: React.ReactNode;
  uiStyle: AdminUiStyle;
  theme: Theme;
  onToggleTheme: () => void;
  onOpenCmd: () => void;
  user: UserModel | null;
  workbenchRoute: boolean;
}

const PALETTES: Array<{ key: AdminCozyPalette; label: string }> = [
  { key: 'peach', label: '樱花轻氧' },
  { key: 'latte', label: '奶油拿铁' },
  { key: 'mint', label: '森屿薄荷' },
];

export default function CozyShell({
  children,
  uiStyle,
  theme,
  onToggleTheme,
  onOpenCmd,
  user,
  workbenchRoute,
}: CozyShellProps) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const isSuperuser = !!user?.is_superuser;

  const [branding, setBranding] = useState<AdminBranding>(() => getCachedAdminBranding());
  const [userOpen, setUserOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const userPopoverRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setMobileMenuOpen(false);
    setUserOpen(false);
    scrollRef.current?.scrollTo({top: 0});
  }, [pathname, search]);

  useEffect(() => {
    const onBrand = (e: Event) => {
      const detail = (e as CustomEvent<AdminBranding>).detail;
      if (detail) setBranding(detail);
    };
    window.addEventListener(ADMIN_BRANDING_EVENT, onBrand);
    Service.readPublicSiteConfigApiV1SiteConfigPublicGet()
      .then((cfg) => {
        if (cfg && typeof cfg === 'object') {
          setBranding(extractAdminBranding(cfg as Record<string, unknown>));
        }
      })
      .catch(() => {
        // fallback to cached branding
      });
    return () => window.removeEventListener(ADMIN_BRANDING_EVENT, onBrand);
  }, []);

  useEffect(() => {
    if (!userOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (userPopoverRef.current && !userPopoverRef.current.contains(e.target as Node)) {
        setUserOpen(false);
      }
    };
    const onEscape = (e: KeyboardEvent) => { if (e.key === 'Escape') { setUserOpen(false); userPopoverRef.current?.querySelector('button')?.focus(); } };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEscape);
    return () => { document.removeEventListener('mousedown', onOutside); document.removeEventListener('keydown', onEscape); };
  }, [userOpen]);

  const visibleGroups: AdminNavGroup[] = ADMIN_NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((i) => !i.superuserOnly || isSuperuser),
  })).filter((g) => g.items.length > 0);

  const activeGroup = resolveActiveNavGroup(pathname, search, isSuperuser);
  const isDockNav = uiStyle.cozyNavStyle === 'dock';

  const handleGroupSelect = (group: AdminNavGroup) => {
    if (group.id === activeGroup.id) return;
    const firstItem = group.items[0];
    if (firstItem) navigate(firstItem.path);
  };

  const styleToast=useToast();
  const palettePending=useRef(false);
  const handleCyclePalette = async () => {
    if(palettePending.current)return;
    const idx = PALETTES.findIndex((p) => p.key === uiStyle.cozyPalette);
    const nextPalette = PALETTES[(idx + 1) % PALETTES.length].key;
    palettePending.current=true;
    try {
      if(hasAdminStyleEditor()) await saveImmediateAdminStyle({cozyPalette:nextPalette});
      else if(isSuperuser) await saveAdminUiStyleToServer({cozyPalette:nextPalette});
      else applyAdminUiStyle({...getCachedAdminUiStyle(),cozyPalette:nextPalette},{persistLocal:true});
    } catch {styleToast.error('色板切换未保存');}
    finally{palettePending.current=false;}
  };

  const currentPaletteMeta = PALETTES.find((p) => p.key === uiStyle.cozyPalette) || PALETTES[0];

  return (
    <div
      className={`cozy-shell${workbenchRoute ? ' cozy-shell--workbench' : ''}${
        isDockNav ? ' cozy-shell--dock' : ''
      }`}
    >
      {/* BloomTasks 柔和漂浮呼吸光晕背景 + 纸纹噪点 */}
      <div className="cozy-ambient-bg" aria-hidden="true">
        <div className="cozy-blob cozy-blob--1" />
        <div className="cozy-blob cozy-blob--2" />
        <div className="cozy-blob cozy-blob--3" />
        <div className="cozy-grain" />
      </div>

      {/* 居中悬浮玻璃顶栏（BloomTasks 轻盈比例） */}
      <div className="cozy-header-frame">
        <header className="cozy-topbar" role="banner">
          <div className="cozy-topbar__left">
            <button
              type="button"
              className="cozy-mobile-trigger"
              onClick={() => { setUserOpen(false); setMobileMenuOpen((v) => !v); }}
              aria-label="切换导航菜单" aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X size={17} /> : <Menu size={17} />}
            </button>

            <Link to="/dashboard" className="cozy-brand" title="回到手账桌面">
              <span className="cozy-brand__logo">
                <BloomLogoMark size={20} />
              </span>
              <span className="cozy-brand__text">
                <strong>{branding.brandName || 'Eysnter'}</strong>
                <small>Cozy Studio</small>
              </span>
            </Link>
          </div>

          {/* 5 大工作区胶囊主导航（纯 Lucide 精致矢量图标，零 Emoji） */}
          {!isDockNav && (
            <nav className="cozy-pillars" aria-label="主工作区导航">
              {visibleGroups.map((group) => {
                const GroupIcon = group.icon;
                const active = group.id === activeGroup.id;
                return (
                  <button
                    key={group.id}
                    type="button"
                    className={`cozy-pillar-btn${active ? ' is-active' : ''}`}
                    onClick={() => handleGroupSelect(group)}
                    aria-current={active ? 'true' : undefined}
                  >
                    <GroupIcon size={14} strokeWidth={2.2} />
                    <span>{group.title}</span>
                  </button>
                );
              })}
            </nav>
          )}

          {/* 右侧轻巧圆形工具按钮组（对标 BloomTasks .nav-actions） */}
          <div className="cozy-topbar__right">
            <button
              type="button"
              className="cozy-search-pill"
              onClick={onOpenCmd}
              title="快速搜索跳转 (Ctrl+K)"
            >
              <Search size={14} />
              <span>搜索...</span>
              <kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K"}</kbd>
            </button>

            <button
              type="button"
              className="cozy-chip-btn"
              onClick={handleCyclePalette}
              title={`切换色板（当前：${currentPaletteMeta.label}）`}
            >
              <PaletteSwatchDot palette={uiStyle.cozyPalette} size={13} />
              <span className="cozy-chip-btn__text">{currentPaletteMeta.label}</span>
            </button>

            <button
              type="button"
              className="cozy-circle-btn"
              onClick={onToggleTheme}
              title={theme === 'dark' ? '切回浅色' : '切到暗夜'}
              aria-label="切换浅色深色模式"
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            <div className="cozy-user-wrap" ref={userPopoverRef}>
              <button
                type="button"
                className="cozy-profile-chip"
                onClick={() => { setMobileMenuOpen(false); setUserOpen((v) => !v); }}
                aria-expanded={userOpen}
                title={user?.username || '管理员'}
              >
                <AdminImage
                  src={branding.profileImage || DEFAULT_PROFILE_IMAGE}
                  alt={user?.username || 'Eysnter'}
                  className="cozy-profile-chip__img"
                />
                <span className="cozy-profile-chip__name">{user?.username || 'Eysnter'}</span>
              </button>

              {userOpen && (
                <div className="cozy-user-bubble" role="menu">
                  <div className="cozy-user-bubble__head">
                    <strong>{user?.username || 'Eysnter'}</strong>
                    <span>
                      <Sparkles size={11} /> 站长管理员
                    </span>
                  </div>
                  <div className="cozy-user-bubble__actions">
                    <a
                      href={publicBlogHref()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="cozy-bubble-link"
                    >
                      <ExternalLink size={14} /> 打开前台博客
                    </a>
                    <Link to="/account-security" className="cozy-bubble-link">
                      <Sparkles size={14} /> 账号与安全
                    </Link>
                    <Link to="/admin-style" className="cozy-bubble-link">
                      <Sparkles size={14} /> 后台样式设置
                    </Link>                    <button
                      type="button"
                      className="cozy-bubble-link cozy-bubble-link--danger"
                      onClick={() => logout()}
                    >
                      <LogOut size={14} /> 退出登录
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* 第二行：BloomTasks 风格轻盈二级筛选胶囊条 */}
        <nav className="cozy-subnav" aria-label={`${activeGroup.title}子页面`}>
          <div className="cozy-subnav__tabs">
            {activeGroup.items.map((item) => {
              const Icon = item.icon;
              const active = isNavItemActive(item, pathname, search);
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`cozy-subtab${active ? ' is-active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                >
                  <Icon size={13.5} strokeWidth={2.1} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>

      {/* 移动端折叠抽屉 */}
      {mobileMenuOpen && (
        <div className="cozy-mobile-drawer" role="dialog" aria-label="移动端导航">
          <div className="cozy-mobile-drawer__panel">
            {visibleGroups.map((group) => {
              const GroupIcon = group.icon;
              return (
                <div key={group.id} className="cozy-mobile-group">
                  <div className="cozy-mobile-group__title">
                    <GroupIcon size={13} /> {group.title}
                  </div>
                  <div className="cozy-mobile-group__grid">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = isNavItemActive(item, pathname, search);
                      return (
                        <Link
                          key={item.path}
                          to={item.path}
                          className={`cozy-mobile-link${active ? ' is-active' : ''}`}
                        >
                          <Icon size={14} />
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="cozy-mobile-drawer__mask" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* 主居中内容区（1320px 黄金阅读宽度，工作台路由满宽） */}
      <main ref={scrollRef} className={`cozy-main${workbenchRoute ? ' cozy-main--workbench' : ''}`}>
        {children}
      </main>

      {/* 可选底部悬浮胶囊 Dock（纯矢量图标，零 Emoji） */}
      {isDockNav && (
        <nav className="cozy-dock" aria-label="底部工作区 Dock">
          {visibleGroups.map((group) => {
            const GroupIcon = group.icon;
            const active = group.id === activeGroup.id;
            return (
              <button
                key={group.id}
                type="button"
                className={`cozy-dock__item${active ? ' is-active' : ''}`}
                onClick={() => handleGroupSelect(group)}
              >
                <GroupIcon size={15} strokeWidth={2.1} />
                <span>{group.title}</span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
