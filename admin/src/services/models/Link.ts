/* generated using openapi-typescript-codegen -- extended for friend circle */
/* istanbul ignore file */
/* tslint:disable */
/**
 * 链接响应模型
 */
export type Link = {
    name: string;
    url: string;
    description?: (string | null);
    image_url?: (string | null);
    image_type?: (string | null);
    tags?: (string | null);
    category?: string;
    is_active?: boolean;
    sort_order?: number;
    rss_url?: (string | null);
    is_recommended?: boolean;
    recommendation_tier?: ("static" | "animated" | null);
    recommendation_reason?: (string | null);
    visibility_status?: ("normal" | "temporarily_unavailable" | null);
    unavailable_since?: (string | null);
    is_mutual?: boolean;
    rss_status?: (string | null);
    rss_error?: (string | null);
    rss_feed_url?: (string | null);
    last_article_at?: (string | null);
    last_rss_sync_at?: (string | null);
    id: number;
    created_at: string;
    updated_at: string;
};
