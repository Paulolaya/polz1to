import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import fs from 'node:fs';
import express, { type Request, type Response } from 'express';
import dotenv from 'dotenv';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Safe platform definitions for social video extraction
type PlatformId =
  | 'tiktok'
  | 'instagram'
  | 'facebook'
  | 'youtube'
  | 'twitter'
  | 'reddit'
  | 'vimeo'
  | 'threads'
  | 'direct';

const ALLOWED_MEDIA_HOSTS = [
  'tiktok.com',
  'vm.tiktok.com',
  'vt.tiktok.com',
  'tiktokcdn.com',
  'tiktokcdn-us.com',
  'tikwm.com',
  'instagram.com',
  'cdninstagram.com',
  'fbcdn.net',
  'facebook.com',
  'fb.watch',
  'youtube.com',
  'youtu.be',
  'googlevideo.com',
  'twitter.com',
  'x.com',
  'twimg.com',
  'reddit.com',
  'redd.it',
  'v.redd.it',
  'vimeo.com',
  'vimeocdn.com',
  'threads.net',
];

const MAX_MEDIA_BYTES = 150 * 1024 * 1024; // 150 MB cap
const MAX_PROXY_TOKENS = 100;
const TOKEN_TTL_MS = 15 * 60 * 1000;

interface ProxyEntry {
  url: string;
  contentType?: string;
  createdAt: number;
  referer?: string;
}

const proxyRegistry = new Map<string, ProxyEntry>();

function pruneProxyRegistry() {
  const now = Date.now();
  for (const [k, v] of proxyRegistry.entries()) {
    if (now - v.createdAt > TOKEN_TTL_MS) {
      proxyRegistry.delete(k);
    }
  }
  while (proxyRegistry.size > MAX_PROXY_TOKENS) {
    const oldestKey = proxyRegistry.keys().next().value;
    if (!oldestKey) break;
    proxyRegistry.delete(oldestKey);
  }
}

function registerProxyUrl(url: string, options?: { contentType?: string; referer?: string }): string {
  pruneProxyRegistry();
  const token = crypto.randomBytes(24).toString('hex');
  proxyRegistry.set(token, {
    url,
    contentType: options?.contentType,
    referer: options?.referer,
    createdAt: Date.now(),
  });
  return `/api/proxy-media?token=${token}`;
}

function isPrivateIp(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    if (parts.length !== 4 || parts.some(Number.isNaN)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // Carrier-grade NAT
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }
  if (net.isIPv6(normalized)) {
    if (
      normalized === '::1' ||
      normalized === '::' ||
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('fe80') ||
      normalized.startsWith('ff')
    ) {
      return true;
    }
    if (normalized.startsWith('::ffff:')) {
      return isPrivateIp(normalized.slice(7));
    }
    return false;
  }
  return true;
}

async function validateExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('La URL no tiene un formato válido.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Solo se permiten enlaces http:// o https://.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Este tipo de dirección no está permitido.');
  }
  if (net.isIP(hostname) && isPrivateIp(hostname)) {
    throw new Error('La dirección de destino es privada y no está permitida.');
  }
  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records.length || records.some((r) => isPrivateIp(r.address))) {
      throw new Error('El destino resuelve a una red privada no permitida.');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('no permitida')) {
      throw err;
    }
    throw new Error('No se pudo verificar el dominio del enlace.');
  }
  return parsed;
}

function hostMatchesList(hostname: string, list: string[]): boolean {
  const lower = hostname.toLowerCase();
  return list.some((allowed) => lower === allowed || lower.endsWith(`.${allowed}`));
}

function detectPlatform(url: URL): PlatformId {
  const h = url.hostname.toLowerCase();
  if (h.includes('tiktok.com')) return 'tiktok';
  if (h.includes('instagram.com')) return 'instagram';
  if (h.includes('facebook.com') || h.includes('fb.watch') || h.includes('fb.com')) return 'facebook';
  if (h.includes('youtube.com') || h.includes('youtu.be')) return 'youtube';
  if (h.includes('twitter.com') || h.includes('x.com')) return 'twitter';
  if (h.includes('reddit.com') || h.includes('redd.it')) return 'reddit';
  if (h.includes('vimeo.com')) return 'vimeo';
  if (h.includes('threads.net')) return 'threads';
  return 'direct';
}

function isLikelyDirectVideoPath(pathname: string): boolean {
  return /\.(mp4|webm|mov|m4v|ogv)(\?|$)/i.test(pathname);
}

async function safeFetchWithFinalUrl(
  url: string,
  init: RequestInit & { maxRedirects?: number } = {},
): Promise<{ res: globalThis.Response; finalUrl: string }> {
  let currentUrl = url;
  const maxRedirects = init.maxRedirects ?? 5;
  for (let i = 0; i <= maxRedirects; i++) {
    await validateExternalUrl(currentUrl);
    const res = await fetch(currentUrl, {
      ...init,
      redirect: 'manual',
      signal: init.signal ?? AbortSignal.timeout(12000),
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) return { res, finalUrl: currentUrl };
      currentUrl = new URL(loc, currentUrl).toString();
      continue;
    }
    return { res, finalUrl: currentUrl };
  }
  throw new Error('Demasiadas redirecciones al acceder al enlace.');
}

async function safeFetch(
  url: string,
  init: RequestInit & { maxRedirects?: number } = {},
): Promise<globalThis.Response> {
  const { res } = await safeFetchWithFinalUrl(url, init);
  return res;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replaceAll('&amp;', '&')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    });
}

