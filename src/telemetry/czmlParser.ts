import { FINAL_GIFTS_TOTAL, NORAD_DEFAULT_ROUTE, TOTAL_MISSION_SECONDS } from '../data/noradRoute';
import type {
  CzmlIntervalLabel,
  CzmlPresentsModel,
  CzmlStop,
  CzmlTrackPoint,
  TelemetryPayload,
} from './types';

// WGS-84 ellipsoid constants for ECEF -> geodetic conversion
const WGS84_A = 6378137.0;
const WGS84_F = 1 / 298.257223563;
const WGS84_E2 = WGS84_F * (2 - WGS84_F);
const RAD_TO_DEG = 180 / Math.PI;
const METERS_TO_FEET = 3.28084;

export interface RawCzmlPacket {
  id?: string;
  name?: string;
  url?: { string?: string };
  position?: {
    epoch?: string;
    cartesian?: number[];
    cartesianVelocity?: number[];
  };
  billboard?: {
    show?: Array<{ interval?: string; boolean?: boolean }>;
  };
  presents?: Array<{
    epoch?: string;
    number?: number[];
  }>;
  previous?: Array<{ interval?: string; string?: string }>;
  next?: Array<{ interval?: string; string?: string }>;
  document?: Array<{ interval?: string; string?: string }>;
}

export function ecefToGeodetic(
  x: number,
  y: number,
  z: number
): { lat: number; lng: number; altMeters: number } {
  const lng = Math.atan2(y, x) * RAD_TO_DEG;
  const p = Math.hypot(x, y);
  if (p < 1e-6) {
    return {
      lat: z >= 0 ? 90 : -90,
      lng: 0,
      altMeters: Math.abs(z) - WGS84_A * (1 - WGS84_F),
    };
  }

  let lat = Math.atan2(z, p * (1 - WGS84_E2));
  let alt = 0;
  for (let i = 0; i < 6; i++) {
    const sinLat = Math.sin(lat);
    const n = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinLat * sinLat);
    alt = p / Math.cos(lat) - n;
    lat = Math.atan2(z, p * (1 - WGS84_E2 * (n / (n + alt))));
  }

  return {
    lat: lat * RAD_TO_DEG,
    lng,
    altMeters: Math.max(0, alt),
  };
}

export function parseInterval(interval: unknown): { startMs: number; endMs: number } | null {
  if (typeof interval !== 'string') return null;
  const parts = interval.split('/');
  if (parts.length !== 2) return null;
  const startMs = Date.parse(parts[0]);
  const endMs = Date.parse(parts[1]);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return null;
  return { startMs, endMs };
}

