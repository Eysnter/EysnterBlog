import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import CommandPalette from './CommandPalette';
import CozyShell from './CozyShell';
import { getCurrentUser } from '../utils/auth';
import { getTheme, setTheme, type Theme } from '../utils/theme';
import { ADMIN_UI_STYLE_EVENT, getCachedAdminUiStyle, type AdminUiStyle } from '../utils/adminUiStyle';
import type { User as UserModel } from '../services/models/User';

export default function Layout({ children }: { children: React.ReactNode }) {
  const { pathname, search } = useLocation();
  const workbenchRoute = (pathname === '/appearance' && new URLSearchParams(search).get('tab') === 'widgets') ||
    /^\/md-files\/(?:new|[^/]+\/edit)\/?$/.test(pathname);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [user, setUser] = useState<UserModel | null>(null);
  const [theme, setThemeState] = useState<Theme>(() => getTheme());
  const [uiStyle, setUiStyle] = useState<AdminUiStyle>(() => getCachedAdminUiStyle());

  useEffect(() => { getCurrentUser().then(setUser).catch(() => setUser(null)); }, []);
  useEffect(() => {
    const onStyleChange = (ev: Event) => {
      const detail = (ev as CustomEvent<AdminUiStyle>).detail;
      if (detail) setUiStyle(detail);
      setThemeState(getTheme());
    };
    window.addEventListener(ADMIN_UI_STYLE_EVENT, onStyleChange);
    return () => window.removeEventListener(ADMIN_UI_STYLE_EVENT, onStyleChange);
  }, []);
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen(prev => !prev);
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

  return <>
    <CozyShell uiStyle={uiStyle} theme={theme} onToggleTheme={handleToggleTheme}
      onOpenCmd={() => setCmdOpen(true)} user={user} workbenchRoute={workbenchRoute}>
      {children}
    </CozyShell>
    <CommandPalette isOpen={cmdOpen} onClose={() => setCmdOpen(false)} isSuperuser={!!user?.is_superuser} />
  </>;
}