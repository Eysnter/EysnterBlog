import { useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { Moon, Plus, RotateCcw, RotateCw, Sparkles, Sun } from 'lucide-react';
import {
  DEFAULT_ISLAND_SETTINGS,
  type IslandAccentId,
  type IslandCardPatternMode,
  type IslandCursorStyle,
  type IslandPaperPattern,
  type IslandThemeSettings,
} from '../pages/Appearance';
import { liveAppearanceDraft, previewOrigin, safePreviewDocument } from '../utils/appearanceLiveDocument';
import { trustedPreviewOrigin } from '../utils/previewOriginPolicy';
import {
  resolveWidgetCatalogEntry,
  type CustomWidgetDef,
  type PageWidgetId,
  type PageWidgetLayout,
  type PageWidgetScope,
} from '../utils/pageWidgetsCatalog';

const ACCENT_ITEMS: { id: IslandAccentId; name: string; swatch: string }[] = [
  { id: 'mint', name: '薄荷青', swatch: '#19c8b9' },
  { id: 'peach', name: '蜜桃粉', swatch: '#e8778c' },
  { id: 'amber', name: '奶油黄', swatch: '#df922d' },
  { id: 'matcha', name: '抹茶绿', swatch: '#5ea565' },
  { id: 'lavender', name: '薰衣草', swatch: '#8c72d6' },
];

const isIslandMainBuiltIn = (id: string) =>
  id.startsWith('friend-') ||
  id.startsWith('circle-') ||
  id.startsWith('music-') ||
  id.startsWith('skill-') ||
  id.startsWith('dash-');

export type IslandCanvasStatus = 'busy' | 'ready' | 'error';

export function StudioIslandCanvas({
  scope,
  device,
  dark,
  onToggleDark,
  zoom,
  paperWidth,
  paperHeight,
  layout,
  customWidgets,
  appearance,
  island,
  selectedWidgetId,
  draggingId,
  onSelectWidget,
  onOpenLibraryForCol,
  onDropToCol,
  onStatusChange,
  onScaleChange,
}: {
  scope: PageWidgetScope;
  device: 'desktop' | 'tablet' | 'mobile';
  dark: boolean;
  onToggleDark: () => void;
  zoom: string;
  paperWidth: number;
  paperHeight: number;
  layout: PageWidgetLayout;
  customWidgets: CustomWidgetDef[];
  appearance: Record<string, unknown>;
  island: IslandThemeSettings;
  selectedWidgetId: PageWidgetId | null;
  draggingId: PageWidgetId | null;
  onSelectWidget: (id: PageWidgetId, el: HTMLElement) => void;
  onOpenLibraryForCol: (col: 'left' | 'right', el: HTMLElement) => void;
  onDropToCol: (e: DragEvent, col: 'left' | 'right') => void;
  onStatusChange?: (status: IslandCanvasStatus) => void;
  onScaleChange?: (scale: number) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const seqRef = useRef(0);
  const [boxSize, setBoxSize] = useState({ w: 720, h: 520 });
  const [doc, setDoc] = useState('');
  const [status, setStatus] = useState<IslandCanvasStatus>('busy');
  const [errMsg, setErrMsg] = useState('');
  const [retry, setRetry] = useState(0);
  const [overCol, setOverCol] = useState<'left' | 'right' | null>(null);

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const sync = () => {
      if (el.clientWidth > 2 && el.clientHeight > 2) {
        setBoxSize({ w: Math.max(240, el.clientWidth - 20), h: Math.max(200, el.clientHeight - 20) });
      }
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const draftJson = useMemo(
    () =>
      JSON.stringify(
        liveAppearanceDraft({
          ...appearance,
          island,
          customWidgets,
          pageWidgets: { [scope]: layout },
        }),
      ),
    [appearance, island, customWidgets, scope, layout],
  );

  useEffect(() => {
    onStatusChange?.(status);
  }, [status, onStatusChange]);

  useEffect(() => {
    const id = ++seqRef.current;
    const ac = new AbortController();
    let alive = true;
    if (!trustedPreviewOrigin(location.origin)) {
      setStatus('error');
      setErrMsg('当前后台来源不支持海岛真机画布预览。');
      return;
    }
    if (!('credentialless' in HTMLIFrameElement.prototype)) {
      setStatus('error');
      setErrMsg('当前浏览器不支持无凭据预览，请使用 Chrome 或 Edge 打开后台。');
      return;
    }
    setStatus('busy');
    setErrMsg('');
    const timer = window.setTimeout(async () => {
      let timeout = 0;
      try {
        timeout = window.setTimeout(() => ac.abort(), 15000);
        const resp = await fetch(previewOrigin() + '/_appearance-preview/', {
          method: 'POST',
          mode: 'cors',
          credentials: 'omit',
          cache: 'no-store',
          redirect: 'error',
          referrerPolicy: 'no-referrer',
          signal: ac.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            purpose: 'live',
            page: scope,
            mode: dark ? 'dark' : 'light',
            siteTheme: 'island-journal',
            viewport: device === 'desktop' ? 'desktop' : 'mobile',
            appearance: JSON.parse(draftJson),
          }),
        });
        if (!resp.ok) {
          throw new Error(
            resp.status === 404 && scope === 'post'
              ? '暂无已公开文章可预览。'
              : `海岛预览请求失败（HTTP ${resp.status}）。`,
          );
        }
        const data = await resp.json();
        if (typeof data.html !== 'string' || typeof data.path !== 'string') {
          throw new Error('前台返回了无效的海岛预览页面。');
        }
        const safeDoc = safePreviewDocument(data.html, data.path);
        if (alive && id === seqRef.current) {
          setDoc(safeDoc);
          setStatus('ready');
        }
      } catch (err) {
        if (alive && id === seqRef.current) {
          setStatus('error');
          setErrMsg(
            ac.signal.aborted
              ? '海岛画布预览超时，请点击重试。'
              : err instanceof Error && err.message !== 'Failed to fetch'
                ? err.message
                : '无法连接本机前台 13471 服务。',
          );
        }
      } finally {
        clearTimeout(timeout);
      }
    }, 240);
    return () => {
      alive = false;
      clearTimeout(timer);
      ac.abort();
    };
  }, [draftJson, scope, dark, device, retry]);

  useLayoutEffect(() => {
    const el = frameRef.current;
    if (!el || !doc) return;
    el.setAttribute('credentialless', '');
    el.srcdoc = doc;
  }, [doc]);

  const logicalW = Math.max(360, paperWidth);
  const logicalH = Math.max(640, paperHeight);
  const fitW = Math.min(boxSize.w / logicalW, 1);
  const scale =
    zoom === 'readable' || zoom === 'device'
      ? fitW
      : zoom === 'fit'
        ? Math.min(fitW, boxSize.h / logicalH)
        : Math.max(0.25, Math.min(1.25, Number(zoom) || fitW));

  useEffect(() => {
    onScaleChange?.(scale);
  }, [scale, onScaleChange]);

  const hasBuiltInDedicated =
    layout.left.some((w) => isIslandMainBuiltIn(w.id)) || layout.right.some((w) => isIslandMainBuiltIn(w.id));

  const renderColumnStrip = (col: 'left' | 'right', label: string, items: PageWidgetLayout['left']) => (
    <div
      className={'ws-island-col-strip' + (overCol === col ? ' is-over' : '')}
      onDragOver={(e) => {
        if (!draggingId) return;
        e.preventDefault();
        setOverCol(col);
      }}
      onDragLeave={() => setOverCol((prev) => (prev === col ? null : prev))}
      onDrop={(e) => {
        setOverCol(null);
        onDropToCol(e, col);
      }}
    >
      <span className="ws-island-col-badge">{label} ({items.length})</span>
      {items.map((w) => {
        const meta = resolveWidgetCatalogEntry(w.id, customWidgets);
        const active = selectedWidgetId === w.id;
        const builtIn = isIslandMainBuiltIn(w.id);
        return (
          <button
            key={col + ':' + w.id}
            type="button"
            className={'ws-island-chip' + (active ? ' is-active' : '') + (builtIn ? ' is-builtin' : '')}
            title={
              builtIn
                ? '此专页模块在海岛手账风中已直接内置于主栏卡片内，侧栏不再重复显示'
                : `点击编辑「${w.customTitle || meta.name}」的位置、停靠与标题`
            }
            onClick={(e) => onSelectWidget(w.id, e.currentTarget)}
          >
            <span>{w.customTitle || meta.name}</span>
            {builtIn && <small>主区内置</small>}
          </button>
        );
      })}
      <button
        type="button"
        className="ws-island-add-btn"
        onClick={(e) => onOpenLibraryForCol(col, e.currentTarget)}
        title={`向${label}添加组件`}
      >
        <Plus size={12} /> 添加
      </button>
    </div>
  );

  return (
    <div className="ws-island-stage">
      <div className="ws-island-bar">
        <div className="ws-island-bar-head">
          <strong className="ws-island-title">
            <Sparkles size={13} /> 海岛手账真机画布
          </strong>
          <span className="ws-island-tip">
            {hasBuiltInDedicated
              ? '注：标注「主区内置」的专页模块在海岛风里已融入主栏视图，可继续向左右栏自由添加通用组件。'
              : '支持从左侧「组件库」直接拖放到下方左栏/右栏，或点击卡片胶囊调整位置与停靠。'}
          </span>
          <div className="ws-island-bar-actions">
            <button
              type="button"
              className="ws-island-mode-btn"
              onClick={onToggleDark}
              title={dark ? '切换到日间暖纸预览' : '切换到暗夜木炭预览'}
            >
              {dark ? <Sun size={13} /> : <Moon size={13} />}
              <span>{dark ? '暗夜预览' : '日间预览'}</span>
            </button>
            <button
              type="button"
              className="ws-island-mode-btn"
              onClick={() => setRetry((n) => n + 1)}
              title="重新同步海岛预览"
            >
              <RotateCw size={12} />
            </button>
          </div>
        </div>
        <div className="ws-island-cols">
          {renderColumnStrip('left', '左栏', layout.left)}
          {renderColumnStrip('right', '右栏', layout.right)}
        </div>
      </div>

      <div ref={boxRef} className="ws-viewport ws-island-viewport" data-device={device}>
        {status === 'error' && (
          <div className="ws-island-error" role="alert">
            <span>{errMsg}</span>
            <button type="button" onClick={() => setRetry((n) => n + 1)}>
              <RotateCw size={12} /> 重试
            </button>
          </div>
        )}
        {!doc && status === 'busy' && (
          <div className="ws-island-loading">正在同步渲染真实海岛手账页面…</div>
        )}
        {doc && (
          <div
            className="ws-island-frame-wrap"
            style={{
              width: logicalW * scale,
              height: logicalH * scale,
              background: dark ? '#1a1814' : '#f6f3e7',
            }}
          >
            <iframe
              ref={frameRef}
              title="海岛手账真机画布预览"
              sandbox=""
              referrerPolicy="no-referrer"
              allow="autoplay 'none'; camera 'none'; microphone 'none'; geolocation 'none'; fullscreen 'none'; clipboard-read 'none'; clipboard-write 'none'"
              style={{
                width: logicalW,
                height: logicalH,
                transform: `scale(${scale})`,
                transformOrigin: '0 0',
                border: 0,
                display: 'block',
                position: 'absolute',
                left: 0,
                top: 0,
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export function StudioIslandInspector({
  island,
  onChange,
}: {
  island: IslandThemeSettings;
  onChange: (next: IslandThemeSettings) => void;
}) {
  const cur = { ...DEFAULT_ISLAND_SETTINGS, ...island };
  const patch = (p: Partial<IslandThemeSettings>) => onChange({ ...cur, ...p });

  return (
    <div className="ws-island-inspector">
      <div className="ws-island-insp-head">
        <strong>海岛手账风专属调节</strong>
        <button
          type="button"
          className="ws-action"
          onClick={() => onChange({ ...DEFAULT_ISLAND_SETTINGS })}
          title="仅恢复海岛风默认参数，不影响 Shirone"
          style={{ width: 'auto', padding: '4px 8px', fontSize: 11.5 }}
        >
          <RotateCcw size={12} /> 恢复默认
        </button>
      </div>
      <p className="ws-desc" style={{ margin: 0 }}>
        海岛风以暖奶油纸纹与粉彩卡片为核心，不套用 Shirone 单卡底图；此处改动仅作用于样式二，实时同步到画布。
      </p>

      <div style={{ display: 'grid', gap: 6 }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--ws-ink)' }}>主强调色</span>
        <div className="ws-island-accent-grid">
          {ACCENT_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={'ws-island-accent-btn' + (cur.accent === item.id ? ' is-active' : '')}
              onClick={() => patch({ accent: item.id })}
              title={item.name}
            >
              <span style={{ width: 18, height: 18, borderRadius: '50%', background: item.swatch, display: 'block' }} />
              <span>{item.name}</span>
            </button>
          ))}
        </div>
      </div>

      <label className="ws-field">
        手账底纸纹理
        <select value={cur.paperPattern} onChange={(e) => patch({ paperPattern: e.target.value as IslandPaperPattern })}>
          <option value="dots">点阵手账纸</option>
          <option value="grid">方格笔记本</option>
          <option value="sprinkles">彩色糖屑</option>
          <option value="plain">纯净暖白</option>
        </select>
      </label>

      <label className="ws-field">
        卡片底纹风格
        <select value={cur.cardPatternMode} onChange={(e) => patch({ cardPatternMode: e.target.value as IslandCardPatternMode })}>
          <option value="colorful">柔和多彩纸卡</option>
          <option value="cream">统一奶油暖纸</option>
          <option value="dashed">手账虚线卡</option>
        </select>
      </label>

      <label className="ws-field">
        海岛鼠标指针
        <select value={cur.cursor} onChange={(e) => patch({ cursor: e.target.value as IslandCursorStyle })}>
          <option value="system">跟随系统默认</option>
          <option value="island-default">海岛手指指针</option>
          <option value="island-raindrop">蓝色雨滴指针</option>
        </select>
      </label>

      <div style={{ display: 'grid', gap: 8 }}>
        {[
          { key: 'showWashiTape' as const, label: '显示和纸胶带装饰' },
          { key: 'showTornEdge' as const, label: '显示手撕纸波浪边' },
          { key: 'showHighlighter' as const, label: '显示荧光笔划痕下划线' },
          { key: 'showHudClock' as const, label: '右栏显示岛屿时钟 HUD' },
          { key: 'showHomeCarousel' as const, label: '首页显示置顶文章轮播' },
          { key: 'collapseEmptySidebars' as const, label: '空侧栏自动折叠居中' },
        ].map((item) => (
          <label key={item.key} className="ws-ctx-check" style={{ margin: 0 }}>
            <input
              type="checkbox"
              checked={cur[item.key]}
              onChange={(e) => patch({ [item.key]: e.target.checked })}
            />
            <span>{item.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
