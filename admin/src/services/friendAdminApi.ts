import axios from 'axios';
import { OpenAPI } from './core/OpenAPI';
import { getAuthToken } from '../config/api';

const baseUrl = OpenAPI.BASE || '';

const getHeaders = () => ({
  Authorization: `Bearer ${OpenAPI.TOKEN || getAuthToken()}`,
});

export interface FriendApplication {
  id: number;
  apply_type: 'new' | 'edit' | string;
  name: string;
  url: string;
  description: string | null;
  avatar_url: string | null;
  rss_url: string | null;
  email: string | null;
  category: string;
  tags: string | null;
  original_url: string | null;
  note: string | null;
  status: 'pending' | 'approved' | 'rejected' | string;
  review_note: string | null;
  reviewed_at: string | null;
  approved_link_id: number | null;
  ip_address: string | null;
  created_at: string;
  updated_at: string;
}

export interface FriendApplicationListResponse {
  items: FriendApplication[];
  total: number;
  pending_count: number;
}

export interface FriendApprovePayload {
  category?: string;
  tags?: string;
  rss_url?: string;
  is_recommended?: boolean;
  is_mutual?: boolean;
  sort_order?: number;
  review_note?: string;
}

export interface FriendCircleSource {
  id: number;
  name: string;
  url: string;
  avatar: string;
  rss_url: string;
  rss_status: string;
  rss_error: string;
  article_count?: number;
  is_recommended?: boolean;
  is_mutual?: boolean;
  last_article_at?: string | null;
}

export interface FriendCircleArticle {
  id: number;
  link_id: number | null;
  friend_name: string;
  friend_url: string;
  friend_avatar: string;
  title: string;
  article_url: string;
  summary: string;
  published_at: string;
  is_own_site: boolean;
  is_recommended: boolean;
}

export interface FriendCircleOverview {
  stats: {
    total_friends: number;
    subscribed_friends: number;
    total_articles: number;
    own_articles?: number;
    recent_week_articles: number;
    last_sync_at: string | null;
  };
  sources: FriendCircleSource[];
  unsubscribed: FriendCircleSource[];
  articles: FriendCircleArticle[];
}

export interface FriendCircleRefreshResponse {
  message: string;
  total_friends: number;
  subscribed_friends: number;
  failed_friends: number;
  own_articles: number;
  total_articles: number;
  synced_at: string;
}

export type FriendHealthOverview={
  checked_at:string|null;
  items:Record<string,{status:"online"|"slow"|"restricted"|"offline"|"unknown"|"blocked";latency_ms?:number|null;checked_at?:string}>;
  counts:Record<string,{visitor_clicks:number;owner_clicks:number}>;
};
export const friendAdminApi = {
  getHealth:()=>axios.get<FriendHealthOverview>(`${baseUrl}/api/v1/links/health`,{headers:getHeaders()}).then(r=>r.data),
  refreshHealth:()=>axios.post<FriendHealthOverview>(`${baseUrl}/api/v1/links/health/refresh`,{},{headers:getHeaders(),timeout:150000}).then(r=>r.data),
  trackOwnerClick:(link_id:number,event_id:string)=>axios.post(`${baseUrl}/api/v1/links/click`,{link_id,event_id},{headers:getHeaders()}).then(r=>r.data),
  listApplications: (status?: string) =>
    axios
      .get<FriendApplicationListResponse>(`${baseUrl}/api/v1/links/applications`, {
        headers: getHeaders(),
        params: status && status !== 'all' ? { status } : undefined,
      })
      .then((r) => r.data),

  approveApplication: (id: number, payload?: FriendApprovePayload) =>
    axios
      .post(`${baseUrl}/api/v1/links/applications/${id}/approve`, payload || {}, {
        headers: getHeaders(),
      })
      .then((r) => r.data),

  rejectApplication: (id: number, review_note?: string) =>
    axios
      .post<FriendApplication>(
        `${baseUrl}/api/v1/links/applications/${id}/reject`,
        { review_note: review_note || '' },
        { headers: getHeaders() }
      )
      .then((r) => r.data),

  deleteApplication: (id: number) =>
    axios
      .delete(`${baseUrl}/api/v1/links/applications/${id}`, {
        headers: getHeaders(),
      })
      .then((r) => r.data),

  getCircleOverview: (params?: { link_id?: number; q?: string }) =>
    axios
      .get<FriendCircleOverview>(`${baseUrl}/api/v1/links/circle`, {
        headers: getHeaders(),
        params,
      })
      .then((r) => r.data),

  refreshCircle: () =>
    axios
      .post<FriendCircleRefreshResponse>(
        `${baseUrl}/api/v1/links/circle/refresh`,
        {},
        { headers: getHeaders(), timeout: 90000 }
      )
      .then((r) => r.data),
};
