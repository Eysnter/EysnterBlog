import { useState } from 'react';
import { IslandHomeCardChoices } from './IslandHomeCardChoices';
import { Globe, Plus, RotateCcw, Send, Sparkles, Trash2 } from 'lucide-react';
import { DEFAULT_ISLAND_SETTINGS, restoreIslandDecorDefaults, type AppearanceSettings, type IslandAccentId, type IslandColorStyle, type IslandCardPatternMode, type IslandCursorStyle, type IslandPaperPattern, type IslandWallpaperStyle } from '../pages/Appearance';

export interface SiteSkinPresetSpec {
  id: AppearanceSettings['theme']['skinPreset'];
  name: string;
  tagline: string;
  swatch: string;
  apply: (prev: AppearanceSettings) => AppearanceSettings;
}

export const SITE_SKIN_PRESETS: SiteSkinPresetSpec[] = [
  {
    id: 'default',
    name: '自由定制',
    tagline: '自由设置色相与参数',
    swatch: 'linear-gradient(135deg,#e2d9f3,#f8e8f2)',
    apply: (prev) => ({ ...prev, theme: { ...prev.theme, skinPreset: 'default' } }),
  },
  {
    id: 'sakura-story',
    name: '白樱物语',
    tagline: '柔粉樱瓣 · 漫光暖白 · 飘落樱花',
    swatch: 'linear-gradient(135deg,#ffd6e7,#fff0f6)',
    apply: (prev) => ({
      ...prev,
      theme: { ...prev.theme, skinPreset: 'sakura-story', hue: 335, style: 'expressive', defaultMode: 'light', textureEnable: true, texturePreset: 'sakura', textureOpacity: 0.14 },
      layout: { ...prev.layout, cardRadius: 'rounded' },
      extras: { ...prev.extras, particles: { enable: true, style: 'sakura', density: 'medium' } },
    }),
  },
  {
    id: 'starlight-neon',
    name: '星夜霓虹',
    tagline: '幻紫星轨 · 暗夜微光 · 漂浮星尘',
    swatch: 'linear-gradient(135deg,#2a1f4a,#7c3aed)',
    apply: (prev) => ({
      ...prev,
      theme: { ...prev.theme, skinPreset: 'starlight-neon', hue: 272, style: 'vibrant', defaultMode: 'dark', textureEnable: true, texturePreset: 'starlight', textureOpacity: 0.18 },
      layout: { ...prev.layout, cardRadius: 'rounded', globalCardBorderHover: 'vivid' },
      extras: { ...prev.extras, particles: { enable: true, style: 'stardust', density: 'medium' } },
    }),
  },
  {
    id: 'qinglan-scroll',
    name: '青岚书卷',
    tagline: '晴青薄荷 · 等高线纸纹 · 萤火微光',
    swatch: 'linear-gradient(135deg,#b5ead7,#e0f7f4)',
    apply: (prev) => ({
      ...prev,
      theme: { ...prev.theme, skinPreset: 'qinglan-scroll', hue: 162, style: 'tonalSpot', defaultMode: 'light', textureEnable: true, texturePreset: 'topography', textureOpacity: 0.12 },
      layout: { ...prev.layout, cardRadius: 'standard' },
      extras: { ...prev.extras, particles: { enable: true, style: 'firefly', density: 'low' } },
    }),
  },
  {
    id: 'sunset-amber',
    name: '落日橘光',
    tagline: '暖杏暮霞 · 活力橙调 · 轻盈星尘',
    swatch: 'linear-gradient(135deg,#fed7aa,#fda4af)',
    apply: (prev) => ({
      ...prev,
      theme: { ...prev.theme, skinPreset: 'sunset-amber', hue: 28, style: 'vibrant', defaultMode: 'auto', textureEnable: true, texturePreset: 'geometric', textureOpacity: 0.1 },
      layout: { ...prev.layout, cardRadius: 'rounded' },
      extras: { ...prev.extras, particles: { enable: true, style: 'stardust', density: 'low' } },
    }),
  },
  {
    id: 'minimal-paper',
    name: '极简素纸',
    tagline: '低饱和净白 · 关闭纹理与粒子 · 专注文字',
    swatch: 'linear-gradient(135deg,#f4f4f6,#d4d4dc)',
    apply: (prev) => ({
      ...prev,
      theme: { ...prev.theme, skinPreset: 'minimal-paper', hue: 220, style: 'neutral', defaultMode: 'light', textureEnable: false, texturePreset: 'none' },
      layout: { ...prev.layout, cardRadius: 'sharp' },
      extras: { ...prev.extras, particles: { enable: false, style: 'sakura', density: 'low' } },
    }),
  },
];

