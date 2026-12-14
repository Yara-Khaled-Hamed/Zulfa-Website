import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import type { ReadableStream as NodeReadableStream } from 'stream/web';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const TELEGRAM_PAGE_HOSTS = new Set([
  't.me',
  'www.t.me',
  'telegram.me',
  'www.telegram.me',
]);

const ALLOWED_TELEGRAM_CDN_HOST_PATTERNS = [
  /^cdn\d*\.telegram-cdn\.org$/i,
  /^[a-z0-9-]+\.cdn-telegram\.org$/i,
  /^[a-z0-9-]+\.telesco\.pe$/i,
  /^telegram\.org$/i,
  /^www\.telegram\.org$/i,
];

interface ResolvedTelegramMedia {
  resolved: boolean;
  isPublicPost: boolean;
  channel?: string;
  messageId?: string;
  mediaKind?: 'video' | 'audio' | 'pdf' | 'embed' | 'none';
  videoUrl?: string;
  audioUrl?: string;
  documentUrl?: string;
  documentTitle?: string;
  posterUrl?: string;
  embedUrl?: string;
  openUrl: string;
}

const resolveCache = new Map<string, { expiresAt: number; payload: ResolvedTelegramMedia }>();
const CACHE_TTL_MS = 10 * 60 * 1000;

function isAllowedTelegramCdnUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    const ok = ALLOWED_TELEGRAM_CDN_HOST_PATTERNS.some((re) => re.test(host));
    return ok ? parsed : null;
  } catch {
    return null;
  }
}

function parsePublicTelegramPost(rawUrl: string): {
  channel: string;
  messageId: string;
  cleanOpenUrl: string;
  embedUrl: string;
} | null {
  try {
    const normalized = /^https?:\/\//i.test(rawUrl.trim())
      ? rawUrl.trim()
      : `https://${rawUrl.trim()}`;
    const parsed = new URL(normalized);
    if (!TELEGRAM_PAGE_HOSTS.has(parsed.hostname.toLowerCase())) return null;

    const match = parsed.pathname.match(/^(?:\/s)?\/([a-zA-Z0-9_]{4,64})\/(\d{1,12})\/?$/);
    if (!match) return null;
    const channel = match[1];
    const messageId = match[2];
    if (channel.toLowerCase() === 'c' || channel.toLowerCase() === 'joinchat') return null;

    const cleanOpenUrl = `https://t.me/${channel}/${messageId}`;
    return {
      channel,
      messageId,
      cleanOpenUrl,
      embedUrl: `${cleanOpenUrl}?embed=1`,
    };
  } catch {
    return null;
  }
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function extractFirstCdnMatch(html: string, patterns: RegExp[]): string | undefined {
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) {
      const candidate = decodeHtmlEntities(match[1].trim());
      if (isAllowedTelegramCdnUrl(candidate)) {
        return candidate;
      }
    }
  }
  return undefined;
}

