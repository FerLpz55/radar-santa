import {
  buildFallbackPayload,
  parseCzmlChunkPackets,
  selectActiveCzmlChunk,
  type RawCzmlPacket,
} from './czmlParser';
import type { CityPhoto, TelemetryPayload } from './types';

const ROOT_CZML_URL = 'https://route.noradsanta.org/Santa.js';
const CHUNK_BASE_URL = 'https://route.noradsanta.org/';

declare global {
  interface Window {
    addRootCZMLData?: (packets: RawCzmlPacket[]) => void;
    addCZMLData?: (packets: RawCzmlPacket[]) => void;
  }
}

let jsonpQueue: Promise<unknown> = Promise.resolve();

/**
 * Loads a JSONP CZML bundle directly in the browser via <script>,
 * working seamlessly on static hosts (AWS Amplify, S3/CloudFront) without a backend proxy.
 */
function loadJsonp<T>(
  url: string,
  callbackName: 'addRootCZMLData' | 'addCZMLData',
  timeoutMs = 6500
): Promise<T> {
  const run = () =>
    new Promise<T>((resolve, reject) => {
      if (typeof document === 'undefined') {
        reject(new Error('No DOM available'));
        return;
      }

      const script = document.createElement('script');
      let settled = false;

      const cleanup = () => {
        delete window[callbackName];
        if (script.parentNode) {
          script.parentNode.removeChild(script);
        }
      };

      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error(`JSONP timeout: ${url}`));
      }, timeoutMs);

      window[callbackName] = ((data: unknown) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        cleanup();
        resolve(data as T);
      }) as Window[typeof callbackName];

      script.async = true;
      script.src = url;
      script.onerror = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        cleanup();
        reject(new Error(`JSONP load error: ${url}`));
      };

      document.head.appendChild(script);
    });

  const next = jsonpQueue.then(run, run);
  jsonpQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export async function fetchLiveTelemetryClient(targetMs = Date.now()): Promise<TelemetryPayload> {
  // 1. Direct browser JSONP (works 100% serverless on AWS Amplify static hosting)
  try {
    const rootPackets = await loadJsonp<RawCzmlPacket[]>(
      ROOT_CZML_URL,
      'addRootCZMLData',
      6000
    );
    if (Array.isArray(rootPackets)) {
      const chosen = selectActiveCzmlChunk(rootPackets, targetMs);
      if (chosen) {
        const chunkPackets = await loadJsonp<RawCzmlPacket[]>(
          `${CHUNK_BASE_URL}${chosen.file}`,
          'addCZMLData',
          7500
        );
        if (Array.isArray(chunkPackets)) {
          const parsed = parseCzmlChunkPackets(chunkPackets, chosen.endMs);
          if (parsed.track.length >= 2) {
            return parsed;
          }
        }
      }
    }
  } catch {
    // Fall through to optional local dev middleware or embedded route
  }

  // 2. Optional local Vite dev proxy fallback (guarded against SPA index.html rewrites)
  try {
    const res = await fetch('/api/telemetry', { cache: 'no-store' });
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && ct.includes('application/json')) {
      const data = (await res.json()) as TelemetryPayload;
      if (data && (data.track?.length >= 2 || data.fallbackStops?.length)) {
        return data;
      }
    }
  } catch {
    // Fall through to embedded route
  }

  // 3. Embedded 24-hour global fallback route
  return buildFallbackPayload();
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

async function fetchWikiSummaryCors(
  lang: 'en' | 'es',
  title: string
): Promise<WikiSummary | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4500);
  try {
    const encoded = encodeURIComponent(title.replace(/\s+/g, '_'));
    const res = await fetch(
      `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encoded}?redirect=true`,
      { signal: controller.signal }
    );
    if (!res.ok) return null;
    return (await res.json()) as WikiSummary;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Fetches real city photographs and geographic summaries directly from Wikipedia's
 * CORS-enabled REST API (`Access-Control-Allow-Origin: *`), requiring zero backend server.
 */
export async function fetchCityPhotoClient(rawTitle: string): Promise<CityPhoto> {
  const key = rawTitle.trim();
  const shortTitle = key.split(',')[0].trim();

  // Fetch Spanish summary first (1 request) — if it's a valid geographic place with a photo, skip English!
  const rawEs = await fetchWikiSummaryCors('es', shortTitle);
  const esSummary = rawEs?.coordinates ? rawEs : null;
  const esImage = esSummary?.thumbnail?.source ?? esSummary?.originalimage?.source ?? null;

  if (esSummary && esImage && esSummary.extract) {
    return {
      key,
      title: esSummary.title ?? key.replace(/_/g, ' '),
      description: esSummary.description ?? '',
      extract: esSummary.extract,
      imageUrl: esImage,
      pageUrl: esSummary.content_urls?.desktop?.page ?? null,
    };
  }

  let summary = await fetchWikiSummaryCors('en', key);
  if (!summary && shortTitle !== key) {
    summary = await fetchWikiSummaryCors('en', shortTitle);
  }

  const imageUrl =
    esImage ??
    summary?.thumbnail?.source ??
    summary?.originalimage?.source ??
    null;

  return {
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
}
