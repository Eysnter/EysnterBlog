import type { AppearanceSettings } from '../pages/Appearance';

export type ArticleResetScope = 'all' | 'shirone' | 'island' | 'shared';

const SHIRONE_ARTICLE_KEYS: readonly (keyof AppearanceSettings['article'])[] = [
  'entranceMotion', 'tocStyle', 'tocDepth', 'tocBadgeStyle', 'tocDefaultExpand',
  'tocIndicatorMode', 'tocAutoExpand', 'tocShowToolbar',
];
const SHARED_ARTICLE_KEYS: readonly (keyof AppearanceSettings['article'])[] = [
  'codeLightTheme', 'codeDarkTheme', 'showLineNumbers', 'lastUpdatedEnable',
  'lastUpdatedMinDays', 'discoveryEnable', 'relatedCount', 'randomCount',
  'shareEnable', 'licenseEnable', 'licenseName', 'licenseUrl',
];

/** Reset only settings owned by the scope currently visible in the article tab. */
export function resetArticleScope(
  current: AppearanceSettings,
  defaults: AppearanceSettings,
  scope: ArticleResetScope,
): AppearanceSettings {
  const resetShirone = scope === 'all' || scope === 'shirone';
  const resetIsland = scope === 'all' || scope === 'island';
  const keys = scope === 'shirone' ? SHIRONE_ARTICLE_KEYS :
    scope === 'shared' ? SHARED_ARTICLE_KEYS : [];
  const article = scope === 'all' ? { ...defaults.article } :
    keys.length ? {
      ...current.article,
      ...Object.fromEntries(Object.entries(defaults.article).filter(([key]) =>
        keys.includes(key as keyof AppearanceSettings['article']))),
    } : current.article;
  return {
    ...current,
    article,
    fonts: resetShirone ? { ...defaults.fonts } : current.fonts,
    island: resetIsland ? { ...current.island, fonts: { ...defaults.island.fonts } } : current.island,
  };
}
