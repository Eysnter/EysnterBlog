export type IslandArticleMetaStyle = "journal" | "icons" | "bottom-text" | "top-text";
export type IslandArticleCoverRatio = "auto" | "16:9" | "3:2" | "4:3" | "1:1";
export type IslandArticleCardDensity = "auto" | "compact" | "comfortable";
export interface IslandArticleCardSettings {
  postCardMetaStyle: IslandArticleMetaStyle;
  postCardDensity: IslandArticleCardDensity;
  postCardCoverFit: "cover" | "contain";
  postCardCoverRatio: IslandArticleCoverRatio;
  postCardCoverWidth: number;
  postCardExcerptLines: number;
  postCardTagLimit: number;
  postCardShowTags: boolean;
  postCardShowDate: boolean;
  postCardShowCategory: boolean;
  postCardShowStats: boolean;
}

export const DEFAULT_ISLAND_ARTICLE_CARD_SETTINGS: IslandArticleCardSettings = {
  postCardMetaStyle: "journal", postCardDensity: "auto",
  postCardCoverFit: "cover", postCardCoverRatio: "auto", postCardCoverWidth: 36,
  postCardExcerptLines: 3, postCardTagLimit: 2,
  postCardShowTags: true, postCardShowDate: true, postCardShowCategory: true, postCardShowStats: true,
};

export function normalizeIslandArticleCardSettings(raw: unknown): IslandArticleCardSettings {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  const choice = <T extends string>(key: string, values: readonly T[], fallback: T): T =>
    values.includes(r[key] as T) ? r[key] as T : fallback;
  const count = (key: string, min: number, max: number, fallback: number) => {
    const n = r[key];
    return typeof n === "number" && Number.isFinite(n) ? Math.round(Math.max(min, Math.min(max, n))) : fallback;
  };
  const toggle = (key: string) => r[key] !== false;
  return {
    postCardMetaStyle: choice("postCardMetaStyle", ["journal", "icons", "bottom-text", "top-text"], "journal"),
    postCardDensity: choice("postCardDensity", ["auto", "compact", "comfortable"], "auto"),
    postCardCoverFit: choice("postCardCoverFit", ["cover", "contain"], "cover"),
    postCardCoverRatio: choice("postCardCoverRatio", ["auto", "16:9", "3:2", "4:3", "1:1"], "auto"),
    postCardCoverWidth: count("postCardCoverWidth", 25, 50, 36),
    postCardExcerptLines: count("postCardExcerptLines", 1, 6, 3),
    postCardTagLimit: count("postCardTagLimit", 0, 12, 2),
    postCardShowTags: toggle("postCardShowTags"), postCardShowDate: toggle("postCardShowDate"),
    postCardShowCategory: toggle("postCardShowCategory"), postCardShowStats: toggle("postCardShowStats"),
  };
}

export function islandArticleCardVariables(settings: IslandArticleCardSettings) {
  return {
    "--ij-post-cover-width": settings.postCardCoverWidth + "%",
    "--ij-post-cover-ratio": (settings.postCardCoverRatio === "auto" ? "16:9" : settings.postCardCoverRatio).replace(":"," / "),
    "--ij-post-cover-fit": settings.postCardCoverFit,
    "--ij-post-excerpt-lines": settings.postCardExcerptLines,
  };
}
