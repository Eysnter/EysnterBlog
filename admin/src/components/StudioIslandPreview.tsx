import { RotateCcw } from 'lucide-react';
import { IslandHomeCardChoices } from './IslandHomeCardChoices';
import {
  DEFAULT_ISLAND_SETTINGS, restoreIslandDecorDefaults,
  type IslandAccentId,
  type IslandColorStyle,
  type IslandCardPatternMode,
  type IslandCursorStyle,
  type IslandPaperPattern,
  type IslandThemeSettings,
  type IslandWallpaperStyle,
} from '../pages/Appearance';
const ACCENT_ITEMS: { id: IslandAccentId; name: string; swatch: string }[] = [
  { id: 'mint', name: '薄荷青', swatch: '#19c8b9' },
  { id: 'peach', name: '蜜桃粉', swatch: '#e8778c' },
  { id: 'amber', name: '奶油黄', swatch: '#df922d' },
  { id: 'matcha', name: '抹茶绿', swatch: '#5ea565' },
  { id: 'lavender', name: '薰衣草', swatch: '#8c72d6' },
];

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
          onClick={() => onChange(restoreIslandDecorDefaults(cur))}
          title="只恢复本组海岛装饰，不改布局、排版或其他主题"
          style={{ width: 'auto', padding: '4px 8px', fontSize: 11.5 }}
        >
          <RotateCcw size={12} /> 恢复默认
        </button>
      </div>
      <p className="ws-desc" style={{ margin: 0 }}>
        海岛独立装饰设置。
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

      <label className="ws-field">页面变色样式
        <select value={cur.colorStyle} onChange={e=>patch({colorStyle:e.target.value as IslandColorStyle})}>{([["native","原生暖纸"],["tonalSpot","柔和协调"],["vibrant","鲜艳活力"],["content","内容忠实"],["expressive","表现力撞色"],["rainbow","彩虹多彩"],["fruitSalad","果味双拼"],["monochrome","极简黑白"],["neutral","克制中性"],["fidelity","高保真主色"]] as const).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>
      </label>
      <label className="ws-field">
        海岛壁纸样式
        <select value={cur.wallpaperStyle || 'aemeath-hero'} onChange={(e) => patch({ wallpaperStyle: e.target.value as IslandWallpaperStyle })}>
          <option value="aemeath-hero">Aemeath 全屏波浪扉页</option>
          <option value="journal-hero">手账风滚出虚化扉页</option>
          <option value="banner-waves">Aemeath 顶部横幅波浪</option>
          <option value="glass-overlay">Aemeath 全屏毛玻璃漫透</option>
          <option value="none">纯手账底纸（无照片壁纸）</option>
        </select>
      </label>

      <IslandHomeCardChoices value={cur.homeCardStyle||'auto'} onChange={homeCardStyle=>patch({homeCardStyle})}/>

      <label className="ws-field">
        首页导航位置
        <select value={cur.wallpaperNavPosition || "wallpaper"} onChange={(e) => patch({ wallpaperNavPosition: e.target.value === "content" ? "content" : "wallpaper" })}>
          <option value="wallpaper">壁纸上方 · 悬浮导航</option>
          <option value="content">文章上方 · 手账纸卡导航</option>
        </select>
      </label>

      <label className="ws-field">
        手账底纸纹理
        <select value={cur.paperPattern} onChange={(e) => patch({ paperPattern: e.target.value as IslandPaperPattern })}>
          <option value="dots">点阵手账纸</option>
          <option value="grid">方格笔记本（手帐风）</option>
          <option value="grain">原纸细纹（手帐风）</option>
          <option value="lined">信纸横线（手帐风）</option>
          <option value="cross">手账十字格（手帐风）</option>
          <option value="sprinkles">彩色糖屑</option>
          <option value="plain">纯净暖白</option>
          <option value="starlight">星芒光斑</option><option value="cyber-dots">极客点阵</option><option value="topography">流光等高线</option><option value="geometric">几何晶体</option><option value="sakura">落樱微瓣</option>
        </select>
      </label>

      {["starlight","cyber-dots","topography","geometric","sakura"].includes(cur.paperPattern)&&<><label className="ws-field">纹理浓度 {Math.round(cur.textureOpacity*100)}%<input type="range" min={0} max={.35} step={.01} value={cur.textureOpacity} onChange={e=>patch({textureOpacity:Number(e.target.value)})}/></label><label className="ws-ctx-check"><input type="checkbox" checked={cur.textureMotion} onChange={e=>patch({textureMotion:e.target.checked})}/>纹理动画</label></>}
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
