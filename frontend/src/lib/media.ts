export function resolveMediaUrl(url?: string | null): string {
  if (!url) return '';

  try {
    const parsed = new URL(url);
    if (
      parsed.pathname.startsWith('/media/') &&
      ['127.0.0.1', 'localhost'].includes(parsed.hostname)
    ) {
      return `/api/media/${parsed.pathname.slice('/media/'.length)}`;
    }
  } catch {
    if (url.startsWith('/media/')) {
      return `/api/media/${url.slice('/media/'.length)}`;
    }
  }

  return url;
}
