import { MediaType } from '../types';

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function extractYouTubeEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (u.hostname === 'youtu.be') {
      const id = u.pathname.replace(/^\//, '').split('/')[0];
      return /^[a-zA-Z0-9_\-]{6,20}$/.test(id)
        ? `https://www.youtube-nocookie.com/embed/${id}`
        : null;
    }
    if (u.hostname === 'www.youtube.com' || u.hostname === 'youtube.com' || u.hostname === 'm.youtube.com') {
      if (u.pathname === '/watch') {
        const id = u.searchParams.get('v') || '';
        return /^[a-zA-Z0-9_\-]{6,20}$/.test(id)
          ? `https://www.youtube-nocookie.com/embed/${id}`
          : null;
      }
      if (u.pathname.startsWith('/embed/') || u.pathname.startsWith('/shorts/')) {
        const id = u.pathname.split('/')[2] || '';
        return /^[a-zA-Z0-9_\-]{6,20}$/.test(id)
          ? `https://www.youtube-nocookie.com/embed/${id}`
          : null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function guessMediaTypeFromUrl(url: string): MediaType {
  const lower = url.toLowerCase().split('?')[0];
  if (extractYouTubeEmbedUrl(url)) return 'video';
  if (/\.(jpg|jpeg|png|webp|gif)$/.test(lower)) return 'image';
  if (/\.(mp3|wav|ogg|m4a|aac|flac)$/.test(lower)) return 'audio';
  if (/\.(mp4|webm|mov|ogv)$/.test(lower)) return 'video';
  return 'file';
}

export function buildMediaShareUrl(slug: string): string {
  const u = new URL(window.location.href);
  u.search = '';
  u.searchParams.set('page', 'media');
  if (slug) u.searchParams.set('item', slug);
  return u.toString();
}

export function getMediaDownloadHref(item: {
  fileUrl: string;
  originalFileName?: string;
}): string {
  if (item.fileUrl.startsWith('/api/media/file/')) {
    const params = new URLSearchParams({ download: '1' });
    if (item.originalFileName) params.set('name', item.originalFileName);
    return `${item.fileUrl}?${params.toString()}`;
  }
  return item.fileUrl;
}