function extractMetaContent(html: string, property: string): string | null {
  const escaped = property.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern1 = new RegExp(
    `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
    'i',
  );
  const pattern2 = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`,
    'i',
  );
  const match = html.match(pattern1) || html.match(pattern2);
  return match ? decodeHtmlEntities(match[1]) : null;
}

interface ExtractResult {
  ok: boolean;
  platform: PlatformId;
  title: string;
  author?: string;
  thumbnailUrl?: string;
  videoProxyUrl?: string;
  audioProxyUrl?: string;
  durationSec?: number;
  sourceUrl: string;
  message?: string;
}

async function tryCobaltExtraction(targetUrl: string): Promise<Partial<ExtractResult> | null> {
  const cobaltEndpoint = (process.env.COBALT_API_URL || '').trim();
  if (!cobaltEndpoint) return null;
  try {
    const endpointUrl = await validateExternalUrl(cobaltEndpoint);
    const apiUrl = endpointUrl.toString().replace(/\/$/, '') + '/';
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        url: targetUrl,
        videoQuality: '1080',
        filenameStyle: 'basic',
        downloadMode: 'auto',
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      status?: string;
      url?: string;
      filename?: string;
    };
    if ((data.status === 'tunnel' || data.status === 'redirect' || data.status === 'stream') && data.url) {
      await validateExternalUrl(data.url);
      return {
        videoProxyUrl: registerProxyUrl(data.url, { contentType: 'video/mp4' }),
        title: data.filename || 'Video importado',
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function tryTikTokExtraction(targetUrl: string): Promise<Partial<ExtractResult> | null> {
  // Inspired by public open-source TikTok extractors (TikWM JSON endpoint)
  try {
    const apiUrl = `https://www.tikwm.com/api/?url=${encodeURIComponent(targetUrl)}&hd=1`;
    const res = await safeFetch(apiUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; CorteRapido/1.0)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      code?: number;
      data?: {
        title?: string;
        duration?: number;
        cover?: string;
        hdplay?: string;
        play?: string;
        music?: string;
        author?: { nickname?: string; unique_id?: string };
      };
    };
    if (json.code !== 0 || !json.data) return null;
    const videoUrl = json.data.hdplay || json.data.play;
    if (!videoUrl) return null;
    await validateExternalUrl(videoUrl);
    let thumbProxy: string | undefined;
    if (json.data.cover) {
      try {
        await validateExternalUrl(json.data.cover);
        thumbProxy = registerProxyUrl(json.data.cover, {
          contentType: 'image/jpeg',
          referer: 'https://www.tiktok.com/',
        });
      } catch {
        thumbProxy = undefined;
      }
    }
    let audioProxy: string | undefined;
    if (json.data.music) {
      try {
        await validateExternalUrl(json.data.music);
        audioProxy = registerProxyUrl(json.data.music, {
          contentType: 'audio/mpeg',
          referer: 'https://www.tiktok.com/',
        });
      } catch {
        audioProxy = undefined;
      }
    }
    return {
      title: json.data.title?.slice(0, 120) || 'Video de TikTok',
      author: json.data.author?.nickname || json.data.author?.unique_id,
      durationSec: typeof json.data.duration === 'number' ? json.data.duration : undefined,
      thumbnailUrl: thumbProxy,
      audioProxyUrl: audioProxy,
      videoProxyUrl: registerProxyUrl(videoUrl, {
        contentType: 'video/mp4',
        referer: 'https://www.tiktok.com/',
      }),
    };
  } catch {
    return null;
  }
}

async function tryDirectVideo(parsed: URL): Promise<Partial<ExtractResult> | null> {
  try {
    const res = await safeFetch(parsed.toString(), {
      method: 'HEAD',
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; CorteRapido/1.0)' },
      signal: AbortSignal.timeout(8000),
    });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const looksLikeVideo = ct.startsWith('video/') || isLikelyDirectVideoPath(parsed.pathname);
    if (!looksLikeVideo) return null;
    const fileName = decodeURIComponent(parsed.pathname.split('/').pop() || 'video.mp4');
    return {
      title: fileName.slice(0, 100),
      videoProxyUrl: registerProxyUrl(parsed.toString(), {
        contentType: ct.startsWith('video/') ? ct : 'video/mp4',
      }),
    };
  } catch {
    if (isLikelyDirectVideoPath(parsed.pathname)) {
      const fileName = decodeURIComponent(parsed.pathname.split('/').pop() || 'video.mp4');
      return {
        title: fileName.slice(0, 100),
        videoProxyUrl: registerProxyUrl(parsed.toString(), { contentType: 'video/mp4' }),
      };
    }
    return null;
  }
}

async function tryOEmbedMetadata(
  targetUrl: string,
  platform: PlatformId,
): Promise<Partial<ExtractResult> | null> {
  let endpoint: string | null = null;
  if (platform === 'youtube') {
    endpoint = `https://www.youtube.com/oembed?url=${encodeURIComponent(targetUrl)}&format=json`;
  } else if (platform === 'tiktok') {
    endpoint = `https://www.tiktok.com/oembed?url=${encodeURIComponent(targetUrl)}`;
  } else if (platform === 'vimeo') {
    endpoint = `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(targetUrl)}`;
  }
  if (!endpoint) return null;
  try {
    const res = await safeFetch(endpoint, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    };
    let thumbProxy: string | undefined;
    if (data.thumbnail_url) {
      try {
        await validateExternalUrl(data.thumbnail_url);
        thumbProxy = registerProxyUrl(data.thumbnail_url, { contentType: 'image/jpeg' });
      } catch {
        thumbProxy = undefined;
      }
    }
    return {
      title: data.title?.slice(0, 120),
      author: data.author_name?.slice(0, 80),
      thumbnailUrl: thumbProxy,
    };
  } catch {
    return null;
  }
}

const CHROME_HTML_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
  'Sec-Ch-Ua': '"Not/A)Brand";v="8", "Chromium";v="126", "Google Chrome";v="126"',
  'Sec-Ch-Ua-Mobile': '?0',
  'Sec-Ch-Ua-Platform': '"Windows"',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Sec-Fetch-User': '?1',
  'Upgrade-Insecure-Requests': '1',
};

