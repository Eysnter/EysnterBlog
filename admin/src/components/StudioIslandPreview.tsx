import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, RotateCw, Sparkles } from 'lucide-react';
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

const DEVICE_WIDTHS = {
  desktop: { w: 1366, h: 860 },
  tablet: { w: 820, h: 1024 },
  mobile: { w: 390, h: 844 },
} as const;

export function StudioIslandCanvas({
  scope,
  device,
  dark,
  layout,
  customWidgets,
  appearance,
  island,
  selectedWidgetId,
  onSelectWidget,
}: {
  scope: PageWidgetScope;
  device: 'desktop' | 'tablet' | 'mobile';
  dark: boolean;
  layout: PageWidgetLayout;
  customWidgets: CustomWidgetDef[];
  appearance: Record<string, unknown>;
  island: IslandThemeSettings;
  selectedWidgetId: PageWidgetId | null;
  onSelectWidget: (id: PageWidgetId, el: HTMLElement) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const seqRef = useRef(0);
  const [space, setSpace] = useState(720);
  const [doc, setDoc] = useState('');
  const [status, setStatus] = useState<'busy' | 'ready' | 'error'>('busy');
  const [errMsg, setErrMsg] = useState('');
  const [retry, setRetry] = useState(0);

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const sync = () => setSpace(Math.max(260, el.clientWidth - 20));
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
    const id = ++seqRef.current;
    const ac = new AbortController();
    let alive = true;
    if (!trustedPreviewOrigin(location.origin)) {
      setStatus('error');
      setErrMsg('当前后台来源不支持海岛真机画布预览。');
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

  const dim = DEVICE_WIDTHS[device];
  const scale = Math.min(space / dim.w, 1);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, background: '#f6f3e7' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
          padding: '8px 12px',
          borderBottom: '1px solid #e4dac5',
          background: '#fcfaf2',
          color: '#5c3b1c',
          fontSize: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Sparkles size={13} /> 海岛手账真机画布
          </strong>
          <span style={{ opacity: 0.72 }}>
            左栏 {layout.left.length} · 右栏 {layout.right.length}（点击下方组件可编辑位置与停靠）
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {[...layout.left.map((w) => ({ ...w, col: '左' })), ...layout.right.map((w) => ({ ...w, col: '右' }))].map((w) => {
            const meta = resolveWidgetCatalogEntry(w.id, customWidgets);
            const active = selectedWidgetId === w.id;
            return (
              <button
                key={w.col + ':' + w.id}
                type="button"
                onClick={(e) => onSelectWidget(w.id, e.currentTarget)}
                style={{
                  border: active ? '1.5px solid #19c8b9' : '1px solid #d9cdb6',
                  background: active ? '#e6f9f6' : '#fffdf6',
                  color: '#5c3b1c',
                  borderRadius: 999,
                  padding: '2px 9px',
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {w.col}·{w.customTitle || meta.name}
              </button>
            );
          })}
        </div>
      </div>

      <div
        ref={boxRef}
        style={{
          flex: 1,
          overflow: 'auto',
          padding: 10,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}
      >
        {status === 'error' && (
          <div style={{ padding: 14, color: '#9f3349', fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>{errMsg}</span>
            <button
              type="button"
              onClick={() => setRetry((n) => n + 1)}
              style={{ border: '1px solid #d9c4cb', background: '#fff', borderRadius: 8, padding: '4px 10px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <RotateCw size={12} /> 重试
            </button>
          </div>
        )}
        {!doc && status === 'busy' && (
          <div style={{ padding: 48, color: '#8a7a62', fontSize: 13 }}>正在同步渲染真实海岛手账页面…</div>
        )}
        {doc && (
          <div
            style={{
              width: dim.w * scale,
              height: dim.h * scale,
              position: 'relative',
              overflow: 'hidden',
              borderRadius: 14,
              border: '1px solid #dfd4be',
              boxShadow: '0 8px 28px rgba(92, 68, 38, 0.12)',
              background: dark ? '#1a1814' : '#f6f3e7',
              flexShrink: 0,
            }}
          >
            <iframe
              ref={frameRef}
              title="海岛手账真机画布预览"
              sandbox=""
              referrerPolicy="no-referrer"
              allow="autoplay 'none'; camera 'none'; microphone 'none'; geolocation 'none'; fullscreen 'none'; clipboard-read 'none'; clipboard-write 'none'"
              style={{
                width: dim.w,
                height: dim.h,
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
    <div style={{ display: 'grid', gap: 14, padding: '6px 2px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <strong style={{ fontSize: 13.5 }}>海岛手账风专属调节</strong>
        <button
          type="button"
          className="ws-action"
          onClick={() => onChange({ ...DEFAULT_ISLAND_SETTINGS })}
          title="仅恢复海岛风默认参数，不影响 Shirone"
          style={{ padding: '4px 8px', fontSize: 11.5 }}
        >
          <RotateCcw size={12} /> 恢复默认
        </button>
      </div>
      <p style={{ margin: 0, fontSize: 11.5, opacity: 0.75, lineHeight: 1.55 }}>
        海岛风以暖奶油纸纹与粉彩卡片为核心，不套用 Shirone 单卡底图；在此可实时微调海岛主色、底纹与手账装饰。
      </p>

      <div style={{ display: 'grid', gap: 6 }}>
        <span style={{ fontSize: 12, fontWeight: 700 }}>主强调色</span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6 }}>
          {ACCENT_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => patch({ accent: item.id })}
              title={item.name}
              style={{
                border: cur.accent === item.id ? '2px solid #5c3b1c' : '1px solid #ddd6e5',
                borderRadius: 10,
                padding: '6px 2px',
                background: '#fff',
                cursor: 'pointer',
                display: 'grid',
                justifyItems: 'center',
                gap: 4,
              }}
            >
              <span style={{ width: 18, height: 18, borderRadius: '50%', background: item.swatch, display: 'block' }} />
              <span style={{ fontSize: 10.5 }}>{item.name}</span>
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
          <label key={item.key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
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
