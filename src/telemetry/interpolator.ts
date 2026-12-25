import { ecefToGeodetic } from './czmlParser';
import type { CzmlStop, RouteStop, SantaTelemetryState, TelemetryPayload } from './types';

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const EARTH_RADIUS_KM = 6371;
const METERS_TO_FEET = 3.28084;

function normalizeLng(lng: number): number {
  let x = ((lng + 180) % 360 + 360) % 360 - 180;
  if (x === -180 && lng > 0) x = 180;
  return x;
}

function toCartesian(latDeg: number, lngDeg: number): [number, number, number] {
  const lat = latDeg * DEG_TO_RAD;
  const lng = lngDeg * DEG_TO_RAD;
  const cosLat = Math.cos(lat);
  return [cosLat * Math.cos(lng), cosLat * Math.sin(lng), Math.sin(lat)];
}

function toLatLng(x: number, y: number, z: number): { lat: number; lng: number } {
  const hyp = Math.hypot(x, y);
  return {
    lat: Math.atan2(z, hyp) * RAD_TO_DEG,
    lng: normalizeLng(Math.atan2(y, x) * RAD_TO_DEG),
  };
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const p1 = lat1 * DEG_TO_RAD;
  const p2 = lat2 * DEG_TO_RAD;
  const dLat = (lat2 - lat1) * DEG_TO_RAD;
  const dLng = (lng2 - lng1) * DEG_TO_RAD;
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const a = sinLat * sinLat + Math.cos(p1) * Math.cos(p2) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return EARTH_RADIUS_KM * c;
}

export function interpolateGreatCircle(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
  t: number
): { lat: number; lng: number } {
  const clampedT = Math.max(0, Math.min(1, t));
  if (clampedT === 0) return { lat: lat1, lng: normalizeLng(lng1) };
  if (clampedT === 1) return { lat: lat2, lng: normalizeLng(lng2) };

  const [x1, y1, z1] = toCartesian(lat1, lng1);
  const [x2, y2, z2] = toCartesian(lat2, lng2);
  const dot = Math.max(-1, Math.min(1, x1 * x2 + y1 * y2 + z1 * z2));
  const omega = Math.acos(dot);

  if (omega < 1e-6) {
    return { lat: lat1, lng: normalizeLng(lng1) };
  }

  const sinOmega = Math.sin(omega);
  const a = Math.sin((1 - clampedT) * omega) / sinOmega;
  const b = Math.sin(clampedT * omega) / sinOmega;

  return toLatLng(a * x1 + b * x2, a * y1 + b * y2, a * z1 + b * z2);
}

export function computeBearing(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const p1 = lat1 * DEG_TO_RAD;
  const p2 = lat2 * DEG_TO_RAD;
  const dLng = (lng2 - lng1) * DEG_TO_RAD;
  const y = Math.sin(dLng) * Math.cos(p2);
  const x =
    Math.cos(p1) * Math.sin(p2) -
    Math.sin(p1) * Math.cos(p2) * Math.cos(dLng);
  if (Math.abs(x) < 1e-9 && Math.abs(y) < 1e-9) return 0;
  return (Math.atan2(y, x) * RAD_TO_DEG + 360) % 360;
}

export function splitLineAtAntimeridian(
  points: Array<[number, number]>
): Array<Array<[number, number]>> {
  if (points.length === 0) return [];
  const segments: Array<Array<[number, number]>> = [[points[0]]];

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    if (Math.abs(curr[0] - prev[0]) > 180) {
      segments.push([curr]);
    } else {
      segments[segments.length - 1].push(curr);
    }
  }

  return segments.filter((seg) => seg.length >= 2);
}

export function buildGreatCircleSegments(
  points: Array<{ lat: number; lng: number }>,
  samplesPerLeg = 8
): Array<Array<[number, number]>> {
  if (points.length < 2) return [];
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    for (let s = 0; s < samplesPerLeg; s++) {
      const p = interpolateGreatCircle(a.lat, a.lng, b.lat, b.lng, s / samplesPerLeg);
      pts.push([p.lng, p.lat]);
    }
  }
  const last = points[points.length - 1];
  pts.push([last.lng, last.lat]);
  return splitLineAtAntimeridian(pts);
}