function safeJsonUnescapeUrl(raw: string): string | null {
  try {
    const parsed = JSON.parse(`"${raw}"`) as string;
    const cleaned = decodeHtmlEntities(parsed)
      .replaceAll('\\u00253A', ':')
      .replaceAll('\\u00252F', '/')
      .replaceAll('\\u00253F', '?')
      .replaceAll('\\u00253D', '=')
      .replaceAll('\\u002526', '&');
    if (!cleaned.startsWith('http://') && !cleaned.startsWith('https://')) return null;
    return cleaned;
  } catch {
    return null;
  }
}

function findFirstJsonUrlByKeys(text: string, keys: string[]): string | null {
  for (const key of keys) {
    const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`"${escapedKey}"\\s*:\\s*"((?:\\\\.|[^"\\\\])+)"`, 'i');
    const match = text.match(regex);
    if (match?.[1]) {
      const url = safeJsonUnescapeUrl(match[1]);
      if (url && !url.endsWith('.html')) {
        return url;
      }
    }
  }
  return null;
}

function extractFacebookVideoId(rawUrl: string): string | null {
  const patterns = [
    /\/reel\/(\d+)/i,
    /\/reels\/(\d+)/i,
    /\/videos\/(?:[^/]+\/)?(\d+)/i,
    /[?&]v=(\d+)/i,
    /\/watch\/?\?.*v=(\d+)/i,
    /\/story\.php\?.*story_fbid=(\d+)/i,
  ];
  for (const pattern of patterns) {
    const match = rawUrl.match(pattern);
    if (match?.[1]) return match[1];
  }
  return null;
}

async function readTextWithLimit(res: globalThis.Response, maxChars: number): Promise<string> {
  const text = await res.text();
  return text.length > maxChars ? text.slice(0, maxChars) : text;
}

function extractFacebookFromHtml(html: string, preferredVideoId?: string | null): {
  videoUrl: string | null;
  title: string | null;
  thumbnailUrl: string | null;
} {
  const hdKeys = ['browser_native_hd_url', 'hd_src_no_ratelimit', 'hd_src', 'playable_url_quality_hd'];
  const sdKeys = ['browser_native_sd_url', 'sd_src_no_ratelimit', 'sd_src', 'playable_url'];
  const allKeys = [...hdKeys, ...sdKeys, 'progressive_url'];

  let videoUrl: string | null = null;

  // Prefer the exact JSON segment belonging to the requested video ID (avoids picking a recommended reel)
  if (preferredVideoId) {
    const idTokens = [`"video_id":"${preferredVideoId}"`, `"id":"${preferredVideoId}"`, `"target_id":"${preferredVideoId}"`];
    for (const token of idTokens) {
      let pos = html.indexOf(token);
      while (pos !== -1) {
        const start = Math.max(0, pos - 4000);
        const end = Math.min(html.length, pos + 18000);
        const slice = html.slice(start, end);
        const candidate = findFirstJsonUrlByKeys(slice, allKeys);
        if (candidate && candidate.includes('fbcdn.net')) {
          videoUrl = candidate;
          break;
        }
        pos = html.indexOf(token, pos + token.length);
      }
      if (videoUrl) break;
    }
  }

  // Fallback: first matching HD or SD direct video URL in page
  if (!videoUrl) {
    const hd = findFirstJsonUrlByKeys(html, hdKeys);
    const sd = findFirstJsonUrlByKeys(html, sdKeys);
    const prog = findFirstJsonUrlByKeys(html, ['progressive_url']);
    const candidate = hd || sd || prog;
    if (candidate && (candidate.includes('fbcdn.net') || candidate.includes('.mp4'))) {
      videoUrl = candidate;
    }
  }

  // Check og:video as last resort
  if (!videoUrl) {
    const ogVideo =
      extractMetaContent(html, 'og:video:secure_url') ||
      extractMetaContent(html, 'og:video:url') ||
      extractMetaContent(html, 'og:video');
    if (ogVideo && (ogVideo.includes('fbcdn.net') || ogVideo.includes('.mp4'))) {
      videoUrl = ogVideo;
    }
  }

  const rawTitle =
    extractMetaContent(html, 'og:title') ||
    extractMetaContent(html, 'twitter:title') ||
    html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] ||
    null;

  const title = rawTitle
    ? decodeHtmlEntities(rawTitle)
        .replace(/\s*\|\s*Facebook\s*$/i, '')
        .trim()
        .slice(0, 120)
    : null;

  let thumbnailUrl = extractMetaContent(html, 'og:image');
  if (!thumbnailUrl) {
    const thumbMatch = html.match(/"preferred_thumbnail"\s*:\s*\{\s*"image"\s*:\s*\{\s*"uri"\s*:\s*"((?:\\.|[^"\\\\])+)"/);
    if (thumbMatch?.[1]) {
      thumbnailUrl = safeJsonUnescapeUrl(thumbMatch[1]);
    }
  }

  return { videoUrl, title, thumbnailUrl };
}

