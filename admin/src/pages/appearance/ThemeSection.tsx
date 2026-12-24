import { useState } from 'react';
import { Palette, Upload, Plus, Trash2, Loader2 } from 'lucide-react';
import { type AppearanceSettings, HUE_PRESETS, M3_STYLES, TEXTURE_PRESETS, type AssetProps } from './settings';
import SwitchRow from './SwitchRow';

export default function ThemeSection({ settings, setSettings, uploadingKey, uploadAsset }: AssetProps) {
  const [desktopUrlInput, setDesktopUrlInput] = useState('');
  const [mobileUrlInput, setMobileUrlInput] = useState('');
  return (
    <>
      <div className="wc-card appearance-section">
        <h2 className="appearance-section-title">
          <Palette size={18} />
          Material 3 动态配色
        </h2>

        <div className="appearance-field">
          <label>
            <span>主题种子色相 (HCT Hue)</span>
            <span className="appearance-range-val">{settings.theme.hue}°</span>
          </label>
          <div className="appearance-hue-wrap">
            <div className="appearance-hue-bar">
              <div
                className="appearance-hue-swatch"
                style={{ background: `hsl(${settings.theme.hue}, 78%, 60%)` }}
              />
              <input
                type="range"
                min={0}
                max={360}
                step={1}
                className="appearance-hue-slider"
                value={settings.theme.hue}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    theme: { ...settings.theme, hue: Number(e.target.value) },
                  })
                }
              />
            </div>
            <div className="appearance-hue-presets">
              {HUE_PRESETS.map((p) => (
                <button
                  key={p.hue}
                  type="button"
                  className="appearance-hue-chip"
                  onClick={() =>
                    setSettings({ ...settings, theme: { ...settings.theme, hue: p.hue } })
                  }
                >
                  <span
                    className="appearance-hue-dot"
                    style={{ background: `hsl(${p.hue}, 78%, 58%)` }}
                  />
                  {p.label} ({p.hue}°)
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="appearance-field">
          <label>调色板风格（9 种 Material 3 算法）</label>
          <div className="appearance-choice-grid">
            {M3_STYLES.map((st) => (
              <button
                key={st.value}
                type="button"
                className={`appearance-choice-card ${settings.theme.style === st.value ? 'active' : ''}`}
                onClick={() =>
                  setSettings({ ...settings, theme: { ...settings.theme, style: st.value } })
                }
              >
                <strong>{st.label}</strong>
                <span>{st.desc}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="appearance-grid-3">
          <div className="appearance-field">
            <label>Color Spec 调色规范</label>
            <select
              className="appearance-select"
              value={settings.theme.spec}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  theme: { ...settings.theme, spec: e.target.value as '2021' | '2025' },
                })
              }
            >
              <option value="2025">2025 (M3 Expressive 推荐)</option>
              <option value="2021">2021 (经典 MD3)</option>
            </select>
          </div>
          <div className="appearance-field">
            <label>默认明暗模式</label>
            <select
              className="appearance-select"
              value={settings.theme.defaultMode}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  theme: {
                    ...settings.theme,
                    defaultMode: e.target.value as 'light' | 'dark' | 'auto',
                  },
                })
              }
            >
              <option value="auto">跟随系统 (Auto)</option>
              <option value="light">浅色模式 (Light)</option>
              <option value="dark">深色模式 (Dark)</option>
            </select>
          </div>
          <div className="appearance-field">
            <label>默认页面背景模式</label>
            <select
              className="appearance-select"
              value={settings.theme.wallpaperMode}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  theme: {
                    ...settings.theme,
                    wallpaperMode: e.target.value as 'banner' | 'fullscreen' | 'overlay' | 'none',
                  },
                })
              }
            >
              <option value="banner">横幅壁纸</option>
                  <option value="fullscreen">全屏壁纸</option>
                  <option value="overlay">覆盖透明</option>
              <option value="none">纯色背景</option>
            </select>
          </div>
        </div>

        <SwitchRow
          title="锁定访客调色板按钮"
          desc="开启后将隐藏前台右上角的调色盘图标，所有访客统一使用站长设定的主题外观"
          checked={settings.theme.fixedHue}
          onChange={(v) => setSettings({ ...settings, theme: { ...settings.theme, fixedHue: v } })}
        />
      </div>

      <div className="wc-card appearance-section">
        <h2 className="appearance-section-title">页面背景纹理</h2>
        <div className="appearance-grid-2">
          <SwitchRow
            title="启用背景纹理层"
            desc="在页面底色上叠加极轻量的 HCT 自适应纹理"
            checked={settings.theme.textureEnable}
            onChange={(v) =>
              setSettings({ ...settings, theme: { ...settings.theme, textureEnable: v } })
            }
          />
          <SwitchRow
            title="允许纹理微动效"
            desc="关闭后背景纹理完全静止，降低 GPU 占用"
            checked={settings.theme.textureMotion}
            onChange={(v) =>
              setSettings({ ...settings, theme: { ...settings.theme, textureMotion: v } })
            }
          />
        </div>

        <div className="appearance-field">
          <label>默认纹理预设</label>
          <div className="appearance-choice-grid">
            {TEXTURE_PRESETS.map((tp) => (
              <button
                key={tp.value}
                type="button"
                className={`appearance-choice-card ${settings.theme.texturePreset === tp.value ? 'active' : ''}`}
                onClick={() =>
                  setSettings({
                    ...settings,
                    theme: {
                      ...settings.theme,
                      texturePreset: tp.value as AppearanceSettings['theme']['texturePreset'],
                    },
                  })
                }
              >
                <strong>{tp.label}</strong>
                <span>{tp.desc}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="appearance-field">
          <label>
            <span>纹理透明度</span>
            <span className="appearance-range-val">{Math.round(settings.theme.textureOpacity * 100)}%</span>
          </label>
          <div className="appearance-range-row">
            <input
              type="range"
              min={0.02}
              max={0.4}
              step={0.01}
              value={settings.theme.textureOpacity}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  theme: { ...settings.theme, textureOpacity: Number(e.target.value) },
                })
              }
            />
          </div>
        </div>
      </div>

      <div className="wc-card appearance-section">
        <h2 className="appearance-section-title">Banner 顶部横幅与轮播</h2>
        <p className="appearance-hint">
          桌面端 / 移动端壁纸列表留空时将自动使用博客内置默认壁纸；添加多张图片并开启轮播后可自动切换。
        </p>

        {/* 桌面端壁纸 */}
        <div className="appearance-field">
          <label>桌面端壁纸列表（≥ 1024px）</label>
          <div className="appearance-image-list">
            {settings.banner.desktopImages.map((img, idx) => (
              <div className="appearance-image-item" key={`${img}-${idx}`}>
                <img src={img} alt="" className="appearance-image-thumb" referrerPolicy="no-referrer" />
                <span className="appearance-image-url">{img}</span>
                <button
                  type="button"
                  className="appearance-icon-btn"
                  onClick={() =>
                    setSettings({
                      ...settings,
                      banner: {
                        ...settings.banner,
                        desktopImages: settings.banner.desktopImages.filter((_, i) => i !== idx),
                      },
                    })
                  }
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            <div className="appearance-image-add">
              <input
                className="appearance-input"
                style={{ flex: 1 }}
                placeholder="填入桌面壁纸外链 https://..."
                value={desktopUrlInput}
                onChange={(e) => setDesktopUrlInput(e.target.value)}
              />
              <button
                type="button"
                className="appearance-btn"
                onClick={() => {
                  const val = desktopUrlInput.trim();
                  if (!val) return;
                  setSettings({
                    ...settings,
                    banner: {
                      ...settings.banner,
                      desktopImages: [...settings.banner.desktopImages, val],
                    },
                  });
                  setDesktopUrlInput('');
                }}
              >
                <Plus size={15} />
                添加外链
              </button>
              <label className="appearance-btn" style={{ margin: 0 }}>
                {uploadingKey === 'banner-desktop' ? <Loader2 size={15} className="spin" /> : <Upload size={15} />}
                上传壁纸
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    uploadAsset(file, 'banner', 'banner-desktop', (url) => {
                      setSettings((prev) => ({
                        ...prev,
                        banner: {
                          ...prev.banner,
                          desktopImages: [...prev.banner.desktopImages, url],
                        },
                      }));
                    });
                  }}
                />
              </label>
            </div>
          </div>
        </div>

        {/* 移动端壁纸 */}
        <div className="appearance-field">
          <label>移动端壁纸列表（&lt; 1024px 首页）</label>
          <div className="appearance-image-list">
            {settings.banner.mobileImages.map((img, idx) => (
              <div className="appearance-image-item" key={`${img}-${idx}`}>
                <img src={img} alt="" className="appearance-image-thumb" referrerPolicy="no-referrer" />
                <span className="appearance-image-url">{img}</span>
                <button
                  type="button"
                  className="appearance-icon-btn"
                  onClick={() =>
                    setSettings({
                      ...settings,
                      banner: {
                        ...settings.banner,
                        mobileImages: settings.banner.mobileImages.filter((_, i) => i !== idx),
                      },
                    })
                  }
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            <div className="appearance-image-add">
              <input
                className="appearance-input"
                style={{ flex: 1 }}
                placeholder="填入移动端壁纸外链 https://..."
                value={mobileUrlInput}
                onChange={(e) => setMobileUrlInput(e.target.value)}
              />
              <button
                type="button"
                className="appearance-btn"
                onClick={() => {
                  const val = mobileUrlInput.trim();
                  if (!val) return;
                  setSettings({
                    ...settings,
                    banner: {
                      ...settings.banner,
                      mobileImages: [...settings.banner.mobileImages, val],
                    },
                  });
                  setMobileUrlInput('');
                }}
              >
                <Plus size={15} />
                添加外链
              </button>
              <label className="appearance-btn" style={{ margin: 0 }}>
                {uploadingKey === 'banner-mobile' ? <Loader2 size={15} className="spin" /> : <Upload size={15} />}
                上传壁纸
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    uploadAsset(file, 'banner', 'banner-mobile', (url) => {
                      setSettings((prev) => ({
                        ...prev,
                        banner: {
                          ...prev.banner,
                          mobileImages: [...prev.banner.mobileImages, url],
                        },
                      }));
                    });
                  }}
                />
              </label>
            </div>
          </div>
        </div>

        <div className="appearance-grid-3">
          <div className="appearance-field">
            <label>裁切焦点 (object-position)</label>
            <select
              className="appearance-select"
              value={settings.banner.position}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  banner: { ...settings.banner, position: e.target.value as 'top' | 'center' | 'bottom' },
                })
              }
            >
              <option value="top">顶部对齐 (top)</option>
              <option value="center">居中裁切 (center)</option>
              <option value="bottom">底部对齐 (bottom)</option>
            </select>
          </div>
          <div className="appearance-field">
            <label>
              <span>暗化遮罩浓度</span>
              <span className="appearance-range-val">{Math.round(settings.banner.dimOpacity * 100)}%</span>
            </label>
            <div className="appearance-range-row">
              <input
                type="range"
                min={0}
                max={0.8}
                step={0.02}
                value={settings.banner.dimOpacity}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    banner: { ...settings.banner, dimOpacity: Number(e.target.value) },
                  })
                }
              />
            </div>
          </div>
          <div className="appearance-field">
            <label>轮播运镜动效</label>
            <select
              className="appearance-select"
              value={settings.banner.carouselAnimation}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  banner: {
                    ...settings.banner,
                    carouselAnimation: e.target.value as AppearanceSettings['banner']['carouselAnimation'],
                  },
                })
              }
            >
              <option value="ken-burns">Ken Burns 电影运镜</option>
              <option value="zoom-in">缓慢推进 (Zoom In)</option>
              <option value="zoom-out">缓慢拉远 (Zoom Out)</option>
              <option value="pan-left">向左平移 (Pan Left)</option>
              <option value="pan-right">向右平移 (Pan Right)</option>
              <option value="none">静态无运镜</option>
            </select>
          </div>
        </div>

        <div className="appearance-grid-2">
          <SwitchRow
            title="启用暗化遮罩层"
            desc="提升 Banner 上白色标题与导航栏的可读性"
            checked={settings.banner.dimEnable}
            onChange={(v) => setSettings({ ...settings, banner: { ...settings.banner, dimEnable: v } })}
          />
          <SwitchRow
            title="底部水波纹过渡"
            desc="在 Banner 下边缘渲染与页面背景衔接的波浪动效"
            checked={settings.banner.wavesEnable}
            onChange={(v) => setSettings({ ...settings, banner: { ...settings.banner, wavesEnable: v } })}
          />
          <SwitchRow
            title="显示首页 Banner 居中标题"
            checked={settings.banner.homeTextEnable}
            onChange={(v) => setSettings({ ...settings, banner: { ...settings.banner, homeTextEnable: v } })}
          />
          <SwitchRow
            title="副标题打字机动画"
            checked={settings.banner.typewriterEnable}
            onChange={(v) => setSettings({ ...settings, banner: { ...settings.banner, typewriterEnable: v } })}
          />
          <SwitchRow
            title="多图自动轮播"
            checked={settings.banner.carouselEnable}
            onChange={(v) => setSettings({ ...settings, banner: { ...settings.banner, carouselEnable: v } })}
          />
          <div className="appearance-field">
            <label>
              <span>轮播切换间隔</span>
              <span className="appearance-range-val">{(settings.banner.carouselInterval / 1000).toFixed(1)} 秒</span>
            </label>
            <div className="appearance-range-row">
              <input
                type="range"
                min={3000}
                max={20000}
                step={500}
                value={settings.banner.carouselInterval}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    banner: { ...settings.banner, carouselInterval: Number(e.target.value) },
                  })
                }
              />
            </div>
          </div>
        </div>

        <div className="appearance-grid-2">
          <div className="appearance-field">
            <label>首页 Banner 主标题（留空则自动使用网站名称）</label>
            <input
              className="appearance-input"
              placeholder="例如：Eysnter Blog"
              value={settings.banner.homeTitle}
              onChange={(e) =>
                setSettings({ ...settings, banner: { ...settings.banner, homeTitle: e.target.value } })
              }
            />
          </div>
          <div className="appearance-field">
            <label>首页 Banner 副标题（每行一句，留空则跟随个性签名）</label>
            <textarea
              className="appearance-textarea"
              placeholder="每行输入一句，多句时配合打字机轮流播放..."
              value={settings.banner.homeSubtitles.join('\n')}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  banner: {
                    ...settings.banner,
                    homeSubtitles: e.target.value
                      .split('\n')
                      .map((line) => line.trim())
                      .filter(Boolean),
                  },
                })
              }
            />
          </div>
        </div>
      </div>
    </>
  );
}
