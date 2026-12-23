import { useEffect, useState } from 'react';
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

export default function Layout({ children }: { children: React.ReactNode }) {
  const [cmdOpen, setCmdOpen] = useState(false);
  const [sidebarExpanded, setSidebarExpanded] = useState(
    () => getCachedAdminUiStyle().sidebarDefaultExpanded,
  );
  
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
        setSidebarExpanded(detail.sidebarDefaultExpanded);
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

  return (
    <div className="layout">
      {/* 悬浮侧边栏 */}
      <Sidebar
        isExpanded={sidebarExpanded}
        onToggle={() => setSidebarExpanded(!sidebarExpanded)}
        isSuperuser={!!user?.is_superuser}
      />

      {/* 顶部动态岛 (原右上方操作组) */}
      <TopIsland
        onOpenCmd={() => setCmdOpen(true)}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        hue={hue}
        onHueChange={handleHueChange}
        user={user}
      />

      {/* 命令盘 / 快捷导航 Modal */}
      <CommandPalette isOpen={cmdOpen} onClose={() => setCmdOpen(false)} isSuperuser={!!user?.is_superuser} />

      {/* 居中内容容器 */}
      <main className={`main-content ${sidebarExpanded ? 'sidebar-expanded' : 'sidebar-collapsed'}`}>
        <div className="content-wrapper">{children}</div>
      </main>
    </div>
  );
}
