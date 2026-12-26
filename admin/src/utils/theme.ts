/*
 * 主题切换工具：浅色（主站风格，默认）/ 暗色
 * 通过 <html data-theme="dark"> 切换，持久化到 localStorage。
 */

export type Theme = 'dark' | 'light';

const STORAGE_KEY = 'witchcat-theme';
export const THEME_PREFERENCE_EVENT='eysnter-admin-local-theme-change';
/** Current DOM value (which may be a temporary editor preview). */
export function getAppliedTheme(): Theme {
  return document.documentElement.getAttribute('data-theme')==='dark'?'dark':'light';
}

export function getTheme(): Theme {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function applyTheme(theme: Theme): void {
  if (theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
}

export function setTheme(theme: Theme): void {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* 隐私模式下忽略写入失败 */
  }
  applyTheme(theme);
  window.dispatchEvent(new CustomEvent<Theme>(THEME_PREFERENCE_EVENT,{detail:theme}));
}

export function toggleTheme(): Theme {
  const next: Theme = getTheme() === 'light' ? 'dark' : 'light';
  setTheme(next);
  return next;
}