async function tryFacebookExtraction(parsed: URL): Promise<Partial<ExtractResult> | null> {
  const referer = 'https://www.facebook.com/';
  let videoId = extractFacebookVideoId(parsed.toString());
  let bestMeta: { title?: string; thumbnailUrl?: string } = {};

  const tryUrlList: Array<{ url: string; sourceLabel: string }> = [];

  // 1. Canonical plugins/video.php endpoint (small HTML, strictly scoped to the requested video!)
  tryUrlList.push({
    url: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(parsed.toString())}&show_text=0`,
    sourceLabel: 'plugin',
  });

  // 2. Direct desktop URL (follows fb.watch and /share/r/ redirects)
  tryUrlList.push({
    url: parsed.toString(),
    sourceLabel: 'direct',
  });

  // 3. Canonical watch URL if we have a numeric ID
  if (videoId) {
    tryUrlList.push({
      url: `https://www.facebook.com/watch/?v=${videoId}`,
      sourceLabel: 'watch',
    });
  }

  const seenUrls = new Set<string>();
  for (const candidate of tryUrlList) {
    if (seenUrls.has(candidate.url)) continue;
    seenUrls.add(candidate.url);

    try {
      const { res, finalUrl } = await safeFetchWithFinalUrl(candidate.url, {
        headers: CHROME_HTML_HEADERS,
        signal: AbortSignal.timeout(14000),
      });
      if (!res.ok) continue;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('text/html')) continue;

      // Update ID if a share/fb.watch redirect revealed the real numeric ID
      if (!videoId && finalUrl) {
        videoId = extractFacebookVideoId(finalUrl);
        if (videoId) {
          const watchUrl = `https://www.facebook.com/watch/?v=${videoId}`;
          const pluginUrl = `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(watchUrl)}&show_text=0`;
          if (!seenUrls.has(pluginUrl)) {
            tryUrlList.push({ url: pluginUrl, sourceLabel: 'resolved-plugin' });
          }
          if (!seenUrls.has(watchUrl)) {
            tryUrlList.push({ url: watchUrl, sourceLabel: 'resolved-watch' });
          }
        }
      }

      // Facebook reel pages are frequently 1.5–2.5 MB, so read up to 4 MB
      const html = await readTextWithLimit(res, 4_000_000);
      const extracted = extractFacebookFromHtml(html, videoId);

      if (extracted.title && !bestMeta.title && !/^descubre v[ií]deos|^log in|^iniciar sesi[oó]n|^facebook$/i.test(extracted.title)) {
        bestMeta.title = extracted.title;
      }
      if (extracted.thumbnailUrl && !bestMeta.thumbnailUrl) {
        try {
          await validateExternalUrl(extracted.thumbnailUrl);
          bestMeta.thumbnailUrl = registerProxyUrl(extracted.thumbnailUrl, {
            contentType: 'image/jpeg',
            referer,
          });
        } catch {
          // ignore invalid thumb
        }
      }

      if (extracted.videoUrl) {
        try {
          await validateExternalUrl(extracted.videoUrl);
          return {
            title: bestMeta.title || 'Video de Facebook',
            thumbnailUrl: bestMeta.thumbnailUrl,
            videoProxyUrl: registerProxyUrl(extracted.videoUrl, {
              contentType: 'video/mp4',
              referer,
            }),
          };
        } catch {
          continue;
        }
      }
    } catch {
      continue;
    }
  }

  // Return partial metadata if we found a title/thumbnail even without a playable direct URL
  if (bestMeta.title || bestMeta.thumbnailUrl) {
    return bestMeta;
  }
  return null;
}

function extractInstagramShortcode(rawUrl: string): string | null {
  const match = rawUrl.match(/\/(?:reel|reels|p|tv)\/([A-Za-z0-9_-]+)/i);
  return match?.[1] || null;
}

async function tryInstagramExtraction(parsed: URL): Promise<Partial<ExtractResult> | null> {
  const referer = 'https://www.instagram.com/';
  const shortcode = extractInstagramShortcode(parsed.toString());
  const candidates: string[] = [];

  if (shortcode) {
    candidates.push(`https://www.instagram.com/reel/${shortcode}/embed/captioned/`);
    candidates.push(`https://www.instagram.com/p/${shortcode}/embed/captioned/`);
  }
  candidates.push(parsed.toString());

  let bestMeta: { title?: string; thumbnailUrl?: string; author?: string } = {};

  for (const url of candidates) {
    try {
      const res = await safeFetch(url, {
        headers: CHROME_HTML_HEADERS,
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) continue;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('text/html')) continue;
      const html = await readTextWithLimit(res, 2_000_000);

      const ogTitle = extractMetaContent(html, 'og:title');
      if (ogTitle && !bestMeta.title && !/^instagram$/i.test(ogTitle.trim())) {
        bestMeta.title = ogTitle.slice(0, 120);
      }
      const ogImage = extractMetaContent(html, 'og:image');
      if (ogImage && !bestMeta.thumbnailUrl) {
        try {
          await validateExternalUrl(ogImage);
          bestMeta.thumbnailUrl = registerProxyUrl(ogImage, { contentType: 'image/jpeg', referer });
        } catch {
          // ignore
        }
      }

      const directVideo =
        findFirstJsonUrlByKeys(html, ['video_url', 'contentUrl']) ||
        extractMetaContent(html, 'og:video:secure_url') ||
        extractMetaContent(html, 'og:video');

      let videoUrl = directVideo;
      if (!videoUrl) {
        const versionsMatch = html.match(/"video_versions"\s*:\s*\[\s*\{[^}]*"url"\s*:\s*"((?:\\.|[^"\\\\])+)"/);
        if (versionsMatch?.[1]) {
          videoUrl = safeJsonUnescapeUrl(versionsMatch[1]);
        }
      }

      if (videoUrl && (videoUrl.includes('.mp4') || videoUrl.includes('cdninstagram') || videoUrl.includes('fbcdn.net'))) {
        await validateExternalUrl(videoUrl);
        return {
          title: bestMeta.title || 'Reel de Instagram',
          author: bestMeta.author,
          thumbnailUrl: bestMeta.thumbnailUrl,
          videoProxyUrl: registerProxyUrl(videoUrl, {
            contentType: 'video/mp4',
            referer,
          }),
        };
      }
    } catch {
      continue;
    }
  }

  return bestMeta.title || bestMeta.thumbnailUrl ? bestMeta : null;
}

