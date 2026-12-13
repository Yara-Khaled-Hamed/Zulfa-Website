import type { Lecture, Quiz } from '../types/academy';

export function formatArabicDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat('ar-EG', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatArabicDateShort(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat('ar-EG', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function toLocalDateTimeInput(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const h = pad(date.getHours());
  const min = pad(date.getMinutes());
  return `${y}-${m}-${d}T${h}:${min}`;
}

export function fromLocalDateTimeInput(localValue: string): string {
  if (!localValue) return new Date().toISOString();
  const date = new Date(localValue);
  if (Number.isNaN(date.getTime())) return new Date().toISOString();
  return date.toISOString();
}

export function getLectureAvailability(lecture: Lecture, nowMs: number): 'released' | 'upcoming' {
  const releaseMs = lecture.releaseTimestamp
    ? lecture.releaseTimestamp.toMillis()
    : Date.parse(lecture.releaseAt);
  if (Number.isNaN(releaseMs)) return 'released';
  return nowMs >= releaseMs ? 'released' : 'upcoming';
}

export type QuizWindowState = 'upcoming' | 'open' | 'closed';

export function getQuizWindowState(quiz: Quiz, nowMs: number): QuizWindowState {
  const openMs = quiz.openTimestamp ? quiz.openTimestamp.toMillis() : Date.parse(quiz.openAt);
  const closeMs = quiz.closeTimestamp ? quiz.closeTimestamp.toMillis() : Date.parse(quiz.closeAt);
  if (Number.isNaN(openMs) || Number.isNaN(closeMs)) return 'open';
  if (nowMs < openMs) return 'upcoming';
  if (nowMs > closeMs) return 'closed';
  return 'open';
}

export function formatRemainingTime(targetMs: number, nowMs: number): string {
  const diff = Math.max(0, targetMs - nowMs);
  const totalMinutes = Math.floor(diff / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) {
    return `${days} يوم و ${hours} ساعة`;
  }
  if (hours > 0) {
    return `${hours} ساعة و ${minutes} دقيقة`;
  }
  return `${minutes} دقيقة`;
}

export function getEmbedVideoInfo(rawUrl: string): { kind: 'iframe' | 'video' | 'link'; src: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { kind: 'link', src: '' };

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host.includes('youtube.com') || host.includes('youtu.be')) {
      let videoId = '';
      if (host.includes('youtu.be')) {
        videoId = parsed.pathname.replace('/', '');
      } else if (parsed.pathname.includes('/embed/')) {
        videoId = parsed.pathname.split('/embed/')[1]?.split('/')[0] || '';
      } else {
        videoId = parsed.searchParams.get('v') || '';
      }
      if (videoId) {
        return { kind: 'iframe', src: `https://www.youtube.com/embed/${videoId}` };
      }
    }
    if (host.includes('vimeo.com')) {
      const id = parsed.pathname.split('/').filter(Boolean).pop();
      if (id) {
        return { kind: 'iframe', src: `https://player.vimeo.com/video/${id}` };
      }
    }
    if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(parsed.pathname)) {
      return { kind: 'video', src: trimmed };
    }
    return { kind: 'link', src: trimmed };
  } catch {
    return { kind: 'link', src: trimmed };
  }
}

export function getMaterialTypeLabel(type: string): string {
  switch (type) {
    case 'pdf':
      return 'مذكرة PDF';
    case 'slides':
      return 'عرض تقديمي';
    case 'audio':
      return 'تسجيل صوتي';
    default:
      return 'ملخص ومراجع';
  }
}

function extractGoogleDriveFileId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (!parsed.hostname.includes('drive.google.com')) return null;
    const match = parsed.pathname.match(/\/file\/d\/([^/]+)/);
    if (match?.[1]) return match[1];
    return parsed.searchParams.get('id');
  } catch {
    return null;
  }
}

export function getAudioUrlInfo(rawUrl: string): {
  streamUrl: string;
  downloadUrl: string;
  isDriveIframe: boolean;
  drivePreviewUrl: string;
} {
  const trimmed = rawUrl.trim();
  const driveId = extractGoogleDriveFileId(trimmed);
  if (driveId) {
    return {
      streamUrl: `https://drive.google.com/uc?export=download&id=${driveId}`,
      downloadUrl: `https://drive.google.com/uc?export=download&id=${driveId}`,
      isDriveIframe: true,
      drivePreviewUrl: `https://drive.google.com/file/d/${driveId}/preview`,
    };
  }
  return {
    streamUrl: trimmed,
    downloadUrl: trimmed,
    isDriveIframe: false,
    drivePreviewUrl: '',
  };
}

export function getPdfUrlInfo(rawUrl: string): {
  embedUrl: string;
  downloadUrl: string;
  originalUrl: string;
} {
  const trimmed = rawUrl.trim();
  const driveId = extractGoogleDriveFileId(trimmed);
  if (driveId) {
    return {
      embedUrl: `https://drive.google.com/file/d/${driveId}/preview`,
      downloadUrl: `https://drive.google.com/uc?export=download&id=${driveId}`,
      originalUrl: trimmed,
    };
  }
  if (/\.pdf(\?.*)?$/i.test(trimmed)) {
    return {
      embedUrl: `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(trimmed)}`,
      downloadUrl: trimmed,
      originalUrl: trimmed,
    };
  }
  return {
    embedUrl: trimmed,
    downloadUrl: trimmed,
    originalUrl: trimmed,
  };
}