function extractWikiTitle(url?: string): string | undefined {
  if (!url) return undefined;
  const idx = url.indexOf('/wiki/');
  if (idx === -1) return undefined;
  const raw = url.slice(idx + 6).split('#')[0].split('?')[0];
  if (!raw) return undefined;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function selectActiveCzmlChunk(
  rootPackets: RawCzmlPacket[],
  nowMs: number
): { file: string; startMs: number; endMs: number } | null {
  const docPacket = rootPackets.find((p) => Array.isArray(p.document));
  const entries = docPacket?.document ?? [];
  if (entries.length === 0) return null;

  let chosen: { file: string; startMs: number; endMs: number } | null = null;
  let lastValid: { file: string; startMs: number; endMs: number } | null = null;

  for (const entry of entries) {
    if (typeof entry.string !== 'string') continue;
    const iv = parseInterval(entry.interval);
    if (!iv) continue;
    const candidate = { file: entry.string, ...iv };
    lastValid = candidate;
    if (nowMs >= iv.startMs && nowMs < iv.endMs) {
      chosen = candidate;
      break;
    }
  }

  return chosen ?? lastValid;
}

export function parseCzmlChunkPackets(
  packets: RawCzmlPacket[],
  chunkEndMs: number
): TelemetryPayload {
  const santaPacket = packets.find((p) => p.id === 'Santa');
  const posEpochMs = Date.parse(santaPacket?.position?.epoch ?? '');
  const vel = santaPacket?.position?.cartesianVelocity ?? [];
  const track: CzmlTrackPoint[] = [];

  if (Number.isFinite(posEpochMs) && vel.length >= 7) {
    for (let i = 0; i + 6 < vel.length; i += 7) {
      const tSec = vel[i];
      const x = vel[i + 1];
      const y = vel[i + 2];
      const z = vel[i + 3];
      const vx = vel[i + 4];
      const vy = vel[i + 5];
      const vz = vel[i + 6];
      const geo = ecefToGeodetic(x, y, z);
      const speedMs = Math.hypot(vx, vy, vz);
      track.push({
        tsMs: Math.round(posEpochMs + tSec * 1000),
        lat: Number(geo.lat.toFixed(6)),
        lng: Number(geo.lng.toFixed(6)),
        altFt: Math.round(geo.altMeters * METERS_TO_FEET),
        speedKmh: Math.round(speedMs * 3.6),
        x,
        y,
        z,
        vx,
        vy,
        vz,
      });
    }
  }

  const routePacket = packets.find((p) => p.id === 'route');
  let presents: CzmlPresentsModel | null = null;
  const presentsItem = routePacket?.presents?.[0];
  if (presentsItem?.epoch && Array.isArray(presentsItem.number) && presentsItem.number.length >= 4) {
    const epochMs = Date.parse(presentsItem.epoch);
    const durationSec = Math.max(1, presentsItem.number[2] - presentsItem.number[0]);
    const finalGifts = Number(presentsItem.number[3]);
    if (Number.isFinite(epochMs) && Number.isFinite(finalGifts)) {
      presents = { epochMs, durationSec, finalGifts };
    }
  }

  const parseLabelList = (raw?: Array<{ interval?: string; string?: string }>): CzmlIntervalLabel[] => {
    if (!Array.isArray(raw)) return [];
    const out: CzmlIntervalLabel[] = [];
    for (const item of raw) {
      const iv = parseInterval(item.interval);
      if (!iv || typeof item.string !== 'string') continue;
      out.push({ startMs: iv.startMs, endMs: iv.endMs, label: item.string });
    }
    return out;
  };

  const previous = parseLabelList(routePacket?.previous);
  const next = parseLabelList(routePacket?.next);

  const stops: CzmlStop[] = [];
  for (const p of packets) {
    if (!p.id || !/^\d+$/.test(p.id)) continue;
    const cart = p.position?.cartesian;
    if (!Array.isArray(cart) || cart.length < 3) continue;
    const geo = ecefToGeodetic(cart[0], cart[1], cart[2]);

    let arrivalMs = 0;
    const showList = p.billboard?.show;
    if (Array.isArray(showList)) {
      const trueEntry = showList.find((s) => s.boolean === true);
      const iv = parseInterval(trueEntry?.interval);
      if (iv) arrivalMs = iv.startMs;
    }

    stops.push({
      id: p.id,
      name: p.name ?? `Parada ${p.id}`,
      lat: Number(geo.lat.toFixed(4)),
      lng: Number(geo.lng.toFixed(4)),
      arrivalMs,
      wikiTitle:
        extractWikiTitle(p.url?.string) ??
        p.name?.split(',')[0]?.trim().replace(/\s+/g, '_'),
    });
  }

  return {
    mode: 'live-czml',
    serverTimeMs: Date.now(),
    chunkEndMs,
    track,
    presents,
    previous,
    next,
    stops,
  };
}

export function buildFallbackPayload(): TelemetryPayload {
  const now = Date.now();
  const start = new Date();
  start.setUTCHours(10, 0, 0, 0);
  const epochMs = start.getTime();
  return {
    mode: 'fallback',
    serverTimeMs: now,
    chunkEndMs: now + 60_000,
    track: [],
    presents: {
      epochMs,
      durationSec: TOTAL_MISSION_SECONDS,
      finalGifts: FINAL_GIFTS_TOTAL,
    },
    previous: [],
    next: [],
    stops: NORAD_DEFAULT_ROUTE.map((s) => ({
      id: s.id,
      name: `${s.city}, ${s.country}`,
      lat: s.lat,
      lng: s.lng,
      arrivalMs: epochMs + s.arrivalOffsetSec * 1000,
      wikiTitle: s.city.replace(/\s+/g, '_'),
    })),
    fallbackStops: NORAD_DEFAULT_ROUTE,
  };
}