async function tryTwitterExtraction(parsed: URL): Promise<Partial<ExtractResult> | null> {
  const match = parsed.pathname.match(/\/([^/]+)\/status\/(\d+)/i);
  if (!match) return null;
  const [, user, statusId] = match;

  const endpoints = [
    `https://api.fxtwitter.com/${encodeURIComponent(user)}/status/${statusId}`,
    `https://api.vxtwitter.com/${encodeURIComponent(user)}/status/${statusId}`,
  ];

  for (const endpoint of endpoints) {
    try {
      const res = await safeFetch(endpoint, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; CorteRapido/1.0)', Accept: 'application/json' },
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as {
        tweet?: {
          text?: string;
          author?: { name?: string; screen_name?: string };
          media?: { videos?: Array<{ url?: string; thumbnail_url?: string; width?: number }> };
        };
        text?: string;
        user_name?: string;
        media_extended?: Array<{ type?: string; url?: string; thumbnail_url?: string }>;
      };

      const fxVideo = data.tweet?.media?.videos?.[0];
      const vxVideo = data.media_extended?.find((m) => m.type === 'video' && m.url);
      const videoUrl = fxVideo?.url || vxVideo?.url;
      if (!videoUrl) continue;

      await validateExternalUrl(videoUrl);
      const thumbUrl = fxVideo?.thumbnail_url || vxVideo?.thumbnail_url;
      let thumbProxy: string | undefined;
      if (thumbUrl) {
        try {
          await validateExternalUrl(thumbUrl);
          thumbProxy = registerProxyUrl(thumbUrl, { contentType: 'image/jpeg' });
        } catch {
          thumbProxy = undefined;
        }
      }

      return {
        title: (data.tweet?.text || data.text || 'Video de X').slice(0, 120),
        author: data.tweet?.author?.name || data.user_name,
        thumbnailUrl: thumbProxy,
        videoProxyUrl: registerProxyUrl(videoUrl, { contentType: 'video/mp4' }),
      };
    } catch {
      continue;
    }
  }
  return null;
}

