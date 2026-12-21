import { PanelLeft, ArrowUp, ArrowDown } from 'lucide-react';
import { type SidebarWidgetConfig, WIDGET_LABELS, type SectionProps } from './settings';
import SwitchRow from './SwitchRow';

export default function SidebarSection({ settings, setSettings }: SectionProps) {
  const moveWidget = (index: number, delta: number) => {
    const next = [...settings.sidebar.widgets];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setSettings({ ...settings, sidebar: { ...settings.sidebar, widgets: next } });
  };

  const updateWidget = (index: number, patch: Partial<SidebarWidgetConfig>) => {
    const next = settings.sidebar.widgets.map((w, i) => (i === index ? { ...w, ...patch } : w));
    setSettings({ ...settings, sidebar: { ...settings.sidebar, widgets: next } });
  };

  return (
    <div className="wc-card appearance-section">
      <h2 className="appearance-section-title">
        <PanelLeft size={18} />
        侧边栏结构与 9 张卡片编排
      </h2>

      <div className="appearance-grid-3">
        <SwitchRow
          title="启用博客侧边栏"
          desc="关闭后正文将占满整行宽度"
          checked={settings.sidebar.enable}
          onChange={(v) => setSettings({ ...settings, sidebar: { ...settings.sidebar, enable: v } })}
        />
        <div className="appearance-field">
          <label>侧栏编排模式</label>
          <select
            className="appearance-select"
            value={settings.sidebar.arrangement}
            onChange={(e) =>
              setSettings({
                ...settings,
                sidebar: { ...settings.sidebar, arrangement: e.target.value as 'single' | 'dual' },
              })
            }
          >
            <option value="dual">双侧栏三列布局（大屏推荐）</option>
            <option value="single">单侧栏紧凑布局</option>
          </select>
        </div>
        <div className="appearance-field">
          <label>主侧栏位置</label>
          <select
            className="appearance-select"
            value={settings.sidebar.side}
            onChange={(e) =>
              setSettings({
                ...settings,
                sidebar: { ...settings.sidebar, side: e.target.value as 'left' | 'right' },
              })
            }
          >
            <option value="left">主栏在左（双栏时副栏在右）</option>
            <option value="right">主栏在右（双栏时副栏在左）</option>
          </select>
        </div>
      </div>

      <div className="appearance-widget-list">
        {settings.sidebar.widgets.map((widget, idx) => {
          const info = WIDGET_LABELS[widget.type];
          return (
            <div
              key={widget.type}
              className={`appearance-widget-row ${widget.enable ? '' : 'disabled'}`}
            >
              <div className="appearance-widget-meta">
                <button
                  type="button"
                  role="switch"
                  aria-checked={widget.enable}
                  className={`appearance-toggle ${widget.enable ? 'on' : ''}`}
                  onClick={() => updateWidget(idx, { enable: !widget.enable })}
                />
                <div className="appearance-switch-info">
                  <strong>{info.name}</strong>
                  <span>{info.desc}</span>
                </div>
              </div>

              <div className="appearance-widget-controls">
                <select
                  className="appearance-mini-select"
                  title="所属侧栏"
                  value={widget.column}
                  onChange={(e) =>
                    updateWidget(idx, { column: e.target.value as 'primary' | 'secondary' })
                  }
                >
                  <option value="primary">主侧栏</option>
                  <option value="secondary">副侧栏</option>
                </select>

                <select
                  className="appearance-mini-select"
                  title="放置槽位"
                  value={widget.slot}
                  onChange={(e) =>
                    updateWidget(idx, { slot: e.target.value as 'top' | 'sticky' })
                  }
                >
                  <option value="top">顶部固定</option>
                  <option value="sticky">随滚动吸顶</option>
                </select>

                {info.collapsible && (
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.78rem', color: '#4b5563' }}>
                    折叠数
                    <input
                      type="number"
                      min={2}
                      max={30}
                      className="appearance-mini-num"
                      value={widget.collapseAfter ?? 5}
                      onChange={(e) =>
                        updateWidget(idx, { collapseAfter: Math.max(2, Number(e.target.value) || 5) })
                      }
                    />
                  </label>
                )}

                <button
                  type="button"
                  className="appearance-icon-btn"
                  title="上移"
                  disabled={idx === 0}
                  onClick={() => moveWidget(idx, -1)}
                >
                  <ArrowUp size={14} />
                </button>
                <button
                  type="button"
                  className="appearance-icon-btn"
                  title="下移"
                  disabled={idx === settings.sidebar.widgets.length - 1}
                  onClick={() => moveWidget(idx, 1)}
                >
                  <ArrowDown size={14} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
