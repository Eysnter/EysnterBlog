import { Layout as LayoutIcon } from 'lucide-react';
import { type AppearanceSettings, type SectionProps } from './settings';

export default function LayoutSection({ settings, setSettings }: SectionProps) {
  return (
    <>
      <div className="wc-card appearance-section">
        <h2 className="appearance-section-title">
          <LayoutIcon size={18} />
          页面容器与文章阅读宽度
        </h2>

        <div className="appearance-grid-3">
          <div className="appearance-field">
            <label>
              <span>单侧栏页框总宽度</span>
              <span className="appearance-range-val">{settings.layout.pageWidthSingle} rem</span>
            </label>
            <div className="appearance-range-row">
              <input
                type="range"
                min={68}
                max={108}
                step={1}
                value={settings.layout.pageWidthSingle}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    layout: { ...settings.layout, pageWidthSingle: Number(e.target.value) },
                  })
                }
              />
            </div>
            <p className="appearance-hint">默认 85rem（约 1360px）</p>
          </div>

          <div className="appearance-field">
            <label>
              <span>双侧栏页框总宽度</span>
              <span className="appearance-range-val">{settings.layout.pageWidthDual} rem</span>
            </label>
            <div className="appearance-range-row">
              <input
                type="range"
                min={78}
                max={120}
                step={1}
                value={settings.layout.pageWidthDual}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    layout: { ...settings.layout, pageWidthDual: Number(e.target.value) },
                  })
                }
              />
            </div>
            <p className="appearance-hint">默认 96rem（约 1536px）</p>
          </div>

          <div className="appearance-field">
            <label>
              <span>文章正文最大阅读宽度</span>
              <span className="appearance-range-val">{settings.layout.articleMaxWidth} px</span>
            </label>
            <div className="appearance-range-row">
              <input
                type="range"
                min={640}
                max={1200}
                step={20}
                value={settings.layout.articleMaxWidth}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    layout: { ...settings.layout, articleMaxWidth: Number(e.target.value) },
                  })
                }
              />
            </div>
            <p className="appearance-hint">宽屏下限制正文行宽，保护长文阅读舒适度</p>
          </div>
        </div>

        <div className="appearance-grid-3">
          <div className="appearance-field">
            <label>顶部导航栏菜单对齐</label>
            <select
              className="appearance-select"
              value={settings.layout.topAppBarAlign}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  layout: { ...settings.layout, topAppBarAlign: e.target.value as 'left' | 'center' },
                })
              }
            >
              <option value="center">居中对齐 (Center)</option>
              <option value="left">紧靠标题左对齐 (Left)</option>
            </select>
          </div>

          <div className="appearance-field">
            <label>页面切换进度条样式</label>
            <select
              className="appearance-select"
              value={settings.layout.progressStyle}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  layout: { ...settings.layout, progressStyle: e.target.value as 'dual' | 'single' | 'none' },
                })
              }
            >
              <option value="dual">双向扫描双线 (Dual)</option>
              <option value="single">单向扫描单线 (Single)</option>
              <option value="none">关闭进度条</option>
            </select>
          </div>

          <div className="appearance-field">
            <label>全站卡片圆角风格</label>
            <select
              className="appearance-select"
              value={settings.layout.cardRadius}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  layout: {
                    ...settings.layout,
                    cardRadius: e.target.value as AppearanceSettings['layout']['cardRadius'],
                  },
                })
              }
            >
              <option value="sharp">利落微圆角 (8px)</option>
              <option value="standard">标准圆角 (16px · 默认)</option>
              <option value="rounded">柔和圆润 (22px)</option>
              <option value="pill">大圆角胶囊 (28px)</option>
            </select>
          </div>
        </div>
      </div>

      <div className="wc-card appearance-section">
        <h2 className="appearance-section-title">首页文章列表与封面排版</h2>
        <div className="appearance-grid-2">
          <div className="appearance-field">
            <label>
              <span>首页每页展示文章数</span>
              <span className="appearance-range-val">{settings.layout.pageSize} 篇</span>
            </label>
            <div className="appearance-range-row">
              <input
                type="range"
                min={3}
                max={24}
                step={1}
                value={settings.layout.pageSize}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    layout: { ...settings.layout, pageSize: Number(e.target.value) },
                  })
                }
              />
            </div>
          </div>

          <div className="appearance-field">
            <label>全局文章封面显示策略</label>
            <select
              className="appearance-select"
              value={settings.layout.globalCoverDisplay}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  layout: {
                    ...settings.layout,
                    globalCoverDisplay: e.target.value as 'follow' | 'hide' | 'show',
                  },
                })
              }
            >
              <option value="follow">跟随每篇文章各自的封面开关</option>
              <option value="hide">全局隐藏所有文章封面</option>
              <option value="show">全局强制显示有封面图的文章</option>
            </select>
          </div>
        </div>

        <div className="appearance-grid-3">
          <div className="appearance-field">
            <label>默认列表形态</label>
            <select
              className="appearance-select"
              value={settings.layout.listMode}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  layout: { ...settings.layout, listMode: e.target.value as 'list' | 'grid' },
                })
              }
            >
              <option value="list">经典纵向列表 (List)</option>
              <option value="grid">瀑布流多列卡片网格 (Grid)</option>
            </select>
          </div>

          <div className="appearance-field">
            <label>列表模式封面图位置</label>
            <select
              className="appearance-select"
              value={settings.layout.coverPosition}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  layout: { ...settings.layout, coverPosition: e.target.value as 'left' | 'right' },
                })
              }
            >
              <option value="right">封面在右侧（默认）</option>
              <option value="left">封面在左侧</option>
            </select>
          </div>

          <div className="appearance-field">
            <label>网格模式单卡最小宽度</label>
            <select
              className="appearance-select"
              value={settings.layout.cardWidth}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  layout: { ...settings.layout, cardWidth: e.target.value as 'compact' | 'regular' | 'relaxed' },
                })
              }
            >
              <option value="compact">紧凑密排 (20rem)</option>
              <option value="regular">标准卡片 (24rem · 推荐)</option>
              <option value="relaxed">宽松大卡 (28rem)</option>
            </select>
          </div>
        </div>
      </div>
    </>
  );
}
