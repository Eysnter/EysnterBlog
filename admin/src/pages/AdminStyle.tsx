import { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import {
  Image as ImageIcon,
  Layout as LayoutIcon,
  Loader2,
  Palette,
  RotateCcw,
  Save,
  Sparkles,
  Upload,
  Undo2,
} from 'lucide-react';
import { getAuthToken } from '../config/api';
import { useToast } from '../components/useToast';
import { HUE_PRESETS, getHue, setHue } from '../utils/hue';
import { getTheme, setTheme } from '../utils/theme';
import {
  DEFAULT_ADMIN_UI_STYLE,
  applyAdminUiStyle,
  fetchAdminUiStyleFromServer,
  getCachedAdminUiStyle,
  saveAdminUiStyleToServer,
  type AdminBgMode,
  type AdminCardRadius,
  type AdminContentWidth,
  type AdminDensity,
  type AdminIslandPosition,
  type AdminUiStyle,
} from '../utils/adminUiStyle';
import AdminFontSettings from '../components/AdminFontSettings';
import './AdminStyle.css';

export default function AdminStyle() {
  const [style, setStyle] = useState<AdminUiStyle>(getCachedAdminUiStyle);
  const [savedSnapshot, setSavedSnapshot] = useState<AdminUiStyle>(getCachedAdminUiStyle);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [liveTheme, setLiveTheme] = useState<'light' | 'dark'>(getTheme);
  const [liveHue, setLiveHue] = useState<number>(getHue);
  const fileRef = useRef<HTMLInputElement>(null);
  const toast = useToast();

  useEffect(() => {
    let alive = true;
    fetchAdminUiStyleFromServer()
      .then((serverStyle) => {
        if (!alive) return;
        setStyle(serverStyle);
        setSavedSnapshot(serverStyle);
        applyAdminUiStyle(serverStyle, { persistLocal: true });
      })
      .catch(() => {
        // 保持本地缓存
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const isDirty = useMemo(
    () => JSON.stringify(style) !== JSON.stringify(savedSnapshot),
    [style, savedSnapshot],
  );

  // 任何项变动都实时预览（不写入 localStorage，保存后正式持久化）
  const updateStyle = (patch: Partial<AdminUiStyle>) => {
    const next = { ...style, ...patch };
    setStyle(next);
    applyAdminUiStyle(next, { persistLocal: false });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const saved = await saveAdminUiStyleToServer(style);
      setStyle(saved);
      setSavedSnapshot(saved);
      toast.success('后台样式已保存并生效');
    } catch {
      toast.error('保存失败，请检查后端连接');
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    setStyle(savedSnapshot);
    applyAdminUiStyle(savedSnapshot, { persistLocal: true });
    toast.info('已放弃未保存修改');
  };

  const handleReset = () => {
    const next = { ...DEFAULT_ADMIN_UI_STYLE };
    setStyle(next);
    applyAdminUiStyle(next, { persistLocal: false });
    toast.info('已恢复默认预览，点击保存后写入数据库');
  };

  const handleUploadWallpaper = async (file: File) => {
    setUploading(true);
    try {
      const token = getAuthToken();
      const form = new FormData();
      form.append('file', file);
      const res = await axios.post('/api/v1/site-config/appearance/upload-asset?kind=banner', form, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'Content-Type': 'multipart/form-data',
        },
        withCredentials: true,
      });
      if (res.data?.url) {
        updateStyle({ bgMode: 'custom', bgCustomUrl: res.data.url });
        toast.success('壁纸已上传并预览');
      }
    } catch {
      toast.error('壁纸上传失败');
    } finally {
      setUploading(false);
    }
  };

  const handleApplyThemeNow = (mode: 'follow' | 'light' | 'dark') => {
    updateStyle({ defaultTheme: mode });
    if (mode === 'light' || mode === 'dark') {
      setTheme(mode);
      setLiveTheme(mode);
    }
  };

  const handleApplyHueNow = (hueValue: number) => {
    setHue(hueValue);
    setLiveHue(hueValue);
    updateStyle({ defaultHue: hueValue });
  };

  if (loading) {
    return (
      <div className="wc-page admin-style-page">
        <header className="wc-page-header">
          <div className="wc-page-heading">
            <span className="wc-accent-bar" />
            <div>
              <h1 className="wc-page-title">后台样式</h1>
              <p className="wc-page-subtitle">控制后台壁纸、毛玻璃、配色与布局</p>
            </div>
          </div>
        </header>
        <AdminFontSettings />
        <div className="wc-loading" style={{ minHeight: '10rem' }}>
          <Loader2 size={18} className="wc-spinner" /> 加载中...
        </div>
      </div>
    );
  }

  return (
    <div className="wc-page admin-style-page">
      <header className="wc-page-header">
        <div className="wc-page-heading">
          <span className="wc-accent-bar" />
          <div>
            <h1 className="wc-page-title">后台样式</h1>
            <p className="wc-page-subtitle">实时预览后台壁纸、毛玻璃、配色与布局</p>
          </div>
        </div>
        <div className="wc-page-actions">
          <button type="button" className="wc-btn wc-btn-secondary" onClick={handleReset}>
            <RotateCcw size={14} /> 恢复默认
          </button>
          <button
            type="button"
            className="wc-btn wc-btn-primary"
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? <Loader2 size={14} className="wc-spinner" /> : <Save size={14} />}
            {saving ? '保存中...' : '保存样式'}
          </button>
        </div>
      </header>

      <AdminFontSettings />
      <div className="admin-style-grid">
        {/* 1. 背景与壁纸 */}
        <section className="wc-card admin-style-card">
          <h2 className="admin-style-card-title">
            <ImageIcon size={17} /> 背景与壁纸
          </h2>

          <div className="admin-style-seg" role="radiogroup" aria-label="背景模式">
            {(
              [
                { value: 'default', label: '默认插画' },
                { value: 'custom', label: '自定义壁纸' },
                { value: 'gradient', label: '纯色渐变' },
              ] as { value: AdminBgMode; label: string }[]
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`admin-style-seg-btn ${style.bgMode === opt.value ? 'active' : ''}`}
                onClick={() => updateStyle({ bgMode: opt.value })}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {style.bgMode === 'custom' && (
            <div className="admin-style-upload-row">
              <input
                type="text"
                className="wc-input"
                placeholder="输入壁纸图片 URL，或点击右侧上传..."
                value={style.bgCustomUrl}
                onChange={(e) => updateStyle({ bgCustomUrl: e.target.value })}
              />
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadWallpaper(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                className="wc-btn wc-btn-secondary"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
              >
                {uploading ? <Loader2 size={14} className="wc-spinner" /> : <Upload size={14} />}
                上传图片
              </button>
            </div>
          )}

          <div className="admin-style-slider-row">
            <div className="admin-style-slider-head">
              <span>背景遮罩浓度</span>
              <strong>{style.bgOverlayOpacity}%</strong>
            </div>
            <input
              type="range"
              min={0}
              max={80}
              step={2}
              value={style.bgOverlayOpacity}
              onChange={(e) => updateStyle({ bgOverlayOpacity: Number(e.target.value) })}
            />
          </div>

          <div className="admin-style-slider-row">
            <div className="admin-style-slider-head">
              <span>背景虚化程度</span>
              <strong>{style.bgBlur} px</strong>
            </div>
            <input
              type="range"
              min={0}
              max={20}
              step={1}
              value={style.bgBlur}
              onChange={(e) => updateStyle({ bgBlur: Number(e.target.value) })}
            />
          </div>

          <label className="admin-style-toggle-row">
            <div>
              <strong>背景缓慢漂移动效</strong>
              <span>关闭后背景静止，可降低 GPU 占用</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={style.bgDrift}
              className={`admin-style-switch ${style.bgDrift ? 'on' : ''}`}
              onClick={() => updateStyle({ bgDrift: !style.bgDrift })}
            />
          </label>
        </section>

        {/* 2. 毛玻璃与卡片 */}
        <section className="wc-card admin-style-card">
          <h2 className="admin-style-card-title">
            <Sparkles size={17} /> 毛玻璃与卡片质感
          </h2>

          <div className="admin-style-slider-row">
            <div className="admin-style-slider-head">
              <span>卡片不透明度</span>
              <strong>{style.cardOpacity}%</strong>
            </div>
            <input
              type="range"
              min={55}
              max={98}
              step={1}
              value={style.cardOpacity}
              onChange={(e) => updateStyle({ cardOpacity: Number(e.target.value) })}
            />
            <span className="admin-style-hint">数值越高文字越清晰，建议 80%–92%</span>
          </div>

          <div className="admin-style-slider-row">
            <div className="admin-style-slider-head">
              <span>毛玻璃模糊强度</span>
              <strong>{style.cardBlur} px</strong>
            </div>
            <input
              type="range"
              min={0}
              max={24}
              step={1}
              value={style.cardBlur}
              onChange={(e) => updateStyle({ cardBlur: Number(e.target.value) })}
            />
          </div>

          <div className="admin-style-field">
            <label>卡片圆角风格</label>
            <div className="admin-style-seg">
              {(
                [
                  { value: 'compact', label: '利落 (10px)' },
                  { value: 'standard', label: '标准 (16px)' },
                  { value: 'soft', label: '柔和 (22px)' },
                ] as { value: AdminCardRadius; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`admin-style-seg-btn ${style.cardRadius === opt.value ? 'active' : ''}`}
                  onClick={() => updateStyle({ cardRadius: opt.value })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 3. 配色与明暗 */}
        <section className="wc-card admin-style-card">
          <h2 className="admin-style-card-title">
            <Palette size={17} /> 配色与明暗主题
          </h2>

          <div className="admin-style-field">
            <label>后台明暗模式（当前：{liveTheme === 'dark' ? '深色' : '浅色'}）</label>
            <div className="admin-style-seg">
              {(
                [
                  { value: 'light', label: '浅色模式' },
                  { value: 'dark', label: '深色模式' },
                  { value: 'follow', label: '保持本地选择' },
                ] as { value: 'follow' | 'light' | 'dark'; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`admin-style-seg-btn ${style.defaultTheme === opt.value ? 'active' : ''}`}
                  onClick={() => handleApplyThemeNow(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="admin-style-field">
            <label>主题色相（当前：{liveHue}°）</label>
            <div className="admin-style-hue-presets">
              {HUE_PRESETS.map((preset) => (
                <button
                  key={preset.hue}
                  type="button"
                  className={`admin-style-hue-chip ${liveHue === preset.hue ? 'active' : ''}`}
                  onClick={() => handleApplyHueNow(preset.hue)}
                >
                  <span
                    className="admin-style-hue-dot"
                    style={{ background: `hsl(${preset.hue}, 65%, 56%)` }}
                  />
                  {preset.name}
                </button>
              ))}
            </div>
            <input
              type="range"
              min={0}
              max={360}
              value={liveHue}
              onChange={(e) => handleApplyHueNow(Number(e.target.value))}
              className="admin-style-hue-bar"
            />
          </div>
        </section>

        {/* 4. 布局与悬浮球 */}
        <section className="wc-card admin-style-card">
          <h2 className="admin-style-card-title">
            <LayoutIcon size={17} /> 布局与快捷球
          </h2>

          <div className="admin-style-field">
            <label>快捷悬浮球位置</label>
            <div className="admin-style-seg">
              {(
                [
                  { value: 'top-right', label: '右上角避让' },
                  { value: 'top-center', label: '顶部居中' },
                  { value: 'hidden', label: '隐藏悬浮球' },
                ] as { value: AdminIslandPosition; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`admin-style-seg-btn ${style.islandPosition === opt.value ? 'active' : ''}`}
                  onClick={() => updateStyle({ islandPosition: opt.value })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <span className="admin-style-hint">默认停靠右上角，不再遮挡页面标题；也支持按住拖拽</span>
          </div>

          <div className="admin-style-field">
            <label>内容区最大宽度</label>
            <div className="admin-style-seg">
              {(
                [
                  { value: 'standard', label: '标准 1280px' },
                  { value: 'wide', label: '宽屏 1640px' },
                  { value: 'full', label: '全宽撑满' },
                ] as { value: AdminContentWidth; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`admin-style-seg-btn ${style.contentMaxWidth === opt.value ? 'active' : ''}`}
                  onClick={() => updateStyle({ contentMaxWidth: opt.value })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="admin-style-field">
            <label>界面留白密度</label>
            <div className="admin-style-seg">
              {(
                [
                  { value: 'comfortable', label: '舒适留白' },
                  { value: 'compact', label: '紧凑高效' },
                ] as { value: AdminDensity; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`admin-style-seg-btn ${style.density === opt.value ? 'active' : ''}`}
                  onClick={() => updateStyle({ density: opt.value })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <label className="admin-style-toggle-row">
            <div>
              <strong>进入后台默认展开侧边栏</strong>
              <span>关闭后进入后台默认以极简图标栏展示</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={style.sidebarDefaultExpanded}
              className={`admin-style-switch ${style.sidebarDefaultExpanded ? 'on' : ''}`}
              onClick={() =>
                updateStyle({ sidebarDefaultExpanded: !style.sidebarDefaultExpanded })
              }
            />
          </label>
        </section>
      </div>

      {/* 底部浮动未保存提醒条 */}
      {isDirty && (
        <div className="wc-floating-savebar" role="status" aria-live="polite">
          <span className="wc-floating-savebar-dot" />
          <span className="wc-floating-savebar-text">后台样式有未保存修改（当前为实时预览）</span>
          <div className="wc-floating-savebar-actions">
            <button type="button" className="wc-btn wc-btn-secondary" onClick={handleDiscard}>
              <Undo2 size={14} /> 放弃
            </button>
            <button
              type="button"
              className="wc-btn wc-btn-primary"
              onClick={handleSave}
              disabled={saving}
            >
              {saving ? <Loader2 size={14} className="wc-spinner" /> : <Save size={14} />}
              {saving ? '保存中...' : '保存样式'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
