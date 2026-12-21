import ThemeSection from './appearance/ThemeSection';
import LayoutSection from './appearance/LayoutSection';
import SidebarSection from './appearance/SidebarSection';
import FontsSection from './appearance/FontsSection';
import ArticleSection from './appearance/ArticleSection';
import ExtrasSection from './appearance/ExtrasSection';
import { Palette, Layout as LayoutIcon, PanelLeft, Type, FileCode2, Sliders, FolderCog, Save, RotateCcw, Download, Upload, Loader2, ExternalLink, RefreshCw, AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react';
import { type AppearanceSettings, DEFAULT_SETTINGS, PREVIEW_FONT_MAP, mergeWithDefaults } from './appearance/settings';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { getAuthToken } from '../config/api';
import { useToast } from '../components/useToast';
import './Appearance.css';

type TabKey = 'theme' | 'layout' | 'sidebar' | 'fonts' | 'article' | 'extras' | 'manage';

const SECTION_META: Record<
  TabKey,
  { title: string; subtitle: string; icon: typeof Palette }
> = {
  theme: {
    title: '配色与背景',
    subtitle: '配置 Material 3 种子色相、调色风格、背景纹理与 Banner 横幅壁纸',
    icon: Palette,
  },
  layout: {
    title: '页面与列表布局',
    subtitle: '控制页框总宽、正文阅读宽度、顶栏对齐、卡片圆角与首页文章排版',
    icon: LayoutIcon,
  },
  sidebar: {
    title: '侧栏与卡片',
    subtitle: '可视化开关、排序并分配 Shirone 全部 9 张侧边栏卡片',
    icon: PanelLeft,
  },
  fonts: {
    title: '字体与排版',
    subtitle: '独立切换中文字体、英文字体与代码块字体，支持本地内置、CDN 与自定义上传',
    icon: Type,
  },
  article: {
    title: '文章与代码块',
    subtitle: '设置 Expressive Code 代码主题、行号、版权声明与文末探索推荐',
    icon: FileCode2,
  },
  extras: {
    title: '交互与页脚',
    subtitle: '管理建站日期、悬浮按钮、右键菜单、访客面板权限与页脚/CSS 扩展',
    icon: Sliders,
  },
  manage: {
    title: '个性化配置管理',
    subtitle: '集中处理老访客缓存推送、全量配置导入/导出与全局一键重置',
    icon: FolderCog,
  },
};

function authConfig() {
  const token = getAuthToken();
  return {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    withCredentials: true,
  };
}

export default function Appearance() {
  const [searchParams] = useSearchParams();
  const tabParam = searchParams.get('tab') as TabKey | null;
  const activeTab: TabKey = tabParam && tabParam in SECTION_META ? tabParam : 'theme';

  const [settings, setSettings] = useState<AppearanceSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [showJsonSnapshot, setShowJsonSnapshot] = useState(false);

  const importInputRef = useRef<HTMLInputElement>(null);
  const toast = useToast();

  // 在后台「字体与排版」页动态加载预览用字体（含本地字体和 CDN 字体）
  useEffect(() => {
    if (activeTab !== 'fonts') return;
    const styleId = 'appearance-live-font-preview';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    const rules: string[] = [];
    const linksToLoad = new Set<string>();
    const activePresets = [
      settings.fonts.cjkPreset,
      settings.fonts.latinPreset,
      settings.fonts.monoPreset,
    ];
    for (const key of activePresets) {
      const info = PREVIEW_FONT_MAP[key];
      if (!info) continue;
      if (info.stylesheet) linksToLoad.add(info.stylesheet);
      if (info.localUrl) {
        const fam = info.family.replace(/^"|"$/g, '');
        rules.push(
          `@font-face{font-family:"${fam}";src:url("${info.localUrl}") format("${info.localFormat || 'truetype'}");font-display:swap;}`,
        );
      }
    }
    const customPairs: Array<[string, string, string]> = [
      [settings.fonts.cjkPreset, settings.fonts.cjkCustomName || 'PreviewCustomCJK', settings.fonts.cjkCustomUrl],
      [settings.fonts.latinPreset, settings.fonts.latinCustomName || 'PreviewCustomLatin', settings.fonts.latinCustomUrl],
      [settings.fonts.monoPreset, settings.fonts.monoCustomName || 'PreviewCustomMono', settings.fonts.monoCustomUrl],
    ];
    for (const [preset, name, url] of customPairs) {
      if (preset === 'custom' && url.trim()) {
        rules.push(`@font-face{font-family:"${name.replace(/"/g, '')}";src:url("${url.trim()}");font-display:swap;}`);
      }
    }
    styleEl.textContent = rules.join('\n');

    linksToLoad.forEach((href) => {
      if (document.querySelector(`link[data-appearance-font="${href}"]`)) return;
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.dataset.appearanceFont = href;
      document.head.appendChild(link);
    });
  }, [
    activeTab,
    settings.fonts.cjkPreset,
    settings.fonts.cjkCustomName,
    settings.fonts.cjkCustomUrl,
    settings.fonts.latinPreset,
    settings.fonts.latinCustomName,
    settings.fonts.latinCustomUrl,
    settings.fonts.monoPreset,
    settings.fonts.monoCustomName,
    settings.fonts.monoCustomUrl,
  ]);

  useEffect(() => {
    const controller = new AbortController();
    const loadAppearance = async () => {
      setLoading(true);
      try {
        const res = await axios.get('/api/v1/site-config/appearance', { ...authConfig(), signal: controller.signal });
        setSettings(mergeWithDefaults(res.data?.settings ?? res.data?.appearance_settings));
      } catch (err) {
        if (controller.signal.aborted) return;
        console.error('加载博客个性化配置失败:', err);
        toast.error('加载个性化配置失败，已显示默认值');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void loadAppearance();
    return () => controller.abort();
  }, [toast]);

  const persistSettings = async (
    nextSettings: AppearanceSettings,
    options?: { resetVisitorCache?: boolean; successMessage?: string },
  ) => {
    setSaving(true);
    try {
      const res = await axios.put(
        '/api/v1/site-config/appearance',
        {
          settings: nextSettings,
          reset_visitor_cache: Boolean(options?.resetVisitorCache),
        },
        authConfig(),
      );
      setSettings(mergeWithDefaults(res.data?.settings ?? res.data?.appearance_settings));
      toast.success(options?.successMessage || '配置已保存，刷新前台立即生效');
    } catch (err) {
      console.error('保存个性化配置失败:', err);
      toast.error('保存失败，请检查后端服务状态');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = () => {
    void persistSettings(settings, {
      successMessage: `「${SECTION_META[activeTab].title}」已保存，刷新前台立即生效`,
    });
  };

  /** 仅恢复当前板块默认（不影响其它板块配置） */
  const handleResetCurrentSection = () => {
    const title = SECTION_META[activeTab].title;
    if (!window.confirm(`确认仅将「${title}」恢复为默认设置？其它个性化板块的配置将完全保留。`)) {
      return;
    }
    let next: AppearanceSettings = settings;
    if (activeTab === 'theme') {
      next = {
        ...settings,
        theme: { ...DEFAULT_SETTINGS.theme },
        banner: { ...DEFAULT_SETTINGS.banner },
      };
    } else if (activeTab === 'layout') {
      next = { ...settings, layout: { ...DEFAULT_SETTINGS.layout } };
    } else if (activeTab === 'sidebar') {
      next = {
        ...settings,
        sidebar: {
          ...DEFAULT_SETTINGS.sidebar,
          widgets: DEFAULT_SETTINGS.sidebar.widgets.map((w) => ({ ...w })),
        },
      };
    } else if (activeTab === 'fonts') {
      next = { ...settings, fonts: { ...DEFAULT_SETTINGS.fonts } };
    } else if (activeTab === 'article') {
      next = { ...settings, article: { ...DEFAULT_SETTINGS.article } };
    } else if (activeTab === 'extras') {
      next = {
        ...settings,
        extras: {
          ...DEFAULT_SETTINGS.extras,
          visitorPanel: { ...DEFAULT_SETTINGS.extras.visitorPanel },
        },
      };
    }
    setSettings(next);
    toast.info(`已重置「${title}」为默认值，点击「保存配置」后写入数据库`);
  };

  /** 在「配置管理」板块中：重置全部 6 个板块并写入数据库 */
  const handleResetAllSections = async () => {
    if (
      !window.confirm(
        '确认要重置全部 6 个个性化板块（配色、布局、侧栏、字体、文章、交互与页脚）并立即保存？建议先导出 JSON 备份。',
      )
    ) {
      return;
    }
    const fresh: AppearanceSettings = {
      ...DEFAULT_SETTINGS,
      version: settings.version,
      sidebar: {
        ...DEFAULT_SETTINGS.sidebar,
        widgets: DEFAULT_SETTINGS.sidebar.widgets.map((w) => ({ ...w })),
      },
      extras: {
        ...DEFAULT_SETTINGS.extras,
        visitorPanel: { ...DEFAULT_SETTINGS.extras.visitorPanel },
      },
    };
    await persistSettings(fresh, {
      resetVisitorCache: true,
      successMessage: '已重置全部个性化样式并推送给访客，刷新前台立即生效',
    });
  };

  const handlePushToVisitors = async () => {
    await persistSettings(settings, {
      resetVisitorCache: true,
      successMessage: '已递增版本号并推送最新默认外观给老访客',
    });
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `eysnter-appearance-v${settings.version}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('已导出完整个性化配置 JSON');
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const merged = mergeWithDefaults(parsed);
      await persistSettings(merged, {
        resetVisitorCache: true,
        successMessage: '已导入 JSON 配置并保存，刷新前台立即生效',
      });
    } catch {
      toast.error('JSON 文件格式无效，导入失败');
    }
  };

  const uploadAsset = async (
    file: File,
    kind: 'banner' | 'font',
    key: string,
    onDone: (url: string) => void,
  ) => {
    setUploadingKey(key);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await axios.post(
        `/api/v1/site-config/appearance/upload-asset?kind=${kind}`,
        form,
        {
          ...authConfig(),
          headers: {
            ...(authConfig().headers || {}),
            'Content-Type': 'multipart/form-data',
          },
        },
      );
      if (res.data?.url) {
        onDone(res.data.url);
        toast.success(kind === 'font' ? '字体上传成功，保存后前台生效' : '壁纸上传成功');
      }
    } catch (err: unknown) {
      const detail = axios.isAxiosError(err) ? err.response?.data?.detail : '';
      toast.error(detail || '文件上传失败');
    } finally {
      setUploadingKey(null);
    }
  };

  if (loading) {
    return (
      <div className="appearance-page">
        <div className="wc-card appearance-section" style={{ alignItems: 'center', padding: '3rem' }}>
          <Loader2 size={28} className="spin" />
          <span>正在加载博客个性化配置...</span>
        </div>
      </div>
    );
  }

  const currentMeta = SECTION_META[activeTab];
  const HeaderIcon = currentMeta.icon;

  return (
    <div className="appearance-page">
      {/* 独立板块页头（无重复横向导航栏） */}
      <div className="wc-card appearance-header">
        <div className="appearance-header-left">
          <div className="appearance-title-row">
            <HeaderIcon size={20} color="#db2777" />
            <h1>{currentMeta.title}</h1>
            <span className="appearance-ver-pill">版本 v{settings.version}</span>
          </div>
          <p className="appearance-subtitle">{currentMeta.subtitle}</p>
        </div>

        <div className="appearance-header-actions">
          {activeTab !== 'manage' && (
            <button
              type="button"
              className="appearance-btn"
              onClick={handleResetCurrentSection}
              title="仅重置当前板块，不影响其它个性化设置"
            >
              <RotateCcw size={15} />
              恢复本板块默认
            </button>
          )}
          <a
            href="http://127.0.0.1:13471/"
            target="_blank"
            rel="noopener noreferrer"
            className="appearance-btn"
            style={{ textDecoration: 'none' }}
          >
            <ExternalLink size={15} />
            预览前台
          </a>
          {activeTab !== 'manage' && (
            <button type="button" className="appearance-btn primary" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 size={15} className="spin" /> : <Save size={15} />}
              {saving ? '保存中...' : '保存配置'}
            </button>
          )}
        </div>
      </div>

      {/* 1. 配色与背景 */}
      {activeTab === 'theme' && <ThemeSection settings={settings} setSettings={setSettings} uploadingKey={uploadingKey} uploadAsset={uploadAsset} />}

      {/* 2. 页面与列表布局 */}
      {activeTab === 'layout' && <LayoutSection settings={settings} setSettings={setSettings} />}

      {/* 3. 侧栏与卡片 */}
      {activeTab === 'sidebar' && <SidebarSection settings={settings} setSettings={setSettings} />}

      {/* 4. 字体与排版 */}
      {activeTab === 'fonts' && <FontsSection settings={settings} setSettings={setSettings} uploadingKey={uploadingKey} uploadAsset={uploadAsset} />}

      {/* 5. 文章与代码块 */}
      {activeTab === 'article' && <ArticleSection settings={settings} setSettings={setSettings} />}

      {/* 6. 交互与页脚 */}
      {activeTab === 'extras' && <ExtrasSection settings={settings} setSettings={setSettings} />}

      {/* 7. 配置管理（全局导出、导入、推送老访客、重置全部样式） */}
      {activeTab === 'manage' && (
        <>
          <div className="wc-card appearance-section">
            <h2 className="appearance-section-title">
              <FolderCog size={18} />
              全局同步与备份恢复
            </h2>

            <div className="appearance-manage-card">
              <div className="appearance-manage-info">
                <strong>推送最新外观给老访客（当前版本 v{settings.version}）</strong>
                <span>
                  曾用前台右上角调色盘自定义过主题的老访客，浏览器本地会缓存旧配色/布局。点击推送后会递增配置版本号，老访客下次刷新将自动同步为你最新设定的全站默认外观。
                </span>
              </div>
              <button
                type="button"
                className="appearance-btn primary"
                disabled={saving}
                onClick={handlePushToVisitors}
              >
                {saving ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />}
                立即推送给老访客
              </button>
            </div>

            <div className="appearance-manage-card">
              <div className="appearance-manage-info">
                <strong>导出完整配置 (JSON 备份)</strong>
                <span>
                  将全部 6 个板块（配色与背景、页面与布局、侧栏与卡片、字体与排版、文章与代码、交互与页脚）打包导出为 JSON 文件，方便随时归档或迁移。
                </span>
              </div>
              <button type="button" className="appearance-btn" onClick={handleExportJson}>
                <Download size={15} />
                导出 JSON 配置
              </button>
            </div>

            <div className="appearance-manage-card">
              <div className="appearance-manage-info">
                <strong>导入配置 (JSON 恢复)</strong>
                <span>
                  选择之前导出的 JSON 配置文件，一键恢复全部 6 个板块的个性化设置并自动保存写入 MySQL。
                </span>
              </div>
              <button
                type="button"
                className="appearance-btn"
                disabled={saving}
                onClick={() => importInputRef.current?.click()}
              >
                <Upload size={15} />
                选择 JSON 导入
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void handleImportJson(f);
                }}
              />
            </div>
          </div>

          <div className="wc-card appearance-section">
            <h2 className="appearance-section-title" style={{ color: '#dc2626' }}>
              <AlertTriangle size={18} />
              全局重置（危险操作）
            </h2>

            <div className="appearance-manage-card danger-zone">
              <div className="appearance-manage-info">
                <strong>重置全部个性化样式</strong>
                <span>
                  一次性将全部 6 个板块（配色、壁纸、布局宽度、侧栏卡片、字体排版、代码主题、交互与页脚）恢复为 Shirone 初始默认并立即保存。如只想重置单个板块，请前往对应板块点击「恢复本板块默认」。
                </span>
              </div>
              <button
                type="button"
                className="appearance-btn danger"
                disabled={saving}
                onClick={handleResetAllSections}
              >
                <RotateCcw size={15} />
                重置全部类别样式
              </button>
            </div>
          </div>

          <div className="wc-card appearance-section">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
              <h2 className="appearance-section-title" style={{ borderBottom: 'none', paddingBottom: 0 }}>
                当前生效配置快照 (JSON)
              </h2>
              <button
                type="button"
                className="appearance-btn"
                onClick={() => setShowJsonSnapshot((v) => !v)}
              >
                {showJsonSnapshot ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                {showJsonSnapshot ? '收起 JSON' : '展开查看 JSON'}
              </button>
            </div>
            {showJsonSnapshot && (
              <pre className="appearance-json-box">{JSON.stringify(settings, null, 2)}</pre>
            )}
          </div>
        </>
      )}
    </div>
  );
}