function findActiveInterval<T extends { startMs: number; endMs: number }>(
  list: T[],
  nowMs: number
): T | null {
  if (list.length === 0) return null;
  for (const item of list) {
    if (nowMs >= item.startMs && nowMs < item.endMs) return item;
  }
  // If slightly past or before chunk boundaries, pick closest boundary item
  if (nowMs < list[0].startMs) return list[0];
  return list[list.length - 1];
}

function evaluateFallback(stops: RouteStop[], nowMs: number): SantaTelemetryState {
  const start = new Date(nowMs);
  start.setUTCHours(10, 0, 0, 0);
  const totalSec = 86400;
  const elapsedSec = Math.max(0, Math.min(totalSec, ((nowMs - start.getTime()) / 1000 + totalSec) % totalSec));

  let segIdx = 0;
  for (let i = 0; i < stops.length - 1; i++) {
    if (elapsedSec >= stops[i].arrivalOffsetSec) segIdx = i;
    else break;
  }
  const lastStop = stops[segIdx];
  const nextStop = stops[Math.min(stops.length - 1, segIdx + 1)];
  const legDuration = Math.max(1, nextStop.arrivalOffsetSec - lastStop.arrivalOffsetSec);
  const t = Math.max(0, Math.min(1, (elapsedSec - lastStop.arrivalOffsetSec) / legDuration));

  const pos = interpolateGreatCircle(lastStop.lat, lastStop.lng, nextStop.lat, nextStop.lng, t);
  const heading = computeBearing(pos.lat, pos.lng, nextStop.lat, nextStop.lng);
  const gifts = Math.round(lastStop.giftsCumulative + (nextStop.giftsCumulative - lastStop.giftsCumulative) * t);

  const allStops: CzmlStop[] = stops.map((s) => ({
    id: s.id,
    name: `${s.city}, ${s.country}`,
    lat: s.lat,
    lng: s.lng,
    arrivalMs: start.getTime() + s.arrivalOffsetSec * 1000,
  }));

  return {
    lat: pos.lat,
    lng: pos.lng,
    heading,
    altitudeFt: Math.round(18000 + 24000 * Math.sin(t * Math.PI)),
    speedKmh: 4820,
    giftsDelivered: gifts,
    etaSeconds: Math.max(0, Math.round(nextStop.arrivalOffsetSec - elapsedSec)),
    progress: elapsedSec / totalSec,
    lastSeen: `${lastStop.city}, ${lastStop.country}`,
    headingFor: `${nextStop.city}, ${nextStop.country}`,
    nextStop: allStops[Math.min(allStops.length - 1, segIdx + 1)] ?? null,
    visitedStops: allStops.slice(0, segIdx + 1),
    allStops,
    isLive: false,
  };
}

/**
 * Evaluates Santa's exact live state from the parsed CZML telemetry payload at `nowMs`.
 */