async function tryRedditExtraction(parsed: URL): Promise<Partial<ExtractResult> | null> {
  try {
    const cleanPath = parsed.pathname.replace(/\/$/, '');
    const jsonUrl = `https://www.reddit.com${cleanPath}.json`;
    const res = await safeFetch(jsonUrl, {
      headers: {
        'User-Agent': 'CorteRapido/1.0 (Video Editor)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as Array<{
      data?: {
        children?: Array<{
          data?: {
            title?: string;
            author?: string;
            thumbnail?: string;
            secure_media?: { reddit_video?: { fallback_url?: string; duration?: number } };
          };
        }>;
      };
    }>;
    const post = json?.[0]?.data?.children?.[0]?.data;
    const fallbackUrl = post?.secure_media?.reddit_video?.fallback_url;
    if (!fallbackUrl) return null;

    await validateExternalUrl(fallbackUrl);
    return {
      title: post?.title?.slice(0, 120) || 'Video de Reddit',
      author: post?.author,
      durationSec: post?.secure_media?.reddit_video?.duration,
      videoProxyUrl: registerProxyUrl(fallbackUrl, { contentType: 'video/mp4' }),
    };
  } catch {
    return null;
  }
}

async function tryOpenGraphVideo(
  parsed: URL,
  platform: PlatformId,
): Promise<Partial<ExtractResult> | null> {
  if (!hostMatchesList(parsed.hostname, ALLOWED_MEDIA_HOSTS)) return null;
  try {
    const res = await safeFetch(parsed.toString(), {
      headers: CHROME_HTML_HEADERS,
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('text/html')) return null;
    const html = await readTextWithLimit(res, 1_000_000);
    const ogVideo =
      extractMetaContent(html, 'og:video:secure_url') ||
      extractMetaContent(html, 'og:video:url') ||
      extractMetaContent(html, 'og:video');
    const ogTitle = extractMetaContent(html, 'og:title');
    const ogImage = extractMetaContent(html, 'og:image');

    let thumbProxy: string | undefined;
    if (ogImage) {
      try {
        await validateExternalUrl(ogImage);
        thumbProxy = registerProxyUrl(ogImage, { contentType: 'image/jpeg' });
      } catch {
        thumbProxy = undefined;
      }
    }

    let videoProxy: string | undefined;
    if (ogVideo && (ogVideo.includes('.mp4') || ogVideo.includes('.webm') || ogVideo.includes('video'))) {
      try {
        const vUrl = await validateExternalUrl(ogVideo);
        if (!vUrl.pathname.endsWith('.html') && platform !== 'youtube') {
          videoProxy = registerProxyUrl(vUrl.toString(), {
            contentType: 'video/mp4',
            referer: parsed.origin + '/',
          });
        }
      } catch {
        videoProxy = undefined;
      }
    }

    return {
      title: ogTitle?.slice(0, 120),
      thumbnailUrl: thumbProxy,
      videoProxyUrl: videoProxy,
    };
  } catch {
    return null;
  }
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  const ALLOWED_APP_ORIGINS = new Set([
    'https://localhost',
    'http://localhost',
    'capacitor://localhost',
  ]);

  app.use('/api', (req: Request, res: Response, next) => {
    const origin = req.headers.origin;
    if (origin && ALLOWED_APP_ORIGINS.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range');
      res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Accept-Ranges, Content-Length, Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      cobaltConfigured: Boolean((process.env.COBALT_API_URL || '').trim()),
      updaterConfigured: Boolean((process.env.GITHUB_TOKEN || '').trim()),
    });
  });

  // Android in-app auto-updater endpoints (supports private GitHub repos via server-side GITHUB_TOKEN)
  const GITHUB_REPO_RE = /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/;
  const MAX_APK_BYTES = 150 * 1024 * 1024;

  function resolveAllowedRepo(rawQuery: unknown): string | null {
    const envRepo = (process.env.GITHUB_REPO || '').trim();
    const candidate = typeof rawQuery === 'string' && rawQuery.trim() ? rawQuery.trim() : envRepo || 'Paulolaya/polz1to';
    if (!GITHUB_REPO_RE.test(candidate)) return null;
    if (envRepo && candidate.toLowerCase() !== envRepo.toLowerCase()) {
      return null;
    }
    return candidate;
  }

  function buildGithubHeaders(accept: string): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: accept,
      'User-Agent': 'CorteRapido-Updater/1.0',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    const token = (process.env.GITHUB_TOKEN || '').trim();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  }

  function parseVersionCodeFromTag(tag: string): number {
    const parts = tag.replace(/^v/i, '').split('.');
    const last = Number(parts[parts.length - 1]);
    return Number.isFinite(last) && last > 0 ? Math.floor(last) : 0;
  }

  app.get('/api/app-update/latest', async (req: Request, res: Response) => {
    const repo = resolveAllowedRepo(req.query.repo);
    if (!repo) {
      res.status(400).json({ ok: false, message: 'Repositorio inválido.' });
      return;
    }
    const hasToken = Boolean((process.env.GITHUB_TOKEN || '').trim());

    try {
      const ghRes = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
        headers: buildGithubHeaders('application/vnd.github+json'),
        signal: AbortSignal.timeout(12000),
      });

      if (ghRes.status === 404) {
        res.status(404).json({
          ok: false,
          privateOrEmpty: true,
          message: hasToken
            ? 'Aún no hay una versión publicada en GitHub Releases.'
            : 'No se encontró la versión pública. Si el repositorio es privado, añade GITHUB_TOKEN en Cloud Run o hazlo público.',
        });
        return;
      }

      if (!ghRes.ok) {
        res.status(502).json({
          ok: false,
          message: `GitHub respondió con estado ${ghRes.status}.`,
        });
        return;
      }

      const release = (await ghRes.json()) as {
        tag_name?: string;
        name?: string;
        body?: string;
        published_at?: string;
        html_url?: string;
        assets?: Array<{
          id?: number;
          name?: string;
          size?: number;
          browser_download_url?: string;
        }>;
      };

      const assets = Array.isArray(release.assets) ? release.assets : [];
      const apkAsset =
        assets.find((a) => (a.name || '').toLowerCase() === 'corterapido.apk') ||
        assets.find((a) => (a.name || '').toLowerCase().endsWith('.apk'));

      if (!apkAsset || !apkAsset.id) {
        res.status(404).json({
          ok: false,
          message: 'La última versión publicada aún no incluye un archivo APK.',
        });
        return;
      }

      let versionCode = parseVersionCodeFromTag(release.tag_name || '');
      let versionName = (release.tag_name || '1.0.0').replace(/^v/i, '');
      let notes = (release.body || '').trim();
      let sha256: string | undefined;
      let sizeBytes = Number(apkAsset.size || 0);
      let publishedAt = release.published_at || '';
      let commitSha: string | undefined;

      const manifestAsset = assets.find((a) => (a.name || '').toLowerCase() === 'update-manifest.json');
      if (manifestAsset?.id) {
        try {
          const mfRes = await fetch(`https://api.github.com/repos/${repo}/releases/assets/${manifestAsset.id}`, {
            headers: buildGithubHeaders('application/octet-stream'),
            signal: AbortSignal.timeout(8000),
          });
          if (mfRes.ok) {
            const mf = (await mfRes.json()) as {
              versionCode?: number;
              versionName?: string;
              notes?: string;
              sha256?: string;
              sizeBytes?: number;
              publishedAt?: string;
              commitSha?: string;
            };
            if (typeof mf.versionCode === 'number' && mf.versionCode > 0) versionCode = mf.versionCode;
            if (typeof mf.versionName === 'string' && mf.versionName.trim()) versionName = mf.versionName.trim();
            if (typeof mf.notes === 'string' && mf.notes.trim()) notes = mf.notes.trim();
            if (typeof mf.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(mf.sha256.trim())) {
              sha256 = mf.sha256.trim().toLowerCase();
            }
            if (typeof mf.sizeBytes === 'number' && mf.sizeBytes > 0) sizeBytes = mf.sizeBytes;
            if (typeof mf.publishedAt === 'string' && mf.publishedAt) publishedAt = mf.publishedAt;
            if (typeof mf.commitSha === 'string' && mf.commitSha) commitSha = mf.commitSha;
          }
        } catch {
          // Optional manifest; fall back to release metadata
        }
      }

      const downloadPath = hasToken
        ? `/api/app-update/download?repo=${encodeURIComponent(repo)}&assetId=${apkAsset.id}`
        : apkAsset.browser_download_url || '';

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        repo,
        tagName: release.tag_name || `v${versionName}`,
        versionCode,
        versionName,
        commitSha,
        publishedAt,
        notes: notes || release.name || `Actualización v${versionName}`,
        apkName: apkAsset.name || 'CorteRapido.apk',
        sizeBytes,
        sha256,
        proxied: hasToken,
        downloadUrl: downloadPath,
        releaseUrl: release.html_url || `https://github.com/${repo}/releases/latest`,
      });
    } catch {
      res.status(502).json({
        ok: false,
        message: 'No se pudo comprobar actualizaciones con GitHub en este momento.',
      });
    }
  });

  app.get('/api/app-update/download', async (req: Request, res: Response) => {
    const repo = resolveAllowedRepo(req.query.repo);
    const assetId = typeof req.query.assetId === 'string' ? req.query.assetId.trim() : '';
    if (!repo || !/^\d+$/.test(assetId)) {
      res.status(400).send('Parámetros de descarga inválidos');
      return;
    }

    try {
      const upstream = await fetch(`https://api.github.com/repos/${repo}/releases/assets/${assetId}`, {
        headers: buildGithubHeaders('application/octet-stream'),
        redirect: 'follow',
        signal: AbortSignal.timeout(120000),
      });

      if (!upstream.ok) {
        res.status(upstream.status).send('No se pudo descargar el APK desde GitHub.');
        return;
      }

      const len = Number(upstream.headers.get('content-length') || 0);
      if (len > MAX_APK_BYTES) {
        res.status(413).send('El APK excede el tamaño máximo permitido.');
        return;
      }

      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', 'attachment; filename="CorteRapido.apk"');
      res.setHeader('Cache-Control', 'no-store');
      if (len > 0) res.setHeader('Content-Length', String(len));

      if (!upstream.body) {
        res.end();
        return;
      }

      const reader = upstream.body.getReader();
      let sent = 0;
      const pump = async () => {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          sent += value.byteLength;
          if (sent > MAX_APK_BYTES) {
            await reader.cancel();
            res.end();
            return;
          }
          if (!res.write(Buffer.from(value))) {
            await new Promise<void>((resolve) => res.once('drain', resolve));
          }
        }
        res.end();
      };
      req.on('close', () => {
        reader.cancel().catch(() => {});
      });
      await pump();
    } catch {
      if (!res.headersSent) {
        res.status(502).send('Error al transmitir el APK de actualización.');
      } else {
        res.end();
      }
    }
  });

  app.post('/api/extract-social', async (req: Request, res: Response) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!rawUrl || rawUrl.length > 2048) {
      res.status(400).json({ ok: false, message: 'Pega un enlace válido para continuar.' });
      return;
    }

    let parsed: URL;
    try {
      parsed = await validateExternalUrl(rawUrl);
    } catch (err) {
      res.status(400).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Enlace inválido.',
      });
      return;
    }

    const platform = detectPlatform(parsed);
    const cobaltConfigured = Boolean((process.env.COBALT_API_URL || '').trim());

    try {
      // 1. Direct MP4/WebM link
      if (platform === 'direct' || isLikelyDirectVideoPath(parsed.pathname)) {
        const direct = await tryDirectVideo(parsed);
        if (direct?.videoProxyUrl) {
          res.json({
            ok: true,
            platform: 'direct',
            title: direct.title || 'Video directo',
            videoProxyUrl: direct.videoProxyUrl,
            sourceUrl: parsed.toString(),
          } satisfies ExtractResult);
          return;
        }
      }

      // 2. Try self-hosted Cobalt instance if configured via server env
      const cobaltResult = await tryCobaltExtraction(parsed.toString());
      if (cobaltResult?.videoProxyUrl) {
        const meta = await tryOEmbedMetadata(parsed.toString(), platform);
        res.json({
          ok: true,
          platform,
          title: meta?.title || cobaltResult.title || 'Video importado',
          author: meta?.author,
          thumbnailUrl: meta?.thumbnailUrl,
          videoProxyUrl: cobaltResult.videoProxyUrl,
          sourceUrl: parsed.toString(),
        } satisfies ExtractResult);
        return;
      }

      // 3. Dedicated native platform extractors (zero API keys required)
      let platformPartial: Partial<ExtractResult> | null = null;
      if (platform === 'tiktok') {
        platformPartial = await tryTikTokExtraction(parsed.toString());
      } else if (platform === 'facebook') {
        platformPartial = await tryFacebookExtraction(parsed);
      } else if (platform === 'instagram') {
        platformPartial = await tryInstagramExtraction(parsed);
      } else if (platform === 'twitter') {
        platformPartial = await tryTwitterExtraction(parsed);
      } else if (platform === 'reddit') {
        platformPartial = await tryRedditExtraction(parsed);
      }

      if (platformPartial?.videoProxyUrl) {
        res.json({
          ok: true,
          platform,
          title: platformPartial.title || `Video de ${platform}`,
          author: platformPartial.author,
          durationSec: platformPartial.durationSec,
          thumbnailUrl: platformPartial.thumbnailUrl,
          videoProxyUrl: platformPartial.videoProxyUrl,
          audioProxyUrl: platformPartial.audioProxyUrl,
          sourceUrl: parsed.toString(),
        } satisfies ExtractResult);
        return;
      }

      // 4. OpenGraph + oEmbed fallback (returns direct video if exposed, else metadata preview)
      const [og, oembed] = await Promise.all([
        tryOpenGraphVideo(parsed, platform),
        tryOEmbedMetadata(parsed.toString(), platform),
      ]);

      if (og?.videoProxyUrl) {
        res.json({
          ok: true,
          platform,
          title: oembed?.title || platformPartial?.title || og.title || 'Video importado',
          author: oembed?.author || platformPartial?.author,
          thumbnailUrl: oembed?.thumbnailUrl || platformPartial?.thumbnailUrl || og.thumbnailUrl,
          videoProxyUrl: og.videoProxyUrl,
          sourceUrl: parsed.toString(),
        } satisfies ExtractResult);
        return;
      }

      const platformNames: Record<PlatformId, string> = {
        tiktok: 'TikTok',
        instagram: 'Instagram',
        facebook: 'Facebook',
        youtube: 'YouTube',
        twitter: 'X / Twitter',
        reddit: 'Reddit',
        vimeo: 'Vimeo',
        threads: 'Threads',
        direct: 'este enlace',
      };

      const isNativeSupported =
        platform === 'tiktok' ||
        platform === 'facebook' ||
        platform === 'instagram' ||
        platform === 'twitter' ||
        platform === 'reddit';

      res.status(422).json({
        ok: false,
        platform,
        title: oembed?.title || platformPartial?.title || og?.title || `Video de ${platformNames[platform]}`,
        author: oembed?.author || platformPartial?.author,
        thumbnailUrl: oembed?.thumbnailUrl || platformPartial?.thumbnailUrl || og?.thumbnailUrl,
        sourceUrl: parsed.toString(),
        cobaltConfigured,
        message: isNativeSupported
          ? `No se pudo extraer este video de ${platformNames[platform]}. Verifica que el enlace sea completo y público (no privado ni solo para amigos). También puedes descargarlo y subirlo directamente.`
          : cobaltConfigured
            ? `No se pudo extraer el archivo de video directo desde ${platformNames[platform]} (puede ser privado o estar restringido). Descárgalo y súbelo aquí para editarlo.`
            : `${platformNames[platform]} restringe la descarga directa sin un servidor de extracción configurado. Configura COBALT_API_URL en las variables de entorno o sube el video directamente para editarlo.`,
      });
    } catch {
      res.status(502).json({
        ok: false,
        platform,
        message: 'No pudimos conectar con la plataforma en este momento. Intenta de nuevo o sube el video desde tu equipo.',
      });
    }
  });

  app.get('/api/proxy-media', async (req: Request, res: Response) => {
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    if (!token || !/^[a-f0-9]{48}$/.test(token)) {
      res.status(400).send('Token inválido');
      return;
    }
    pruneProxyRegistry();
    const entry = proxyRegistry.get(token);
    if (!entry) {
      res.status(404).send('Enlace temporal expirado');
      return;
    }

    try {
      const headers: Record<string, string> = {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      };
      if (entry.referer) {
        headers.Referer = entry.referer;
      }
      if (typeof req.headers.range === 'string') {
        headers.Range = req.headers.range;
      }

      const upstream = await safeFetch(entry.url, {
        headers,
        signal: AbortSignal.timeout(25000),
      });

      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status).send('No se pudo obtener el archivo multimedia');
        return;
      }

      const contentType = (upstream.headers.get('content-type') || entry.contentType || '').toLowerCase();
      if (
        !contentType.startsWith('video/') &&
        !contentType.startsWith('audio/') &&
        !contentType.startsWith('image/') &&
        !contentType.includes('octet-stream')
      ) {
        res.status(415).send('Tipo de contenido no compatible');
        return;
      }

      const contentLength = Number(upstream.headers.get('content-length') || 0);
      if (contentLength > MAX_MEDIA_BYTES) {
        res.status(413).send('El archivo excede el límite permitido de 150 MB');
        return;
      }

      res.status(upstream.status);
      res.setHeader('Content-Type', entry.contentType && contentType.includes('octet-stream') ? entry.contentType : contentType);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'private, max-age=300');
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      if (contentLength > 0) res.setHeader('Content-Length', String(contentLength));

      if (!upstream.body) {
        res.end();
        return;
      }

      const reader = upstream.body.getReader();
      let sent = 0;
      const pump = async () => {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          sent += value.byteLength;
          if (sent > MAX_MEDIA_BYTES) {
            await reader.cancel();
            res.end();
            return;
          }
          if (!res.write(Buffer.from(value))) {
            await new Promise<void>((resolve) => res.once('drain', resolve));
          }
        }
        res.end();
      };
      req.on('close', () => {
        reader.cancel().catch(() => {});
      });
      await pump();
    } catch {
      if (!res.headersSent) {
        res.status(502).send('Error al transmitir el archivo multimedia');
      } else {
        res.end();
      }
    }
  });

  if (!isProd) {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    if (hmrDisabled) {
      const noWsViteClient = `
const sheetsMap = new Map();
export class ErrorOverlay {}
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return \`\${pathname}?\${queryToInject}\${search ? '&' + search.slice(1) : ''}\${hash || ''}\`;
}
`;
      app.get('/@vite/client', (_req: Request, res: Response) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(noWsViteClient);
      });
    }

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(hmrDisabled ? { hmr: false, ws: false } : {}),
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CorteRápido listo en http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Error al iniciar el servidor:', err);
  process.exit(1);
});
