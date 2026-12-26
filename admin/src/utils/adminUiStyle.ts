import axios from 'axios';
import { getAuthToken } from '../config/api';
import { applyTheme,setTheme } from './theme';
import { applyHue,setHue } from './hue';

export type AdminBgMode = 'default' | 'custom' | 'gradient';
export type AdminCardRadius = 'compact' | 'standard' | 'soft';
export type AdminIslandPosition = 'top-right' | 'top-center' | 'hidden';
export type AdminContentWidth = 'standard' | 'wide' | 'full';
export type AdminDensity = 'comfortable' | 'compact';
export type AdminLayoutMode = 'cozy' | 'paper-island';
export type AdminCozyPalette = 'latte' | 'mint' | 'peach';
export type AdminCozyNavStyle = 'notebook' | 'dock';

export interface AdminUiStyle {
  layoutMode: AdminLayoutMode;
  cozyPalette: AdminCozyPalette;
  cozyNavStyle: AdminCozyNavStyle;
  bgMode: AdminBgMode;
  bgCustomUrl: string;
  bgOverlayOpacity: number;
  bgBlur: number;
  bgDrift: boolean;
  cardOpacity: number;
  cardBlur: number;
  cardRadius: AdminCardRadius;
  islandPosition: AdminIslandPosition;
  contentMaxWidth: AdminContentWidth;
  density: AdminDensity;
  sidebarDefaultExpanded: boolean;
  defaultTheme: 'follow' | 'light' | 'dark';
  defaultHue: number | null;
}

export const DEFAULT_ADMIN_UI_STYLE: AdminUiStyle = {
  layoutMode: 'cozy',
  cozyPalette: 'peach',
  cozyNavStyle: 'notebook',
  bgMode: 'default',
  bgCustomUrl: '',
  bgOverlayOpacity: 0,
  bgBlur: 0,
  bgDrift: false,
  cardOpacity: 84,
  cardBlur: 12,
  cardRadius: 'standard',
  islandPosition: 'top-right',
  contentMaxWidth: 'wide',
  density: 'comfortable',
  sidebarDefaultExpanded: true,
  defaultTheme: 'follow',
  defaultHue: null,
};

export const ADMIN_UI_STYLE_KEY = 'eysnter-admin-ui-style-v1';
export const ADMIN_UI_STYLE_EVENT = 'eysnter-admin-ui-style-change';

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

export function normalizeAdminUiStyle(raw: unknown): AdminUiStyle {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  // Legacy retired styles stay on Cozy; Paper Island is a separate opt-in shell.
  const layoutMode: AdminLayoutMode = obj.layoutMode === 'paper-island' ? 'paper-island' : 'cozy';
  const cozyPalette: AdminCozyPalette =
    obj.cozyPalette === 'latte' || obj.cozyPalette === 'mint' || obj.cozyPalette === 'peach'
      ? obj.cozyPalette
      : DEFAULT_ADMIN_UI_STYLE.cozyPalette;
  const cozyNavStyle: AdminCozyNavStyle =
    obj.cozyNavStyle === 'notebook' || obj.cozyNavStyle === 'dock'
      ? obj.cozyNavStyle
      : DEFAULT_ADMIN_UI_STYLE.cozyNavStyle;
  const bgMode: AdminBgMode =
    obj.bgMode === 'custom' || obj.bgMode === 'gradient' || obj.bgMode === 'default'
      ? obj.bgMode
      : DEFAULT_ADMIN_UI_STYLE.bgMode;
  const cardRadius: AdminCardRadius =
    obj.cardRadius === 'compact' || obj.cardRadius === 'standard' || obj.cardRadius === 'soft'
      ? obj.cardRadius
      : DEFAULT_ADMIN_UI_STYLE.cardRadius;
  const islandPosition: AdminIslandPosition =
    obj.islandPosition === 'top-right' ||
    obj.islandPosition === 'top-center' ||
    obj.islandPosition === 'hidden'
      ? obj.islandPosition
      : DEFAULT_ADMIN_UI_STYLE.islandPosition;
  const contentMaxWidth: AdminContentWidth =
    obj.contentMaxWidth === 'standard' ||
    obj.contentMaxWidth === 'wide' ||
    obj.contentMaxWidth === 'full'
      ? obj.contentMaxWidth
      : DEFAULT_ADMIN_UI_STYLE.contentMaxWidth;
  const density: AdminDensity =
    obj.density === 'compact' || obj.density === 'comfortable'
      ? obj.density
      : DEFAULT_ADMIN_UI_STYLE.density;
  const defaultTheme: 'follow' | 'light' | 'dark' =
    obj.defaultTheme === 'light' || obj.defaultTheme === 'dark' || obj.defaultTheme === 'follow'
      ? obj.defaultTheme
      : 'follow';
  const defaultHue =
    obj.defaultHue === null || obj.defaultHue === undefined || obj.defaultHue === ''
      ? null
      : clampNumber(obj.defaultHue, 0, 360, 350);

  return {
    layoutMode,
    cozyPalette,
    cozyNavStyle,
    bgMode,
    bgCustomUrl: typeof obj.bgCustomUrl === 'string' ? obj.bgCustomUrl.trim() : '',
    bgOverlayOpacity: clampNumber(
      obj.bgOverlayOpacity,
      0,
      85,
      DEFAULT_ADMIN_UI_STYLE.bgOverlayOpacity,
    ),
    bgBlur: clampNumber(obj.bgBlur, 0, 24, DEFAULT_ADMIN_UI_STYLE.bgBlur),
    bgDrift: typeof obj.bgDrift === 'boolean' ? obj.bgDrift : DEFAULT_ADMIN_UI_STYLE.bgDrift,
    cardOpacity: clampNumber(obj.cardOpacity, 50, 98, DEFAULT_ADMIN_UI_STYLE.cardOpacity),
    cardBlur: clampNumber(obj.cardBlur, 0, 24, DEFAULT_ADMIN_UI_STYLE.cardBlur),
    cardRadius,
    islandPosition,
    contentMaxWidth,
    density,
    sidebarDefaultExpanded:
      typeof obj.sidebarDefaultExpanded === 'boolean'
        ? obj.sidebarDefaultExpanded
        : DEFAULT_ADMIN_UI_STYLE.sidebarDefaultExpanded,
    defaultTheme,
    defaultHue,
  };
}