export function SiteSkinPresetSection({
  settings,
  setSettings,
  section='all',
}: {
  section?:'all'|'shared'|'presets';
  settings: AppearanceSettings;
  setSettings: (next: AppearanceSettings) => void;
}) {
  const activeSiteTheme = settings.theme.siteTheme === 'island-journal' ? 'island-journal' : 'shirone';
  const allowVisitorSwitch = settings.theme.allowVisitorSiteThemeSwitch !== false;

  return (
    <>
      {section!=='presets'&&<section className="wc-card appearance-section">
        <h2 className="appearance-section-title">
          <Sparkles size={18} />
          默认主题
        </h2>
        <p className="appearance-hint">
          设置新访客默认主题，独立保存两套外观。
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12, marginBottom: 14 }}>
          {[
            {
              id: 'shirone' as const,
              name: '清新风',
              badge: '经典清爽',
              tagline: '玻璃质感 · 动态色相',
              swatch: 'linear-gradient(135deg,#e9e1ff 0%,#fce7f3 55%,#dbeafe 100%)',
            },
            {
              id: 'island-journal' as const,
              name: '海岛手账',
              badge: '全新重构',
              tagline: '纸纹手账 · 手绘图标 · 深浅色',
              swatch: 'linear-gradient(135deg,#f8f8f0 0%,#f7cd67 45%,#82d5bb 100%)',
            },
          ].map((item) => {
            const active = activeSiteTheme === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  setSettings({
                    ...settings,
                    theme: { ...settings.theme, siteTheme: item.id },
                  })
                }
                style={{
                  textAlign: 'left',
                  padding: 14,
                  borderRadius: 14,
                  border: active ? '2px solid var(--primary-600, #7751b4)' : '1px solid var(--hairline, #e5e5ef)',
                  background: active ? 'color-mix(in srgb, var(--primary-600, #7751b4) 7%, var(--bg-primary, #fff))' : 'var(--bg-primary, #fff)',
                  cursor: 'pointer',
                  display: 'grid',
                  gap: 6,
                }}
              >
                <span style={{ height: 34, borderRadius: 10, background: item.swatch, display: 'block', border: '1px solid rgba(0,0,0,0.06)' }} />
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <strong style={{ fontSize: 14 }}>{item.name}</strong>
                  <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999, background: active ? 'var(--primary-600, #7751b4)' : 'var(--bg-secondary, #f3f4f6)', color: active ? '#fff' : 'var(--text-secondary)' }}>
                    {active ? '当前默认' : item.badge}
                  </span>
                </div>
                <span style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>{item.tagline}</span>
              </button>
            );
          })}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, cursor: 'pointer', userSelect: 'none' }}>
            <input
              type="checkbox"
              checked={allowVisitorSwitch}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  theme: { ...settings.theme, allowVisitorSiteThemeSwitch: e.target.checked },
                })
              }
            />
            <span>允许访客切换主题（记住选择）</span>
          </label>
          <button
            type="button"
            className="wc-btn wc-btn-secondary"
            title="保存后所有老访客使用新默认主题，之后可自行切换。"
            onClick={() =>
              setSettings({
                ...settings,
                theme: {
                  ...settings.theme,
                  siteThemeVersion: Math.max(1, Number(settings.theme.siteThemeVersion || 1)) + 1,
                },
              })
            }
          >
            <Send size={14} /> 推送默认风格给全体访客 (v{Math.max(1, Number(settings.theme.siteThemeVersion || 1))})
          </button>
        </div>
      </section>}

      {section!=='shared'&&<section className="wc-card appearance-section">
        <h2 className="appearance-section-title">
          <Sparkles size={18} />
          样式一（清新风）整站氛围皮肤预设
        </h2>
        <p className="appearance-hint">
          原版色相、纹理、圆角，也会调整共用明暗与粒子。
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: 10 }}>
          {SITE_SKIN_PRESETS.map((skin) => {
            const active = settings.theme.skinPreset === skin.id;
            return (
              <button
                key={skin.id}
                type="button"
                onClick={() => setSettings(skin.apply(settings))}
                style={{
                  textAlign: 'left',
                  padding: 12,
                  borderRadius: 12,
                  border: active ? '2px solid var(--primary-600, #7751b4)' : '1px solid var(--hairline, #e5e5ef)',
                  background: active ? 'color-mix(in srgb, var(--primary-600, #7751b4) 7%, var(--bg-primary, #fff))' : 'var(--bg-primary, #fff)',
                  cursor: 'pointer',
                  display: 'grid',
                  gap: 6,
                }}
              >
                <span style={{ height: 28, borderRadius: 8, background: skin.swatch, display: 'block', border: '1px solid rgba(0,0,0,0.06)' }} />
                <strong style={{ fontSize: 13.5 }}>{skin.name}</strong>
                <span style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>{skin.tagline}</span>
              </button>
            );
          })}
        </div>
      </section>}
    </>
  );
}

