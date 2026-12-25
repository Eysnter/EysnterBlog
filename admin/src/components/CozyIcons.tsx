import type { AdminCozyPalette } from '../utils/adminUiStyle';

/** 精致五瓣花矢量徽标（替代模糊系统 Emoji） */
export function BloomLogoMark({ size = 20, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="6.2" r="3.4" fill="currentColor" opacity="0.88" />
      <circle cx="17.5" cy="10.2" r="3.4" fill="currentColor" opacity="0.72" />
      <circle cx="15.4" cy="16.6" r="3.4" fill="currentColor" opacity="0.82" />
      <circle cx="8.6" cy="16.6" r="3.4" fill="currentColor" opacity="0.72" />
      <circle cx="6.5" cy="10.2" r="3.4" fill="currentColor" opacity="0.85" />
      <circle cx="12" cy="12" r="2.6" fill="#fff" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" />
    </svg>
  );
}

/** 创作日历小花印章矢量 SVG */
export function StampBlossomSvg({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="4" r="2.3" fill="currentColor" opacity="0.9" />
      <circle cx="11.8" cy="6.8" r="2.3" fill="currentColor" opacity="0.75" />
      <circle cx="10.3" cy="11.2" r="2.3" fill="currentColor" opacity="0.85" />
      <circle cx="5.7" cy="11.2" r="2.3" fill="currentColor" opacity="0.75" />
      <circle cx="4.2" cy="6.8" r="2.3" fill="currentColor" opacity="0.88" />
      <circle cx="8" cy="8" r="1.6" fill="#fff" />
    </svg>
  );
}

/** 日记星点印章矢量 SVG */
export function StampSparkleSvg({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 1.5L9.6 6.4L14.5 8L9.6 9.6L8 14.5L6.4 9.6L1.5 8L6.4 6.4L8 1.5Z"
        fill="currentColor"
        opacity="0.9"
      />
    </svg>
  );
}

/** Paper Pets 风格手绘纸片小猫空状态插画（纯 SVG，无 Emoji） */
export function PaperCatEmptySvg({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="10" y="16" width="44" height="38" rx="10" fill="var(--cozy-surface-muted)" stroke="var(--cozy-border-strong)" strokeWidth="1.6" strokeDasharray="4 3" />
      <path d="M22 28L25 21L30 25.5C31.3 25.2 32.7 25.2 34 25.5L39 21L42 28C44.5 30.2 46 33.3 46 36.8C46 43 40 47 32 47C24 47 18 43 18 36.8C18 33.3 19.5 30.2 22 28Z" fill="var(--cozy-paper)" stroke="var(--cozy-accent)" strokeWidth="1.8" strokeLinejoin="round" />
      <circle cx="27" cy="36" r="1.7" fill="var(--cozy-ink)" />
      <circle cx="37" cy="36" r="1.7" fill="var(--cozy-ink)" />
      <path d="M30 39.2C31.2 40.4 32.8 40.4 34 39.2" stroke="var(--cozy-accent)" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="23.5" cy="38.2" r="2.2" fill="var(--cozy-accent-soft)" />
      <circle cx="40.5" cy="38.2" r="2.2" fill="var(--cozy-accent-soft)" />
    </svg>
  );
}

const PALETTE_SWATCHES: Record<AdminCozyPalette, [string, string]> = {
  peach: ['#F4AFC8', '#DCCCF7'],
  latte: ['#D48C64', '#F2DFC6'],
  mint: ['#6BB587', '#D7F2DF'],
};

/** 精致双色圆形色板点（替代 🥐🌿🌸 Emoji） */
export function PaletteSwatchDot({ palette, size = 13 }: { palette: AdminCozyPalette; size?: number }) {
  const [c1, c2] = PALETTE_SWATCHES[palette] || PALETTE_SWATCHES.peach;
  return (
    <span
      aria-hidden="true"
      style={{
        display: 'inline-block',
        width: size,
        height: size,
        borderRadius: '999px',
        background: `linear-gradient(135deg, ${c1} 0%, ${c1} 52%, ${c2} 52%, ${c2} 100%)`,
        border: '1.5px solid rgba(255,255,255,0.9)',
        boxShadow: '0 0 0 1px rgba(0,0,0,0.08)',
        flexShrink: 0,
      }}
    />
  );
}
