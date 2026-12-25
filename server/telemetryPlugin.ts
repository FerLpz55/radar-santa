import type { Plugin } from 'vite';
import type { ServerResponse } from 'node:http';
import {
  buildFallbackPayload,
  ecefToGeodetic,
  parseCzmlChunkPackets,
  selectActiveCzmlChunk,
  type RawCzmlPacket,
} from '../src/telemetry/czmlParser';
import type { CityPhoto, TelemetryPayload } from '../src/telemetry/types';

export { ecefToGeodetic };

const ROOT_CZML_URL = 'https://route.noradsanta.org/Santa.js';
const CHUNK_BASE_URL = 'https://route.noradsanta.org/';

function stripJsonpWrapper(raw: string, fnName: string): unknown {
  const prefix = new RegExp(`^\\s*${fnName}\\s*\\(`);
  const cleaned = raw.replace(prefix, '').replace(/\)\s*;?\s*$/, '');
  return JSON.parse(cleaned);
}

async function fetchTextWithTimeout(url: string, timeoutMs = 5000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: '*/*',
        Referer: 'https://www.noradsanta.org/',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

let cachedPayload: { payload: TelemetryPayload; expiresAt: number } | null = null;
const photoCache = new Map<string, { photo: CityPhoto; expiresAt: number }>();

async function fetchLiveCzml(): Promise<TelemetryPayload> {
  const rootText = await fetchTextWithTimeout(ROOT_CZML_URL, 5000);
  const rootPackets = stripJsonpWrapper(rootText, 'addRootCZMLData') as RawCzmlPacket[];
  if (!Array.isArray(rootPackets)) throw new Error('Invalid root CZML');

  const chosen = selectActiveCzmlChunk(rootPackets, Date.now());
  if (!chosen) throw new Error('No matching CZML chunk');

  const chunkText = await fetchTextWithTimeout(`${CHUNK_BASE_URL}${chosen.file}`, 7000);
  const packets = stripJsonpWrapper(chunkText, 'addCZMLData') as RawCzmlPacket[];
  if (!Array.isArray(packets)) throw new Error('Invalid chunk CZML');

  return parseCzmlChunkPackets(packets, chosen.endMs);
}

async function resolveTelemetry(): Promise<TelemetryPayload> {
  const now = Date.now();
  if (cachedPayload && cachedPayload.expiresAt > now) {
    return { ...cachedPayload.payload, serverTimeMs: now };
  }
  try {
    const live = await fetchLiveCzml();
    const ttlMs = Math.max(15_000, Math.min(120_000, live.chunkEndMs - now - 15_000));
    cachedPayload = { payload: live, expiresAt: now + ttlMs };
    return live;
  } catch {
    const fallback = buildFallbackPayload();
    cachedPayload = { payload: fallback, expiresAt: now + 30_000 };
    return fallback;
  }
}

interface WikiSummary {
  title?: string;
  description?: string;
  extract?: string;
  coordinates?: { lat?: number; lon?: number };
  thumbnail?: { source?: string };
  originalimage?: { source?: string };
  content_urls?: { desktop?: { page?: string } };
}

async function fetchWikiSummary(lang: 'en' | 'es', title: string): Promise<WikiSummary | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const encoded = encodeURIComponent(title.replace(/\s+/g, '_'));
    const res = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encoded}?redirect=true`, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'RadarSantaApp/1.0 (https://localhost; holiday-tracker@example.com)',
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as WikiSummary;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveCityPhoto(rawTitle: string): Promise<CityPhoto> {
  const key = rawTitle.trim();
  const now = Date.now();
  const cached = photoCache.get(key);
  if (cached && cached.expiresAt > now) return cached.photo;

  const shortTitle = key.split(',')[0].trim();
  let summary =
    (await fetchWikiSummary('en', key)) ??
    (shortTitle !== key ? await fetchWikiSummary('en', shortTitle) : null);

  const rawEs = await fetchWikiSummary('es', shortTitle);
  const esSummary = rawEs?.coordinates ? rawEs : null;
  if (esSummary && (!summary || !summary.thumbnail?.source)) {
    summary = esSummary;
  }

  const imageUrl =
    summary?.thumbnail?.source ??
    esSummary?.thumbnail?.source ??
    summary?.originalimage?.source ??
    null;

  const photo: CityPhoto = {
    key,
    title: esSummary?.title ?? summary?.title ?? key.replace(/_/g, ' '),
    description: esSummary?.description ?? summary?.description ?? '',
    extract: esSummary?.extract ?? summary?.extract ?? '',
    imageUrl,
    pageUrl:
      esSummary?.content_urls?.desktop?.page ??
      summary?.content_urls?.desktop?.page ??
      null,
  };

  photoCache.set(key, { photo, expiresAt: now + (imageUrl ? 3_600_000 : 20_000) });
  return photo;
}

function sendJson(res: ServerResponse, status: number, data: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

export function telemetryPlugin(): Plugin {
  return {
    name: 'radar-santa-telemetry-proxy',
    configureServer(server) {
      server.middlewares.use('/api/photo', async (req, res) => {
        if (req.method !== 'GET') {
          sendJson(res, 405, { error: 'Method not allowed' });
          return;
        }
        const url = new URL(req.url ?? '', 'http://localhost');
        const title = url.searchParams.get('title')?.trim() ?? '';
        if (!title) {
          sendJson(res, 400, { error: 'Missing title' });
          return;
        }
        const photo = await resolveCityPhoto(title);
        sendJson(res, 200, photo);
      });

      server.middlewares.use('/api/telemetry', async (req, res) => {
        if (req.method !== 'GET') {
          sendJson(res, 405, { error: 'Method not allowed' });
          return;
        }
        const payload = await resolveTelemetry();
        sendJson(res, 200, payload);
      });
    },
  };
}