export function evaluateCzmlTelemetry(
  payload: TelemetryPayload,
  nowMs: number
): SantaTelemetryState {
  if (payload.mode === 'fallback' || payload.track.length < 2) {
    if (payload.fallbackStops && payload.fallbackStops.length >= 2) {
      return evaluateFallback(payload.fallbackStops, nowMs);
    }
  }

  const { track, presents, previous, next, stops } = payload;

  // Binary search or scan surrounding track samples
  let idx = 0;
  if (nowMs <= track[0].tsMs) {
    idx = 0;
  } else if (nowMs >= track[track.length - 1].tsMs) {
    idx = track.length - 2;
  } else {
    let lo = 0;
    let hi = track.length - 2;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (nowMs >= track[mid].tsMs && nowMs <= track[mid + 1].tsMs) {
        idx = mid;
        break;
      }
      if (nowMs < track[mid].tsMs) hi = mid - 1;
      else lo = mid + 1;
    }
  }

  const p0 = track[idx];
  const p1 = track[idx + 1] ?? p0;
  const dtMs = Math.max(1, p1.tsMs - p0.tsMs);
  const dtSec = dtMs / 1000;
  const t = Math.max(0, Math.min(1, (nowMs - p0.tsMs) / dtMs));

  let pos: { lat: number; lng: number };
  let heading: number;
  let altitudeFt: number;
  let speedKmh: number;

  if (
    p0.x !== undefined &&
    p0.y !== undefined &&
    p0.z !== undefined &&
    p0.vx !== undefined &&
    p0.vy !== undefined &&
    p0.vz !== undefined &&
    p1.x !== undefined &&
    p1.y !== undefined &&
    p1.z !== undefined &&
    p1.vx !== undefined &&
    p1.vy !== undefined &&
    p1.vz !== undefined
  ) {
    // Exact Cubic Hermite ECEF interpolation (matches Cesium/NORAD HERMITE degree 3)
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;

    const x = h00 * p0.x + h10 * dtSec * p0.vx + h01 * p1.x + h11 * dtSec * p1.vx;
    const y = h00 * p0.y + h10 * dtSec * p0.vy + h01 * p1.y + h11 * dtSec * p1.vy;
    const z = h00 * p0.z + h10 * dtSec * p0.vz + h01 * p1.z + h11 * dtSec * p1.vz;

    // Derivative for exact instantaneous speed and heading
    const dh00 = (6 * t2 - 6 * t) / dtSec;
    const dh10 = 3 * t2 - 4 * t + 1;
    const dh01 = (-6 * t2 + 6 * t) / dtSec;
    const dh11 = 3 * t2 - 2 * t;

    const vx = dh00 * p0.x + dh10 * p0.vx + dh01 * p1.x + dh11 * p1.vx;
    const vy = dh00 * p0.y + dh10 * p0.vy + dh01 * p1.y + dh11 * p1.vy;
    const vz = dh00 * p0.z + dh10 * p0.vz + dh01 * p1.z + dh11 * p1.vz;

    const geo = ecefToGeodetic(x, y, z);
    const aheadGeo = ecefToGeodetic(x + vx * 0.1, y + vy * 0.1, z + vz * 0.1);
    pos = { lat: geo.lat, lng: geo.lng };
    heading =
      Math.hypot(vx, vy, vz) > 1
        ? computeBearing(geo.lat, geo.lng, aheadGeo.lat, aheadGeo.lng)
        : computeBearing(p0.lat, p0.lng, p1.lat, p1.lng);
    altitudeFt = Math.round(geo.altMeters * METERS_TO_FEET);
    speedKmh = Math.round(Math.hypot(vx, vy, vz) * 3.6);
  } else {
    pos = interpolateGreatCircle(p0.lat, p0.lng, p1.lat, p1.lng, t);
    heading = computeBearing(p0.lat, p0.lng, p1.lat, p1.lng);
    altitudeFt = Math.round(p0.altFt + (p1.altFt - p0.altFt) * t);
    speedKmh = Math.round(p0.speedKmh + (p1.speedKmh - p0.speedKmh) * t);
  }

  // Gifts delivered from exact linear CZML presents curve
  let giftsDelivered = 0;
  let progress = 0;
  if (presents) {
    const elapsedSec = Math.max(0, Math.min(presents.durationSec, (nowMs - presents.epochMs) / 1000));
    progress = elapsedSec / presents.durationSec;
    giftsDelivered = Math.round(progress * presents.finalGifts);
  }

  const activePrev = findActiveInterval(previous, nowMs);
  const activeNext = findActiveInterval(next, nowMs);
  const etaSeconds = activeNext
    ? Math.max(0, Math.round((activeNext.endMs - nowMs) / 1000))
    : 0;

  const visitedStops = stops.filter((s) => s.arrivalMs > 0 && s.arrivalMs <= nowMs);
  const upcomingStops = stops.filter((s) => s.arrivalMs > nowMs);
  const nextLabelLower = activeNext?.label.toLowerCase();
  const nextStop =
    (nextLabelLower
      ? upcomingStops.find((s) => s.name.toLowerCase() === nextLabelLower)
      : undefined) ??
    upcomingStops[0] ??
    null;

  return {
    lat: pos.lat,
    lng: pos.lng,
    heading,
    altitudeFt,
    speedKmh,
    giftsDelivered,
    etaSeconds,
    progress,
    lastSeen: activePrev?.label ?? visitedStops[visitedStops.length - 1]?.name ?? 'Polo Norte',
    headingFor: activeNext?.label ?? nextStop?.name ?? 'Próxima ciudad',
    nextStop,
    visitedStops,
    allStops: stops,
    isLive: payload.mode === 'live-czml',
  };
}
