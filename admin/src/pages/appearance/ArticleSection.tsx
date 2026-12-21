import { FileCode2 } from 'lucide-react';
import { CODE_THEMES_LIGHT, CODE_THEMES_DARK, type SectionProps } from './settings';
import SwitchRow from './SwitchRow';

export default function ArticleSection({ settings, setSettings }: SectionProps) {
  return (
    <>
      <div className="wc-card appearance-section">
        <h2 className="appearance-section-title">
          <FileCode2 size={18} />
          代码块高亮主题
        </h2>
        <div className="appearance-grid-2">
          <div className="appearance-field">
            <label>浅色模式代码块主题 (Expressive Code)</label>
            <select
              className="appearance-select"
              value={settings.article.codeLightTheme}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  article: { ...settings.article, codeLightTheme: e.target.value },
                })
              }
            >
              {CODE_THEMES_LIGHT.map((th) => (
                <option key={th} value={th}>
                  {th}
                </option>
              ))}
            </select>
          </div>
          <div className="appearance-field">
            <label>深色模式代码块主题 (Expressive Code)</label>
            <select
              className="appearance-select"
              value={settings.article.codeDarkTheme}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  article: { ...settings.article, codeDarkTheme: e.target.value },
                })
              }
            >
              {CODE_THEMES_DARK.map((th) => (
                <option key={th} value={th}>
                  {th}
                </option>
              ))}
            </select>
          </div>
        </div>
        <SwitchRow
          title="代码块显示行号"
          desc="关闭后隐藏代码块左侧行号槽，更适合极简窄屏阅读"
          checked={settings.article.showLineNumbers}
          onChange={(v) =>
            setSettings({ ...settings, article: { ...settings.article, showLineNumbers: v } })
          }
        />
      </div>

      <div className="wc-card appearance-section">
        <h2 className="appearance-section-title">文章详情页阅读增强</h2>
        <div className="appearance-grid-2">
          <SwitchRow
            title="显示「复制文章链接」分享按钮"
            checked={settings.article.shareEnable}
            onChange={(v) =>
              setSettings({ ...settings, article: { ...settings.article, shareEnable: v } })
            }
          />
          <SwitchRow
            title="启用过时文章提醒条"
            desc="文章距上次更新超过设定天数时自动在顶部展示提示"
            checked={settings.article.lastUpdatedEnable}
            onChange={(v) =>
              setSettings({ ...settings, article: { ...settings.article, lastUpdatedEnable: v } })
            }
          />
        </div>

        <div className="appearance-grid-3">
          <div className="appearance-field">
            <label>过时提醒触发天数</label>
            <input
              type="number"
              min={1}
              max={3650}
              className="appearance-input"
              value={settings.article.lastUpdatedMinDays}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  article: {
                    ...settings.article,
                    lastUpdatedMinDays: Math.max(1, Number(e.target.value) || 180),
                  },
                })
              }
            />
          </div>
          <div className="appearance-field">
            <label>相关推荐文章条数 (0-8)</label>
            <input
              type="number"
              min={0}
              max={8}
              className="appearance-input"
              value={settings.article.relatedCount}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  article: {
                    ...settings.article,
                    relatedCount: Math.min(8, Math.max(0, Number(e.target.value) || 0)),
                  },
                })
              }
            />
          </div>
          <div className="appearance-field">
            <label>随便看看文章条数 (0-8)</label>
            <input
              type="number"
              min={0}
              max={8}
              className="appearance-input"
              value={settings.article.randomCount}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  article: {
                    ...settings.article,
                    randomCount: Math.min(8, Math.max(0, Number(e.target.value) || 0)),
                  },
                })
              }
            />
          </div>
        </div>

        <SwitchRow
          title="启用文末文章探索卡片（相关推荐 / 随便看看）"
          checked={settings.article.discoveryEnable}
          onChange={(v) =>
            setSettings({ ...settings, article: { ...settings.article, discoveryEnable: v } })
          }
        />

        <SwitchRow
          title="显示文末版权声明卡片"
          checked={settings.article.licenseEnable}
          onChange={(v) =>
            setSettings({ ...settings, article: { ...settings.article, licenseEnable: v } })
          }
        />

        <div className="appearance-grid-2">
          <div className="appearance-field">
            <label>版权协议名称</label>
            <input
              className="appearance-input"
              value={settings.article.licenseName}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  article: { ...settings.article, licenseName: e.target.value },
                })
              }
            />
          </div>
          <div className="appearance-field">
            <label>版权协议详情链接</label>
            <input
              className="appearance-input"
              value={settings.article.licenseUrl}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  article: { ...settings.article, licenseUrl: e.target.value },
                })
              }
            />
          </div>
        </div>
      </div>
    </>
  );
}
