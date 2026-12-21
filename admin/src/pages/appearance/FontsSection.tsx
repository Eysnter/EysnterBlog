import { Type, Upload, Loader2 } from 'lucide-react';
import { PREVIEW_FONT_MAP, type AssetProps } from './settings';

export default function FontsSection({ settings, setSettings, uploadingKey, uploadAsset }: AssetProps) {
  const resolvePreviewSansFamily = () => {
    const latin =
      settings.fonts.latinPreset === 'custom' && settings.fonts.latinCustomUrl
        ? `"${settings.fonts.latinCustomName || 'PreviewCustomLatin'}"`
        : settings.fonts.latinPreset === 'system'
          ? 'ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI"'
          : PREVIEW_FONT_MAP[settings.fonts.latinPreset]?.family || '';
    const cjk =
      settings.fonts.cjkPreset === 'custom' && settings.fonts.cjkCustomUrl
        ? `"${settings.fonts.cjkCustomName || 'PreviewCustomCJK'}"`
        : settings.fonts.cjkPreset === 'system'
          ? '"PingFang SC", "Microsoft YaHei"'
          : PREVIEW_FONT_MAP[settings.fonts.cjkPreset]?.family || '';
    const ordered =
      settings.fonts.latinPreset === 'system' && cjk ? [cjk, latin] : [latin, cjk];
    return [...ordered.filter(Boolean), 'system-ui', 'sans-serif'].join(', ');
  };

  const resolvePreviewMonoFamily = () => {
    if (settings.fonts.monoPreset === 'custom' && settings.fonts.monoCustomUrl) {
      return `"${settings.fonts.monoCustomName || 'PreviewCustomMono'}", monospace`;
    }
    if (PREVIEW_FONT_MAP[settings.fonts.monoPreset]) {
      return `${PREVIEW_FONT_MAP[settings.fonts.monoPreset].family}, monospace`;
    }
    return 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  };

  const renderFontRole = (
    role: 'cjk' | 'latin' | 'mono',
    title: string,
    desc: string,
    presets: { value: string; label: string }[],
  ) => {
    const presetKey = `${role}Preset` as const;
    const nameKey = `${role}CustomName` as const;
    const urlKey = `${role}CustomUrl` as const;
    const currentPreset = settings.fonts[presetKey];
    const currentName = settings.fonts[nameKey];
    const currentUrl = settings.fonts[urlKey];

    return (
      <div className="appearance-font-card" key={role}>
        <div className="appearance-field">
          <label>{title}</label>
          <p className="appearance-hint">{desc}</p>
          <select
            className="appearance-select"
            value={currentPreset}
            onChange={(e) =>
              setSettings({
                ...settings,
                fonts: { ...settings.fonts, [presetKey]: e.target.value },
              })
            }
          >
            {presets.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        {currentPreset === 'custom' && (
          <div className="appearance-grid-2">
            <div className="appearance-field">
              <label>自定义字体族名称</label>
              <input
                className="appearance-input"
                placeholder="例如：MyCustomFont"
                value={currentName}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    fonts: { ...settings.fonts, [nameKey]: e.target.value },
                  })
                }
              />
            </div>
            <div className="appearance-field">
              <label>字体文件 URL 或本地上传 (.woff2 / .woff / .ttf / .otf)</label>
              <div className="appearance-image-add">
                <input
                  className="appearance-input"
                  style={{ flex: 1 }}
                  placeholder="https://... 或点击右侧上传字体"
                  value={currentUrl}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      fonts: { ...settings.fonts, [urlKey]: e.target.value },
                    })
                  }
                />
                <label className="appearance-btn" style={{ margin: 0 }}>
                  {uploadingKey === `font-${role}` ? (
                    <Loader2 size={15} className="spin" />
                  ) : (
                    <Upload size={15} />
                  )}
                  上传字体
                  <input
                    type="file"
                    accept=".woff2,.woff,.ttf,.otf"
                    hidden
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      const baseName = file.name.replace(/\.[^.]+$/, '');
                      uploadAsset(file, 'font', `font-${role}`, (url) => {
                        setSettings((prev) => ({
                          ...prev,
                          fonts: {
                            ...prev.fonts,
                            [urlKey]: url,
                            [nameKey]: prev.fonts[nameKey] || baseName,
                          },
                        }));
                      });
                    }}
                  />
                </label>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <div className="wc-card appearance-section">
        <h2 className="appearance-section-title">
          <Type size={18} />
          中文字体、英文字体与代码块字体
        </h2>
        {renderFontRole(
          'cjk',
          '中文字体 (CJK)',
          '负责渲染中文/日文汉字，已内置来自 my-blog-main 与 WitchBlog 的全部主字体',
          [
            { value: 'default', label: 'Shirone 默认 · Yozai 悠哉圆体' },
            { value: '975maru-sc', label: '975Maru SC 975 圆体（my-blog-main 默认主字体）' },
            { value: 'zen-maru-gothic', label: 'Zen Maru Gothic 禅丸圆体（WitchBlog / my-blog 本地极速加载）' },
            { value: 'hanalei', label: 'Hanalei 花礼体（WitchBlog 本地极速加载）' },
            { value: 'zcool-kuaile', label: 'ZCOOL KuaiLe 站酷快乐体（WitchBlog 招牌字体）' },
            { value: 'misans-normal', label: 'MiSans Normal 小米字体 400（my-blog-main）' },
            { value: 'misans-regular', label: 'MiSans Regular 小米字体 500（my-blog-main）' },
            { value: 'misans-semibold', label: 'MiSans Semibold 小米字体 600（my-blog-main）' },
            { value: 'moon-stars-kai', label: 'Moon Stars Kai 星月楷体（my-blog-main）' },
            { value: 'lxgw-wenkai', label: '霞鹜文楷 (LXGW WenKai 在线分片)' },
            { value: 'noto-sans-sc', label: '思源黑体 (Noto Sans SC)' },
            { value: 'noto-serif-sc', label: '思源宋体 (Noto Serif SC)' },
            { value: 'system', label: '系统默认中文字体（苹方 / 微软雅黑）' },
            { value: 'custom', label: '自定义上传 / 外链字体' },
          ],
        )}
        {renderFontRole(
          'latin',
          '英文字体与数字 (Latin)',
          '优先渲染正文中的英文字母、标点与数字，与中文字体自动混排',
          [
            { value: 'default', label: 'Shirone 默认 · Outfit' },
            { value: 'inter', label: 'Inter（my-blog-main 推荐现代无衬线）' },
            { value: 'zen-maru-gothic', label: 'Zen Maru Gothic（本地极速圆体）' },
            { value: '975maru-sc', label: '975Maru SC（与 975 圆体统一）' },
            { value: 'misans-regular', label: 'MiSans（与小米字体统一）' },
            { value: 'outfit', label: 'Outfit（在线几何无衬线）' },
            { value: 'plus-jakarta-sans', label: 'Plus Jakarta Sans（柔和精致）' },
            { value: 'system', label: '系统默认无衬线字体' },
            { value: 'custom', label: '自定义上传 / 外链字体' },
          ],
        )}
        {renderFontRole(
          'mono',
          '代码块等宽字体 (Monospace)',
          '用于 Markdown 行内代码、Expressive Code 代码块与终端输出',
          [
            { value: 'default', label: 'Shirone 默认 · JetBrains Mono' },
            { value: 'jetbrains-mono', label: 'JetBrains Mono（编程连字推荐）' },
            { value: 'fira-code', label: 'Fira Code（经典等宽）' },
            { value: 'system', label: '系统等宽字体 (Consolas / Menlo)' },
            { value: 'custom', label: '自定义上传 / 外链字体' },
          ],
        )}
      </div>

      <div className="wc-card appearance-section">
        <h2 className="appearance-section-title">字号、行高与实时字体预览</h2>
        <div className="appearance-grid-3">
          <div className="appearance-field">
            <label>
              <span>全站桌面基准字号</span>
              <span className="appearance-range-val">{settings.fonts.baseFontSize} px</span>
            </label>
            <div className="appearance-range-row">
              <input
                type="range"
                min={14}
                max={19}
                step={1}
                value={settings.fonts.baseFontSize}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    fonts: { ...settings.fonts, baseFontSize: Number(e.target.value) },
                  })
                }
              />
            </div>
          </div>

          <div className="appearance-field">
            <label>
              <span>文章正文行高</span>
              <span className="appearance-range-val">{settings.fonts.articleLineHeight.toFixed(2)}</span>
            </label>
            <div className="appearance-range-row">
              <input
                type="range"
                min={1.45}
                max={2.15}
                step={0.05}
                value={settings.fonts.articleLineHeight}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    fonts: { ...settings.fonts, articleLineHeight: Number(e.target.value) },
                  })
                }
              />
            </div>
          </div>

          <div className="appearance-field">
            <label>
              <span>代码块字号</span>
              <span className="appearance-range-val">{settings.fonts.codeFontSize} px</span>
            </label>
            <div className="appearance-range-row">
              <input
                type="range"
                min={12}
                max={18}
                step={1}
                value={settings.fonts.codeFontSize}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    fonts: { ...settings.fonts, codeFontSize: Number(e.target.value) },
                  })
                }
              />
            </div>
          </div>
        </div>

        <div
          className="appearance-font-preview"
          style={{
            fontFamily: resolvePreviewSansFamily(),
            fontSize: `${settings.fonts.baseFontSize}px`,
            lineHeight: settings.fonts.articleLineHeight,
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: '0.4rem' }}>
            实时字体预览 · Eysnter Blog 2026
          </div>
          <p style={{ margin: 0 }}>
            这是一段中英文混排示例：Shirone 与 WitchBlog 深度融合，支持 MySQL 实时保存与 SSR 立即生效，
            数字 0123456789 与 Material 3 Expressive 视觉层级保持清晰通透。
          </p>
          <pre
            style={{
              fontSize: `${settings.fonts.codeFontSize}px`,
              fontFamily: resolvePreviewMonoFamily(),
            }}
          >
            <code>{`const blog = { theme: "Shirone M3E", hue: ${settings.theme.hue}, liveReload: true };\nconsole.log("Hello, Eysnter Blog!");`}</code>
          </pre>
        </div>
      </div>
    </>
  );
}