async function fetchTelegramHtml(targetUrl: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const response = await fetch(targetUrl, {
      method: 'GET',
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!response.ok) return '';
    const finalHost = new URL(response.url).hostname.toLowerCase();
    if (!TELEGRAM_PAGE_HOSTS.has(finalHost)) return '';
    return await response.text();
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

async function resolveTelegramPost(rawUrl: string): Promise<ResolvedTelegramMedia> {
  const post = parsePublicTelegramPost(rawUrl);
  if (!post) {
    return {
      resolved: false,
      isPublicPost: false,
      mediaKind: 'none',
      openUrl: rawUrl,
    };
  }

  const cached = resolveCache.get(post.cleanOpenUrl);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.payload;
  }

  const embedHtml = await fetchTelegramHtml(`${post.cleanOpenUrl}?embed=1&single=1`);
  const webHtml = embedHtml ? '' : await fetchTelegramHtml(`https://t.me/s/${post.channel}/${post.messageId}`);
  const html = embedHtml || webHtml;

  const videoUrl = extractFirstCdnMatch(html, [
    /<video[^>]+src=["'](https:\/\/[^"']+)["']/i,
    /<source[^>]+src=["'](https:\/\/[^"']+)["'][^>]+type=["']video\//i,
    /data-video=["'](https:\/\/[^"']+)["']/i,
  ]);

  const audioUrl = extractFirstCdnMatch(html, [
    /<audio[^>]+src=["'](https:\/\/[^"']+)["']/i,
    /<source[^>]+src=["'](https:\/\/[^"']+)["'][^>]+type=["']audio\//i,
    /data-audio=["'](https:\/\/[^"']+)["']/i,
    /class=["'][^"']*tgme_widget_message_voice[^"']*["'][^>]*src=["'](https:\/\/[^"']+)["']/i,
  ]);

  const documentUrl = extractFirstCdnMatch(html, [
    /href=["'](https:\/\/cdn[^"']*\.telegram-cdn\.org\/file\/[^"']+)["']/i,
  ]);

  const posterUrl = extractFirstCdnMatch(html, [
    /<video[^>]+poster=["'](https:\/\/[^"']+)["']/i,
  ]);

  const docTitleMatch = html.match(
    /class=["'][^"']*tgme_widget_message_document_title[^"']*["'][^>]*>([^<]+)</i
  );
  const documentTitle = docTitleMatch?.[1] ? decodeHtmlEntities(docTitleMatch[1].trim()) : undefined;

  let mediaKind: ResolvedTelegramMedia['mediaKind'] = 'embed';
  if (videoUrl) mediaKind = 'video';
  else if (audioUrl) mediaKind = 'audio';
  else if (documentUrl && /\.pdf(\?|$)/i.test(`${documentTitle || ''} ${documentUrl}`)) mediaKind = 'pdf';

  const payload: ResolvedTelegramMedia = {
    resolved: Boolean(videoUrl || audioUrl || documentUrl),
    isPublicPost: true,
    channel: post.channel,
    messageId: post.messageId,
    mediaKind,
    videoUrl,
    audioUrl,
    documentUrl,
    documentTitle,
    posterUrl,
    embedUrl: post.embedUrl,
    openUrl: post.cleanOpenUrl,
  };

  resolveCache.set(post.cleanOpenUrl, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    payload,
  });

  return payload;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.get('/api/telegram/resolve', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    if (!rawUrl || rawUrl.length > 500) {
      res.status(400).json({ resolved: false, isPublicPost: false, openUrl: '' });
      return;
    }

    const result = await resolveTelegramPost(rawUrl);
    res.json(result);
  });

  app.get('/api/telegram/stream', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const allowedUrl = isAllowedTelegramCdnUrl(rawUrl);
    if (!allowedUrl) {
      res.status(400).send('Invalid media source');
      return;
    }

    const controller = new AbortController();
    req.on('close', () => controller.abort());

    try {
      const upstreamHeaders: Record<string, string> = {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
      };
      const rangeHeader = req.headers.range;
      if (typeof rangeHeader === 'string' && /^bytes=\d*-\d*$/i.test(rangeHeader)) {
        upstreamHeaders.Range = rangeHeader;
      }

      const upstream = await fetch(allowedUrl.toString(), {
        method: 'GET',
        headers: upstreamHeaders,
        redirect: 'manual',
        signal: controller.signal,
      });

      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status).send('Media unavailable');
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
      const safeType = /^(video|audio|image|application\/pdf|application\/octet-stream)/i.test(
        contentType
      )
        ? contentType
        : 'application/octet-stream';

      res.status(upstream.status);
      res.setHeader('Content-Type', safeType);
      res.setHeader('Cache-Control', 'private, max-age=300');

      const acceptRanges = upstream.headers.get('accept-ranges');
      if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);

      const contentLength = upstream.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);

      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);

      if (!upstream.body) {
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(upstream.body as unknown as NodeReadableStream);
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502);
        res.end();
      });
      nodeStream.pipe(res);
    } catch {
      if (!res.headersSent) {
        res.status(502).send('Failed to stream media');
      }
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Not built');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Zulfi Academy server listening on port ${PORT}`);
  });
}

void startServer();