const ISLAND_ACCENTS: { id: IslandAccentId; name: string; desc: string; swatch: string }[] = [
  { id: 'mint', name: '海岛薄荷', desc: '清新海风青', swatch: 'linear-gradient(135deg,#19c8b9,#82d5bb)' },
  { id: 'peach', name: '樱桃蜜桃', desc: '暖甜手账粉', swatch: 'linear-gradient(135deg,#e8778c,#f8a6b2)' },
  { id: 'amber', name: '奶油琥珀', desc: '暖日焦糖黄', swatch: 'linear-gradient(135deg,#df922d,#f7cd67)' },
  { id: 'matcha', name: '森野抹茶', desc: '治愈森林绿', swatch: 'linear-gradient(135deg,#5ea565,#8ac68a)' },
  { id: 'lavender', name: '星雾薰衣草', desc: '柔和手账紫', swatch: 'linear-gradient(135deg,#8c72d6,#b8a4ec)' },
];

const ISLAND_PAPERS: { id: IslandPaperPattern; label: string; desc: string }[] = [
  { id: 'dots', label: '点阵手账纸', desc: '经典手账双层圆点' },
  { id: 'grid', label: '方格笔记本', desc: '规整 32px 淡格线（手帐风）' },
  { id: 'grain', label: '原纸细纹', desc: '手帐风固定纸浆双轴织纹' },
  { id: 'lined', label: '信纸横线', desc: '手帐风 34px 横格信纸' },
  { id: 'cross', label: '手账十字格', desc: '手帐风 Hobonichi 十字定位点' },
  { id: 'sprinkles', label: '彩色糖屑', desc: '柔和三色暖纸点缀' },
  { id: 'plain', label: '纯净暖白', desc: '无纹理专注阅读' },
  { id: 'starlight', label: '星芒光斑', desc: '清新风 · 呼吸微光' },
  { id: 'cyber-dots', label: '极客点阵', desc: '清新风 · 点阵与准星' },
  { id: 'topography', label: '流光等高线', desc: '清新风 · 波纹流动' },
  { id: 'geometric', label: '几何晶体', desc: '清新风 · 晶体折纸' },
  { id: 'sakura', label: '落樱微瓣', desc: '清新风 · 漂浮花瓣' },
];

const ISLAND_WALLPAPERS: {
  id: IslandWallpaperStyle;
  label: string;
  badge: string;
  desc: string;
}[] = [
  { id: 'aemeath-hero', label: 'Aemeath 全屏波浪扉页', badge: 'Aemeath 移植', desc: '首页 100vh 全屏壁纸轮播 + 磨砂名片 + 可拖拽贴纸 + 4 层动态海浪' },
  { id: 'journal-hero', label: '手账风滚出虚化扉页', badge: '手帐风移植', desc: '首页 100vh 纸纹壁纸 + 胶带手账名片 + 下滑渐进缩放柔焦退场' },
  { id: 'banner-waves', label: 'Aemeath 顶部横幅波浪', badge: '首屏直达', desc: '顶部半屏精致横幅轮播 + 打字机副标 + 动态海浪，直出文章流' },
  { id: 'glass-overlay', label: 'Aemeath 全屏毛玻璃漫透', badge: '全站生效', desc: '全站底层固定虚化壁纸 + 磨砂半透明纸卡，所有页面沉浸透光' },
  { id: 'none', label: '纯手账底纸（无照片壁纸）', badge: '极简轻量', desc: '纸纹底色，直接进入内容' },
];

const ISLAND_CARD_MODES: { id: IslandCardPatternMode; label: string; desc: string }[] = [
  { id: 'colorful', label: '柔和多彩纸卡', desc: '保留海岛粉/黄/青/绿分层贴纸色' },
  { id: 'cream', label: '统一奶油暖纸', desc: '卡片统一暖纸色' },
  { id: 'dashed', label: '手账虚线卡', desc: '统一暖纸底 + 手账虚线缝边' },
];

