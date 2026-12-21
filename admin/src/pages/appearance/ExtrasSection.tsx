import { Sliders } from 'lucide-react';
import { type SectionProps } from './settings';
import SwitchRow from './SwitchRow';

export default function ExtrasSection({ settings, setSettings }: SectionProps) {
  return (
    <>
      <div className="wc-card appearance-section">
        <h2 className="appearance-section-title">
          <Sliders size={18} />
          建站时间与桌面交互控件
        </h2>
        <div className="appearance-grid-3">
          <div className="appearance-field">
            <label>建站运行起始日期</label>
            <input
              type="date"
              className="appearance-input"
              value={settings.extras.siteStartDate}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  extras: { ...settings.extras, siteStartDate: e.target.value },
                })
              }
            />
            <p className="appearance-hint">用于计算前台侧栏统计与站点仪表盘的运行天数</p>
          </div>
          <div className="appearance-field">
            <label>悬浮操作按钮 (FAB) 位置</label>
            <select
              className="appearance-select"
              value={settings.extras.fabAlign}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  extras: { ...settings.extras, fabAlign: e.target.value as 'end' | 'start' },
                })
              }
            >
              <option value="end">右下角（默认）</option>
              <option value="start">左下角</option>
            </select>
          </div>
          <div className="appearance-field">
            <label>悬浮操作按钮尺寸</label>
            <select
              className="appearance-select"
              value={settings.extras.fabSize}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  extras: { ...settings.extras, fabSize: e.target.value as 'small' | 'medium' },
                })
              }
            >
              <option value="medium">标准尺寸 (Medium)</option>
              <option value="small">精致小号 (Small)</option>
            </select>
          </div>
        </div>

        <div className="appearance-grid-2">
          <SwitchRow
            title="启用右下角悬浮控制按钮 (FAB)"
            desc="包含返回顶部、返回首页与文章悬浮目录按钮"
            checked={settings.extras.fabEnable}
            onChange={(v) => setSettings({ ...settings, extras: { ...settings.extras, fabEnable: v } })}
          />
          <SwitchRow
            title="启用桌面端自定义右键菜单"
            desc="关闭后恢复浏览器原生右键菜单"
            checked={settings.extras.contextMenuEnable}
            onChange={(v) =>
              setSettings({ ...settings, extras: { ...settings.extras, contextMenuEnable: v } })
            }
          />
        </div>
      </div>

      <div className="wc-card appearance-section">
        <h2 className="appearance-section-title">访客显示设置面板权限</h2>
        <p className="appearance-hint">
          控制前台右上角「显示设置」浮窗中允许访客自行调整的项目（访客修改仅保存在其个人浏览器本地）。
        </p>
        <div className="appearance-grid-2">
          <SwitchRow
            title="允许切换 9 宫格配色风格"
            checked={settings.extras.visitorPanel.colorStyle}
            onChange={(v) =>
              setSettings({
                ...settings,
                extras: {
                  ...settings.extras,
                  visitorPanel: { ...settings.extras.visitorPanel, colorStyle: v },
                },
              })
            }
          />
          <SwitchRow
            title="允许切换 Color Spec (2021 / 2025)"
            checked={settings.extras.visitorPanel.colorSpec}
            onChange={(v) =>
              setSettings({
                ...settings,
                extras: {
                  ...settings.extras,
                  visitorPanel: { ...settings.extras.visitorPanel, colorSpec: v },
                },
              })
            }
          />
          <SwitchRow
            title="允许切换纯色 / 横幅背景模式"
            checked={settings.extras.visitorPanel.wallpaperMode}
            onChange={(v) =>
              setSettings({
                ...settings,
                extras: {
                  ...settings.extras,
                  visitorPanel: { ...settings.extras.visitorPanel, wallpaperMode: v },
                },
              })
            }
          />
          <SwitchRow
            title="允许切换列表 / 网格排版"
            checked={settings.extras.visitorPanel.layoutMode}
            onChange={(v) =>
              setSettings({
                ...settings,
                extras: {
                  ...settings.extras,
                  visitorPanel: { ...settings.extras.visitorPanel, layoutMode: v },
                },
              })
            }
          />
          <SwitchRow
            title="允许切换背景纹理预设"
            checked={settings.extras.visitorPanel.texture}
            onChange={(v) =>
              setSettings({
                ...settings,
                extras: {
                  ...settings.extras,
                  visitorPanel: { ...settings.extras.visitorPanel, texture: v },
                },
              })
            }
          />
          <SwitchRow
            title="允许开启「减少动效」开关"
            checked={settings.extras.visitorPanel.reduceMotion}
            onChange={(v) =>
              setSettings({
                ...settings,
                extras: {
                  ...settings.extras,
                  visitorPanel: { ...settings.extras.visitorPanel, reduceMotion: v },
                },
              })
            }
          />
        </div>
      </div>

      <div className="wc-card appearance-section">
        <h2 className="appearance-section-title">自定义页脚与高级 CSS</h2>
        <div className="appearance-field">
          <label>页脚自定义附加 HTML（例如备案号、萌备链接、运行声明）</label>
          <textarea
            className="appearance-textarea code"
            placeholder={'例如：<a href="https://beian.miit.gov.cn/" target="_blank">鄂ICP备xxxxxxxx号</a>'}
            value={settings.extras.footerCustomHtml}
            onChange={(e) =>
              setSettings({
                ...settings,
                extras: { ...settings.extras, footerCustomHtml: e.target.value },
              })
            }
          />
        </div>

        <div className="appearance-field">
          <label>自定义全局 CSS（注入前台页面 &lt;head&gt;）</label>
          <textarea
            className="appearance-textarea code"
            style={{ minHeight: '130px' }}
            placeholder={'/* 示例：微调侧栏宽度或标题样式 */\n:root {\n  /* --sidebar-width: 18rem; */\n}'}
            value={settings.extras.customCss}
            onChange={(e) =>
              setSettings({
                ...settings,
                extras: { ...settings.extras, customCss: e.target.value },
              })
            }
          />
        </div>
      </div>
    </>
  );
}
