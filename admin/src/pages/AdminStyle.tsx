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
  ADMIN_UI_STYLE_EVENT,
  DEFAULT_ADMIN_UI_STYLE,
  applyAdminUiStyle,
  fetchAdminUiStyleFromServer,
  getCachedAdminUiStyle,
  saveAdminUiStyleToServer,
  type AdminBgMode,
  type AdminCardRadius,
  type AdminContentWidth,
  type AdminCozyNavStyle,
  type AdminCozyPalette,
  type AdminDensity,
  type AdminUiStyle,
} from '../utils/adminUiStyle';
import AdminFontSettings from '../components/AdminFontSettings';
import { PaletteSwatchDot } from '../components/CozyIcons';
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
  const internalUpdateRef = useRef(false);
  const toast = useToast();

  useEffect(() => {
    const onExternalStyle = (ev: Event) => {
      if (internalUpdateRef.current) return;
      const detail = (ev as CustomEvent<AdminUiStyle>).detail;
      if (!detail) return;
      setStyle(detail);
      setSavedSnapshot(detail);
    };
    window.addEventListener(ADMIN_UI_STYLE_EVENT, onExternalStyle);
    return () => window.removeEventListener(ADMIN_UI_STYLE_EVENT, onExternalStyle);
  }, []);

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

  // 色板与导航位置立即应用并保存。
  const updateModeImmediately = async (patch: Partial<AdminUiStyle>, label: string) => {
    const next = { ...style, ...patch };
    const saveTask = saveAdminUiStyleToServer(next);
    setStyle(next);
    setSavedSnapshot(next);
    internalUpdateRef.current = true;
    applyAdminUiStyle(next, { persistLocal: true });
    internalUpdateRef.current = false;
    try {
      const saved = await saveTask;
      setStyle(saved);
      setSavedSnapshot(saved);
      toast.success(label);
    } catch {
      toast.error('同步到服务器失败，当前已在本地生效');
    }
  };

  // 任何项变动都实时预览（不写入 localStorage，保存后正式持久化）
  const updateStyle = (patch: Partial<AdminUiStyle>) => {
    const next = { ...style, ...patch };
    setStyle(next);
    internalUpdateRef.current = true;
    applyAdminUiStyle(next, { persistLocal: false });
    internalUpdateRef.current = false;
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

      {/* 0. 双形态后台外壳与 Cozy 手账皮肤（置顶显示） */}
      <section className="wc-card admin-style-card" style={{ marginBottom: 16 }}>
        <h2 className="admin-style-card-title">
          <Sparkles size={17} /> Cozy 手账工作台
        </h2>
        <p className="admin-style-hint">在同一套手账工作台中自定义柔彩色板和导航位置。</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, marginTop: 14 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6, color: 'var(--text-secondary)' }}>
                柔彩色板
              </div>
              <div className="admin-style-seg" role="radiogroup" aria-label="Cozy 柔彩色板">
                {(
                  [
                    { value: 'peach', label: '樱花轻氧' },
                    { value: 'latte', label: '奶油拿铁' },
                    { value: 'mint', label: '森屿薄荷' },
                  ] as { value: AdminCozyPalette; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`admin-style-seg-btn ${style.cozyPalette === opt.value ? 'active' : ''}`}
                    onClick={() => void updateModeImmediately({ cozyPalette: opt.value }, `已切换色板：${opt.label}`)}
                  >
                    <PaletteSwatchDot palette={opt.value} size={11} />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6, color: 'var(--text-secondary)' }}>
                主导航位置
              </div>
              <div className="admin-style-seg" role="radiogroup" aria-label="Cozy 主导航风格">
                {(
                  [
                    { value: 'notebook', label: '顶部轻盈导航栏' },
                    { value: 'dock', label: '底部悬浮胶囊 Dock' },
                  ] as { value: AdminCozyNavStyle; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`admin-style-seg-btn ${style.cozyNavStyle === opt.value ? 'active' : ''}`}
                    onClick={() => void updateModeImmediately({ cozyNavStyle: opt.value }, `已切换主导航：${opt.label}`)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
      </section>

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
                { value: 'default', label: '主题柔光' },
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
            <LayoutIcon size={17} /> 布局与显示密度
          </h2>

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
