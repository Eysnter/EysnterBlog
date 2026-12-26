/* generated using openapi-typescript-codegen -- extended for friend circle */
/* istanbul ignore file */
/* tslint:disable */
/**
 * 更新链接模型
 */
export type LinkUpdate = {
    name?: (string | null);
    url?: (string | null);
    description?: (string | null);
    image_url?: (string | null);
    tags?: (string | null);
    category?: (string | null);
    is_active?: (boolean | null);
    sort_order?: (number | null);
    rss_url?: (string | null);
    is_recommended?: (boolean | null);
    recommendation_tier?: ("static" | "animated" | null);
    recommendation_reason?: (string | null);
    visibility_status?: ("normal" | "temporarily_unavailable" | null);
    is_mutual?: (boolean | null);
};
