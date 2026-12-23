/* generated using openapi-typescript-codegen -- extended for friend circle */
/* istanbul ignore file */
/* tslint:disable */
/**
 * 创建链接模型
 */
export type LinkCreate = {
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
    is_mutual?: boolean;
};
