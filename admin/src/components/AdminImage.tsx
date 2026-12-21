import { useEffect, useState, type ImgHTMLAttributes } from 'react';
import { getAuthToken } from '../config/api';

// Only same-origin storage requests may receive the admin access token.
export default function AdminImage({ src, ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  const protectedImage = src?.startsWith('/api/v1/proxy/oss/');
  const [image, setImage] = useState<{ source: string; url: string }>();
  useEffect(() => {
    if (!src || !protectedImage) return;
    const controller = new AbortController();
    let url: string | undefined;
    fetch(src, {
      headers: { Authorization: 'Bearer ' + getAuthToken() },
      signal: controller.signal,
      redirect: 'error',
    }).then(async response => {
      if (!response.ok) return;
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setImage({ source: src, url });
    }).catch(() => {});
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [src, protectedImage]);
  const source = protectedImage ? (image?.source === src ? image?.url : undefined) : src;
  return <img {...props} src={source} referrerPolicy={protectedImage ? props.referrerPolicy : 'no-referrer'} />;
}
