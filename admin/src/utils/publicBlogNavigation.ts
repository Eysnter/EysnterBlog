/**
 * Public navigation is separate from the strict trusted-preview renderer policy.
 * An operator may configure a different public domain for community deployments.
 */
function normalizedOrigin(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw.trim());
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
        url.pathname !== '/' || url.search || url.hash) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function resolvePublicBlogOrigin(adminOrigin: string, configured?: string): string {
  const explicit = normalizedOrigin(configured);
  if (explicit) return explicit;

  const current = normalizedOrigin(adminOrigin);
  if (!current) return 'http://127.0.0.1:13471';
  const admin = new URL(current);
  if (['127.0.0.1', 'localhost', '[::1]'].includes(admin.hostname)) {
    if (admin.port === '15173') admin.port = '13471';
    else if (admin.port === '18373') admin.port = '18371';
    return admin.origin;
  }
  if (admin.hostname.startsWith('admin.')) {
    admin.hostname = 'blog.' + admin.hostname.slice('admin.'.length);
  }
  return admin.origin;
}

/** Build only site-relative links. Never forward untrusted external URLs. */
export function publicBlogHref(
  path = '/',
  adminOrigin = window.location.origin,
  configured = import.meta.env?.VITE_PUBLIC_BLOG_ORIGIN,
): string {
  const origin = resolvePublicBlogOrigin(adminOrigin, configured);
  if (!path.startsWith('/') || path.startsWith('//') || /[\\\x00-\x1F]/.test(path)) return origin + '/';
  try {
    const target = new URL(path, origin);
    return target.origin === origin ? target.href : origin + '/';
  } catch {
    return origin + '/';
  }
}
