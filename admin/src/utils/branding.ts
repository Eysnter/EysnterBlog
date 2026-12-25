/*
 * 站点与后台品牌：侧栏品牌名、标签页标题、登录页标语与 favicon。
 * 默认使用 Eysnter，并从「网站配置」接口同步后台自定义配置。
 */
import axios from 'axios';

export interface AdminBranding {
  brandName: string;
  pageTitle: string;
  loginSubtitle: string;
  siteIcon?: string | null;
  profileImage?: string | null;
}

export const DEFAULT_SITE_NAME = 'Eysnter Blog';
export const DEFAULT_PROFILE_IMAGE = '/images/default-profile.png';

export const DEFAULT_ADMIN_BRANDING: AdminBranding = {
  brandName: DEFAULT_SITE_NAME,
  pageTitle: 'Eysnter Blog 博客后台管理系统',
  loginSubtitle: 'Eysnter Blog · 管理你的内容与世界',
  siteIcon: null,
  profileImage: null,
};

export const ADMIN_BRANDING_EVENT = 'admin-branding-updated';

let cachedBranding: AdminBranding = { ...DEFAULT_ADMIN_BRANDING };

export function getCachedAdminBranding(): AdminBranding {
  return cachedBranding;
}

export function extractAdminBranding(rawConfig: Record<string, unknown> | null | undefined): AdminBranding {
  const appearance = (rawConfig?.appearance_settings as Record<string, unknown> | undefined) || {};
  const admin = (appearance.admin as Record<string, unknown> | undefined) || {};
  const brandName =
    typeof admin.brandName === 'string' && admin.brandName.trim()
      ? admin.brandName.trim()
      : typeof rawConfig?.site_name === 'string' && rawConfig.site_name.trim()
        ? rawConfig.site_name.trim()
        : DEFAULT_ADMIN_BRANDING.brandName;
  const pageTitle =
    typeof admin.pageTitle === 'string' && admin.pageTitle.trim()
      ? admin.pageTitle.trim()
      : `${brandName} 博客后台管理系统`;
  const loginSubtitle =
    typeof admin.loginSubtitle === 'string' && admin.loginSubtitle.trim()
      ? admin.loginSubtitle.trim()
      : `${/\bBlog$/i.test(brandName) ? brandName : brandName + ' Blog'} · 管理你的内容与世界`;
  const siteIcon =
    typeof rawConfig?.site_icon === 'string' && rawConfig.site_icon.trim()
      ? rawConfig.site_icon.trim()
      : null;
  const profileImage = typeof rawConfig?.profile_image === 'string' && rawConfig.profile_image.trim() ? rawConfig.profile_image.trim() : null;
  return { brandName, pageTitle, loginSubtitle, siteIcon, profileImage };
}

export function broadcastAdminBranding(next: Partial<AdminBranding>): void {
  cachedBranding = { ...cachedBranding, ...next };
  if (cachedBranding.pageTitle) {
    document.title = cachedBranding.pageTitle;
  }
  if (cachedBranding.siteIcon) {
    setFavicon(cachedBranding.siteIcon);
  }
  window.dispatchEvent(new CustomEvent(ADMIN_BRANDING_EVENT, { detail: cachedBranding }));
}

export async function applySiteBranding(): Promise<AdminBranding> {
  document.title = cachedBranding.pageTitle;
  try {
    const res = await axios.get('/api/v1/site-config/public', { withCredentials: true });
    const resolved = extractAdminBranding(res.data);
    broadcastAdminBranding(resolved);
    return resolved;
  } catch {
    return cachedBranding;
  }
}

function setFavicon(href: string): void {
  document.querySelectorAll('link[rel~="icon"]').forEach((el) => el.remove());
  const link = document.createElement('link');
  link.rel = 'icon';
  link.href = href;
  document.head.appendChild(link);
}