export function getCachedAdminUiStyle(): AdminUiStyle {
  try {
    const raw = localStorage.getItem(ADMIN_UI_STYLE_KEY);
    if (raw) return normalizeAdminUiStyle(JSON.parse(raw));
  } catch {
    // 忽略本地存储异常
  }
  return { ...DEFAULT_ADMIN_UI_STYLE };
}

export function cacheAdminUiStyle(style:AdminUiStyle):void {
  try {localStorage.setItem(ADMIN_UI_STYLE_KEY,JSON.stringify(style));} catch {/* unavailable */}
}
let styleApplicationEpoch=0;

export function applyAdminUiStyle(
  input: AdminUiStyle,
  options?: { persistLocal?: boolean; applyColorTokens?: boolean },
): AdminUiStyle {
  const style = normalizeAdminUiStyle(input);
  const root = document.documentElement;
  styleApplicationEpoch++;

  const cardAlpha = +(style.cardOpacity / 100).toFixed(2);
  const glassAlpha = +Math.max(0.32, cardAlpha - 0.14).toFixed(2);
  const glassBlur = Math.max(2, Math.round(style.cardBlur * 0.85));

  root.style.setProperty('--admin-card-alpha', String(cardAlpha));
  root.style.setProperty('--admin-glass-alpha', String(glassAlpha));
  root.style.setProperty('--admin-card-blur', `${style.cardBlur}px`);
  root.style.setProperty('--admin-glass-blur', `${glassBlur}px`);
  root.style.setProperty('--admin-bg-blur', `${style.bgBlur}px`);
  root.style.setProperty('--admin-bg-overlay', String(+(style.bgOverlayOpacity / 100).toFixed(2)));

  if (style.bgMode === 'custom' && style.bgCustomUrl) {
    const safeUrl = style.bgCustomUrl.replace(/"/g, '\\"');
    root.style.setProperty('--admin-bg-image', `url("${safeUrl}")`);
  } else if (style.bgMode === 'gradient') {
    root.style.setProperty('--admin-bg-image', 'none');
  } else {
    root.style.setProperty('--admin-bg-image', 'none');
  }

  const radiusMap: Record<AdminCardRadius, { lg: string; xl: string }> = {
    compact: { lg: '10px', xl: '14px' },
    standard: { lg: '16px', xl: '22px' },
    soft: { lg: '22px', xl: '28px' },
  };
  root.style.setProperty('--admin-radius-lg', radiusMap[style.cardRadius].lg);
  root.style.setProperty('--admin-radius-xl', radiusMap[style.cardRadius].xl);

  const widthMap: Record<AdminContentWidth, string> = {
    standard: '1280px',
    wide: '1640px',
    full: '100%',
  };
  root.style.setProperty('--admin-content-max-width', widthMap[style.contentMaxWidth]);

  // keep the existing control token bridge, but select the independent shell separately
  root.dataset.adminMode = 'cozy';
  root.dataset.adminStyle = style.layoutMode;
  root.dataset.cozyPalette = style.cozyPalette;
  root.dataset.cozyNav = style.cozyNavStyle;
  root.dataset.adminBgMode = style.bgMode;
  root.dataset.adminBgDrift = style.bgDrift ? 'on' : 'off';
  root.dataset.adminDensity = style.density;
  root.dataset.adminIsland = style.islandPosition;

  if (options?.applyColorTokens) {
    if (style.defaultTheme === 'light' || style.defaultTheme === 'dark') {
      (options.persistLocal===false?applyTheme:setTheme)(style.defaultTheme);
    }
    if (typeof style.defaultHue === 'number') {
      (options.persistLocal===false?applyHue:setHue)(style.defaultHue);
    }
  }

  if (options?.persistLocal !== false) cacheAdminUiStyle(style);

  window.dispatchEvent(new CustomEvent<AdminUiStyle>(ADMIN_UI_STYLE_EVENT, { detail: style }));
  return style;
}

export async function initAdminUiStyle(): Promise<AdminUiStyle> {
  // 1. 先立即应用本地缓存，防止首屏闪烁
  const cached = getCachedAdminUiStyle();
  applyAdminUiStyle(cached, { persistLocal: false });
  const startedAt=styleApplicationEpoch;

  // 2. 通过公开站点配置接口同步已持久化的后台样式（登录页同样零 401 生效）
  try {
    const res = await axios.get('/api/v1/site-config/public', { withCredentials: true });
    const rawSettings = res.data?.appearance_settings ?? {};
    const serverAdminUi = rawSettings?.adminUi;
    if (serverAdminUi && typeof serverAdminUi === 'object') {
      const normalized = normalizeAdminUiStyle(serverAdminUi);
      if(startedAt!==styleApplicationEpoch)return getCachedAdminUiStyle();
      // 若用户尚未在本地手动切换主题/色相，则尊重服务端默认值
      const hasLocalTheme = Boolean(localStorage.getItem('witchcat-theme'));
      const hasLocalHue = Boolean(localStorage.getItem('witchcat-hue'));
      if (!hasLocalTheme && (normalized.defaultTheme === 'light' || normalized.defaultTheme === 'dark')) {
        setTheme(normalized.defaultTheme);
      }
      if (!hasLocalHue && typeof normalized.defaultHue === 'number') {
        setHue(normalized.defaultHue);
      }
      return applyAdminUiStyle(normalized, { persistLocal: true });
    }
  } catch {
    // 网络异常时保持本地缓存
  }
  return cached;
}

function authConfig() {
  const token = getAuthToken();
  return {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    withCredentials: true,
  };
}

let pendingSavePromise: Promise<AdminUiStyle> | null = null;

export async function fetchAdminUiStyleFromServer(): Promise<AdminUiStyle> {
  if (pendingSavePromise) {
    try {
      return await pendingSavePromise;
    } catch {
      // fall through to fresh fetch
    }
  }
  const res = await axios.get('/api/v1/site-config/appearance', authConfig());
  const rawSettings = res.data?.settings ?? res.data?.appearance_settings ?? {};
  return normalizeAdminUiStyle(rawSettings?.adminUi);
}

/** Save only explicitly confirmed fields. Serialize requests within this tab. */
export async function saveAdminUiStyleToServer(
  patch: Partial<AdminUiStyle>, options?:{apply?:boolean},
): Promise<AdminUiStyle> {
  const previous=pendingSavePromise;
  const task=(async()=>{
    if(previous)try{await previous}catch{/* retry only this new request */}
    const normalized=normalizeAdminUiStyle({...getCachedAdminUiStyle(),...patch});
    const selected=Object.fromEntries(Object.keys(patch).filter(key=>Object.hasOwn(DEFAULT_ADMIN_UI_STYLE,key)).map(key=>[key,normalized[key as keyof AdminUiStyle]]));
    if(!Object.keys(selected).length)return getCachedAdminUiStyle();
    const result=await axios.put('/api/v1/site-config/admin-ui',{patch:selected},authConfig());
    if(!result.data?.adminUi || typeof result.data.adminUi!=='object')throw Error('未确认后台样式保存结果');
    const saved=normalizeAdminUiStyle(result.data.adminUi);
    cacheAdminUiStyle(saved);
    if(options?.apply!==false)applyAdminUiStyle(saved,{persistLocal:false});
    return saved;
  })();
  pendingSavePromise=task;
  try{return await task;}finally{if(pendingSavePromise===task)pendingSavePromise=null;}
}