const ISLAND_CHART_TOOLTIP_MODES: {
  id: 'docked' | 'floating' | 'corner' | 'smart';
  label: string;
  badge: string;
  desc: string;
}[] = [
  { id: 'docked', label: '① 底部固定读数条', badge: '零遮挡', desc: '底部读数，悬停更新、点击锁定' },
  { id: 'floating', label: '② 避让鼠标悬浮窗', badge: '原版浮卡', desc: '浮窗自动避开鼠标' },
  { id: 'corner', label: '③ 顶角微标 + 点锁', badge: '极简轻盈', desc: '悬停角标，点击底部锁定详情' },
  { id: 'smart', label: '④ 智能对角小浮标', badge: '轻量跟随', desc: '极轻单行胶囊浮窗，自动躲到鼠标对侧顶角，不占高度也不挡焦点' },
];

export function IslandThemeSettingsSection({
  settings,
  setSettings,
}: {
  settings: AppearanceSettings;
  setSettings: (next: AppearanceSettings) => void;
}) {
  const island = { ...DEFAULT_ISLAND_SETTINGS, ...(settings.island || {}) };
  const patchIsland = (patch: Partial<AppearanceSettings['island']>) => {
    setSettings({
      ...settings,
      island: { ...island, ...patch },
    });
  };

  return (
    <section className="wc-card appearance-section">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 4 }}>
        <h2 className="appearance-section-title" style={{ margin: 0 }}>
          <Sparkles size={18} />
          样式二（海岛手账风）专属外观设置
        </h2>
        <button
          type="button"
          className="wc-btn wc-btn-secondary"
          onClick={() => setSettings({ ...settings, island: restoreIslandDecorDefaults(island) })}
          title="只恢复本组海岛装饰，不改布局和排版"
        >
          <RotateCcw size={14} /> 恢复海岛风默认
        </button>
      </div>
      <p className="appearance-hint">
        仅海岛主题生效，可切换实时预览。
      </p>

      <div className="appearance-field" style={{ marginBottom: 14 }}>
        <label>海岛主色点缀</label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 }}>
          {ISLAND_ACCENTS.map((item) => {
            const active = island.accent === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => patchIsland({ accent: item.id })}
                style={{
                  textAlign: 'left',
                  padding: 10,
                  borderRadius: 12,
                  border: active ? '2px solid var(--primary-600, #7751b4)' : '1px solid var(--hairline, #e5e5ef)',
                  background: active ? 'color-mix(in srgb, var(--primary-600, #7751b4) 7%, var(--bg-primary, #fff))' : 'var(--bg-primary, #fff)',
                  cursor: 'pointer',
                  display: 'grid',
                  gap: 5,
                }}
              >
                <span style={{ height: 22, borderRadius: 8, background: item.swatch, display: 'block' }} />
                <strong style={{ fontSize: 13 }}>{item.name}</strong>
                <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{item.desc}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="appearance-field" style={{marginBottom:14}}><label>海岛页面变色样式</label><select className="appearance-select" aria-label="海岛页面变色样式" value={island.colorStyle} onChange={e=>patchIsland({colorStyle:e.target.value as IslandColorStyle})}>
        {([["native","原生暖纸"],["tonalSpot","柔和协调"],["vibrant","鲜艳活力"],["content","内容忠实"],["expressive","表现力撞色"],["rainbow","彩虹多彩"],["fruitSalad","果味双拼"],["monochrome","极简黑白"],["neutral","克制中性"],["fidelity","高保真主色"]] as const).map(([value,label])=><option key={value} value={value}>{label}</option>)}
      </select><small>与海岛主色联动，明暗色独立；原生暖纸保留旧版视觉。</small></div>
      {["starlight","cyber-dots","topography","geometric","sakura"].includes(island.paperPattern)&&<div className="appearance-field" style={{marginBottom:14}}><label>背景纹理浓度 · {Math.round(island.textureOpacity*100)}%</label><input type="range" aria-label="背景纹理浓度" min={0} max={0.35} step={0.01} value={island.textureOpacity} onChange={e=>patchIsland({textureOpacity:Number(e.target.value)})}/><label className="ws-ctx-check"><input type="checkbox" checked={island.textureMotion} onChange={e=>patchIsland({textureMotion:e.target.checked})}/>纹理动画</label></div>}
      <div className="appearance-grid-3" style={{ marginBottom: 14 }}>
        <div className="appearance-field">
          <label>手账底纸纹理</label>
          <select
            className="appearance-select"
            value={island.paperPattern}
            onChange={(e) => patchIsland({ paperPattern: e.target.value as IslandPaperPattern })}
          >
            {ISLAND_PAPERS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} · {p.desc}
              </option>
            ))}
          </select>
        </div>

        <div className="appearance-field">
          <label>卡片底纹风格</label>
          <select
            className="appearance-select"
            value={island.cardPatternMode}
            onChange={(e) => patchIsland({ cardPatternMode: e.target.value as IslandCardPatternMode })}
          >
            {ISLAND_CARD_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label} · {m.desc}
              </option>
            ))}
          </select>
        </div>

        <div className="appearance-field">
          <label>海岛鼠标指针</label>
          <select
            className="appearance-select"
            value={island.cursor}
            onChange={(e) => patchIsland({ cursor: e.target.value as IslandCursorStyle })}
          >
            <option value="system">跟随系统默认指针</option>
            <option value="island-default">海岛手账指针</option>
            <option value="island-raindrop">雨滴手账指针</option>
          </select>
        </div>
      </div>

      <div className="appearance-field" style={{ marginBottom: 14 }}>
        <label>海岛壁纸样式（移植自 Aemeath + 手帐风 · 图片复用「横幅与壁纸」图库）</label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: 8 }}>
          {ISLAND_WALLPAPERS.map((wp) => {
            const active = (island.wallpaperStyle || 'aemeath-hero') === wp.id;
            return (
              <button
                key={wp.id}
                type="button"
                onClick={() => patchIsland({ wallpaperStyle: wp.id })}
                style={{
                  textAlign: 'left',
                  padding: '10px 12px',
                  borderRadius: 12,
                  border: active ? '2px solid var(--primary-600, #7751b4)' : '1px solid var(--hairline, #e5e5ef)',
                  background: active ? 'color-mix(in srgb, var(--primary-600, #7751b4) 7%, var(--bg-primary, #fff))' : 'var(--bg-primary, #fff)',
                  cursor: 'pointer',
                  display: 'grid',
                  gap: 4,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <strong style={{ fontSize: 12.5 }}>{wp.label}</strong>
                  <span
                    style={{
                      fontSize: 10.5,
                      padding: '1px 6px',
                      borderRadius: 999,
                      background: active ? 'var(--primary-600, #7751b4)' : 'var(--bg-secondary, #f3f4f6)',
                      color: active ? '#fff' : 'var(--text-secondary)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {wp.badge}
                  </span>
                </div>
                <span style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.45 }}>{wp.desc}</span>
              </button>
            );
          })}
        </div>

        <div style={{display:'grid',gap:8,padding:'10px 0',fontSize:12}}>
          <label style={{display:'flex',alignItems:'center',gap:6}}><input type="checkbox" checked={island.allowVisitorDisplaySettings!==false} onChange={e=>patchIsland({allowVisitorDisplaySettings:e.target.checked})}/> 允许访客自定义海岛外观</label>
          <label style={{display:'flex',alignItems:'center',gap:6}}><input type="checkbox" checked={island.referencePackEnabled!==false} onChange={e=>patchIsland({referencePackEnabled:e.target.checked})}/> 本地朝朝听雨参考素材包（仅本地预览，关闭恢复自有壁纸/动物贴纸）</label>
          <IslandHomeCardChoices value={island.homeCardStyle||'auto'} onChange={homeCardStyle=>patchIsland({homeCardStyle})}/>
        </div>
        {(island.wallpaperStyle || 'aemeath-hero') !== 'none' && (
          <div
            style={{
              marginTop: 10,
              padding: '10px 12px',
              borderRadius: 12,
              border: '1px dashed var(--hairline, #dcdce8)',
              background: 'var(--bg-secondary, #faf9fc)',
              display: 'grid',
              gap: 10,
            }}
          >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
              <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
                <span>壁纸暗度遮罩：{Math.round((island.wallpaperDim ?? 0.24) * 100)}%</span>
                <input
                  type="range"
                  min={0}
                  max={0.68}
                  step={0.02}
                  value={island.wallpaperDim ?? 0.24}
                  onChange={(e) => patchIsland({ wallpaperDim: Number(e.target.value) })}
                />
              </label>
              {island.wallpaperStyle === 'glass-overlay' && (
                <>
                  <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
                    <span>毛玻璃模糊度：{island.wallpaperGlassBlur ?? 12}px</span>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      step={1}
                      value={island.wallpaperGlassBlur ?? 12}
                      onChange={(e) => patchIsland({ wallpaperGlassBlur: Number(e.target.value) })}
                    />
                  </label>
                  <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
                    <span>纸卡不透明度：{Math.round((island.wallpaperGlassOpacity ?? 0.82) * 100)}%</span>
                    <input
                      type="range"
                      min={0.4}
                      max={0.96}
                      step={0.02}
                      value={island.wallpaperGlassOpacity ?? 0.82}
                      onChange={(e) => patchIsland({ wallpaperGlassOpacity: Number(e.target.value) })}
                    />
                  </label>
                </>
              )}
            </div>
            {island.wallpaperStyle !== 'glass-overlay' && (
              <label style={{ display: 'grid', gap: 5, fontSize: 12 }}>
                <span>首页导航栏位置</span>
                <select value={island.wallpaperNavPosition || 'wallpaper'} onChange={(e) => patchIsland({ wallpaperNavPosition: e.target.value === 'content' ? 'content' : 'wallpaper' })}>
                  <option value="wallpaper">壁纸上方 · 悬浮导航</option>
                  <option value="content">文章上方 · 手账纸卡导航</option>
                </select>
              </label>
            )}
            {island.wallpaperStyle !== 'glass-overlay' && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 12 }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={island.wallpaperWaves !== false}
                    onChange={(e) => patchIsland({ wallpaperWaves: e.target.checked })}
                  />
                  <span>底部 4 层动态海浪（关闭后改用柔和渐变）</span>
                </label>
                {island.wallpaperStyle !== 'banner-waves' && (
                  <>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={island.wallpaperStickers !== false}
                        onChange={(e) => patchIsland({ wallpaperStickers: e.target.checked })}
                      />
                      <span>四周浮动可拖拽海岛贴纸</span>
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={island.wallpaperScrollZoom !== false}
                        onChange={(e) => patchIsland({ wallpaperScrollZoom: e.target.checked })}
                      />
                      <span>下滑缩放与柔焦</span>
                    </label>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="appearance-field" style={{ marginBottom: 14 }}>
        <label>图表提示框（可单卡覆盖）</label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: 8 }}>
          {ISLAND_CHART_TOOLTIP_MODES.map((m) => {
            const active = (island.chartTooltipMode || 'docked') === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => patchIsland({ chartTooltipMode: m.id })}
                style={{
                  textAlign: 'left',
                  padding: '10px 12px',
                  borderRadius: 12,
                  border: active ? '2px solid var(--primary-600, #7751b4)' : '1px solid var(--hairline, #e5e5ef)',
                  background: active ? 'color-mix(in srgb, var(--primary-600, #7751b4) 7%, var(--bg-primary, #fff))' : 'var(--bg-primary, #fff)',
                  cursor: 'pointer',
                  display: 'grid',
                  gap: 4,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <strong style={{ fontSize: 12.5 }}>{m.label}</strong>
                  <span
                    style={{
                      fontSize: 10.5,
                      padding: '1px 6px',
                      borderRadius: 999,
                      background: active ? 'var(--primary-600, #7751b4)' : 'var(--bg-secondary, #f3f4f6)',
                      color: active ? '#fff' : 'var(--text-secondary)',
                    }}
                  >
                    {m.badge}
                  </span>
                </div>
                <span style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.45 }}>{m.desc}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
        {[
          { key: 'showWashiTape' as const, label: '显示纸胶带贴纸装饰', desc: '卡片与头图胶带' },
          { key: 'showTornEdge' as const, label: '显示撕纸波浪边装饰', desc: '页头与欢迎卡撕纸边' },
          { key: 'showHighlighter' as const, label: '显示荧光笔划痕下划线', desc: '标题、推荐链接高亮' },
          { key: 'showHomeCarousel' as const, label: '首页显示置顶文章轮播', desc: '首页第 1 页精选轮播' },
          { key: 'collapseEmptySidebars' as const, label: '空侧栏自动折叠居中', desc: '空侧栏不补默认卡，主栏居中' },
        ].map((item) => (
          <label
            key={item.key}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 10,
              padding: '10px 12px',
              borderRadius: 12,
              border: '1px solid var(--hairline, #e5e5ef)',
              background: 'var(--bg-secondary, #faf9fc)',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={island[item.key]}
              onChange={(e) => patchIsland({ [item.key]: e.target.checked })}
              style={{ marginTop: 3 }}
            />
            <span style={{ display: 'grid', gap: 2 }}>
              <strong style={{ fontSize: 13 }}>{item.label}</strong>
              <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{item.desc}</span>
            </span>
          </label>
        ))}

        <label
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 10,
            padding: '10px 12px',
            borderRadius: 12,
            border: settings.layout.dashboardDemoData
              ? '1.5px solid var(--primary-600, #7751b4)'
              : '1px solid var(--hairline, #e5e5ef)',
            background: settings.layout.dashboardDemoData
              ? 'color-mix(in srgb, var(--primary-600, #7751b4) 7%, var(--bg-primary, #fff))'
              : 'var(--bg-secondary, #faf9fc)',
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={Boolean(settings.layout.dashboardDemoData)}
            onChange={(e) =>
              setSettings({
                ...settings,
                layout: { ...settings.layout, dashboardDemoData: e.target.checked },
              })
            }
            style={{ marginTop: 3 }}
          />
          <span style={{ display: 'grid', gap: 2 }}>
            <strong style={{ fontSize: 13 }}>统计图表使用本地示例数据（公网不生效）（开发调试）</strong>
            <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
              本地无访客时开启，可立即预览曲线图、环图、玫瑰图、中国地图与 7×24 热力图（双主题生效，上线后关闭即可）
            </span>
          </span>
        </label>
      </div>
    </section>
  );
}

export function CreativeAtmosphereSection({
  settings,
  setSettings,
}: {
  settings: AppearanceSettings;
  setSettings: (next: AppearanceSettings) => void;
}) {
  const [mMonth, setMMonth] = useState(5);
  const [mDay, setMDay] = useState(20);
  const [mEmoji, setMEmoji] = useState('🎉');
  const [mLabel, setMLabel] = useState('');

  const addMilestone = () => {
    const label = mLabel.trim();
    if (!label) return;
    setSettings({
      ...settings,
      extras: {
        ...settings.extras,
        calendarMilestones: [
          ...settings.extras.calendarMilestones,
          { month: Math.max(1, Math.min(12, mMonth)), day: Math.max(1, Math.min(31, mDay)), label: label.slice(0, 32), emoji: mEmoji.trim().slice(0, 4) || '✨' },
        ],
      },
    });
    setMLabel('');
  };

  return (
    <section className="wc-card appearance-section">
      <h2 className="appearance-section-title">
        <Globe size={18} />
        创意动效与日历纪念日彩蛋
      </h2>
      <p className="appearance-hint">
        飘落粒子与日历纪念日标记。
      </p>

      <div className="appearance-grid-3">
        <div className="appearance-field">
          <label>全站氛围飘落粒子</label>
          <select
            className="appearance-select"
            value={settings.extras.particles.enable ? 'on' : 'off'}
            onChange={(e) =>
              setSettings({
                ...settings,
                extras: {
                  ...settings.extras,
                  particles: { ...settings.extras.particles, enable: e.target.value === 'on' },
                },
              })
            }
          >
            <option value="on">开启飘落粒子</option>
            <option value="off">关闭飘落粒子</option>
          </select>
        </div>

        <div className="appearance-field">
          <label>粒子氛围主题</label>
          <select
            className="appearance-select"
            value={settings.extras.particles.style}
            onChange={(e) =>
              setSettings({
                ...settings,
                extras: {
                  ...settings.extras,
                  particles: { ...settings.extras.particles, style: e.target.value as AppearanceSettings['extras']['particles']['style'] },
                },
              })
            }
          >
            <option value="sakura">樱花花瓣（柔和旋落）</option>
            <option value="stardust">星尘微光（呼吸闪烁）</option>
            <option value="snow">冬日霜雪（轻盈飘雪）</option>
            <option value="firefly">仲夏萤火（浮游光点）</option>
          </select>
        </div>

        <div className="appearance-field">
          <label>粒子密度</label>
          <select
            className="appearance-select"
            value={settings.extras.particles.density}
            onChange={(e) =>
              setSettings({
                ...settings,
                extras: {
                  ...settings.extras,
                  particles: { ...settings.extras.particles, density: e.target.value as AppearanceSettings['extras']['particles']['density'] },
                },
              })
            }
          >
            <option value="low">轻盈点缀（低密度，最护眼）</option>
            <option value="medium">适中氛围</option>
            <option value="high">浪漫纷飞（高密度）</option>
          </select>
        </div>

        <div className="appearance-field" style={{ gridColumn: '1 / -1' }}>
          <label>「星语问候」组件自定义寄语（选填）</label>
          <input
            type="text"
            className="appearance-input"
            value={settings.extras.greetingSignature}
            onChange={(e) =>
              setSettings({
                ...settings,
                extras: { ...settings.extras, greetingSignature: e.target.value.slice(0, 140) },
              })
            }
            placeholder="留空按时段、节气生成"
          />
        </div>
      </div>

      <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--hairline, #e8e5ef)' }}>
        <strong style={{ fontSize: 13.5, display: 'block', marginBottom: 8 }}>原生评论与留言板设置（MySQL 自建，零第三方依赖）</strong>
        <div className="appearance-grid-3">
          <div className="appearance-field">
            <label>评论与留言板总开关</label>
            <select
              className="appearance-select"
              value={settings.extras.comments.enable ? 'on' : 'off'}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  extras: {
                    ...settings.extras,
                    comments: { ...settings.extras.comments, enable: e.target.value === 'on' },
                  },
                })
              }
            >
              <option value="on">开启文章评论与留言板</option>
              <option value="off">关闭评论系统</option>
            </select>
          </div>
          <div className="appearance-field">
            <label>访客发言审核策略</label>
            <select
              className="appearance-select"
              value={settings.extras.comments.requireModeration ? 'review' : 'auto'}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  extras: {
                    ...settings.extras,
                    comments: { ...settings.extras.comments, requireModeration: e.target.value === 'review' },
                  },
                })
              }
            >
              <option value="auto">直接发布（关键词拦截仍生效）</option>
              <option value="review">先审后发（需后台通过后展示）</option>
            </select>
          </div>
          <div className="appearance-field">
            <label>敏感/广告拦截词（逗号分隔）</label>
            <input
              type="text"
              className="appearance-input"
              value={settings.extras.comments.blockedKeywords}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  extras: {
                    ...settings.extras,
                    comments: { ...settings.extras.comments, blockedKeywords: e.target.value },
                  },
                })
              }
              placeholder="例如：代开发票, 赌博, 广告词"
            />
          </div>
        </div>
        <div className="appearance-field" style={{ marginTop: 8 }}>
          <label>留言板顶部欢迎语</label>
          <input
            type="text"
            className="appearance-input"
            value={settings.extras.comments.guestbookWelcome}
            onChange={(e) =>
              setSettings({
                ...settings,
                extras: {
                  ...settings.extras,
                  comments: { ...settings.extras.comments, guestbookWelcome: e.target.value.slice(0, 200) },
                },
              })
            }
            placeholder="欢迎来到星光留言板，留下你的脚印吧 ✨"
          />
        </div>
      </div>

      <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--hairline, #e8e5ef)' }}>
        <strong style={{ fontSize: 13.5, display: 'block', marginBottom: 8 }}>日历纪念日彩蛋（农历与二十四节气已内置）</strong>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          {settings.extras.calendarMilestones.map((m, idx) => (
            <span
              key={`${m.month}-${m.day}-${idx}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 10px',
                borderRadius: 999,
                fontSize: 12.5,
                background: 'var(--bg-secondary, #f2f1f7)',
              }}
            >
              <span>{m.emoji || '✨'} {m.month}月{m.day}日 · {m.label}</span>
              <button
                type="button"
                aria-label="删除纪念日"
                style={{ border: 0, background: 'transparent', cursor: 'pointer', color: '#b43d52', display: 'inline-flex' }}
                onClick={() =>
                  setSettings({
                    ...settings,
                    extras: {
                      ...settings.extras,
                      calendarMilestones: settings.extras.calendarMilestones.filter((_, i) => i !== idx),
                    },
                  })
                }
              >
                <Trash2 size={12} />
              </button>
            </span>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input type="number" min={1} max={12} className="appearance-input" style={{ width: 68 }} value={mMonth} onChange={(e) => setMMonth(Number(e.target.value))} />
          <span style={{ fontSize: 12 }}>月</span>
          <input type="number" min={1} max={31} className="appearance-input" style={{ width: 68 }} value={mDay} onChange={(e) => setMDay(Number(e.target.value))} />
          <span style={{ fontSize: 12 }}>日</span>
          <input type="text" className="appearance-input" style={{ width: 58 }} value={mEmoji} onChange={(e) => setMEmoji(e.target.value)} placeholder="🎂" />
          <input type="text" className="appearance-input" style={{ flex: 1, minWidth: 160 }} value={mLabel} onChange={(e) => setMLabel(e.target.value)} placeholder="纪念日名称，如：博客一周年" />
          <button type="button" className="wc-btn wc-btn-secondary" onClick={addMilestone}>
            <Plus size={14} /> 添加纪念日
          </button>
        </div>
      </div>
    </section>
  );
}
