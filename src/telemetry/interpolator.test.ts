import { describe, expect, it } from 'vitest';
import {
  computeBearing,
  evaluateCzmlTelemetry,
  haversineDistanceKm,
  interpolateGreatCircle,
  splitLineAtAntimeridian,
} from './interpolator';
import { ecefToGeodetic } from './czmlParser';
import type { TelemetryPayload } from './types';

describe('geodesic & CZML telemetry engine', () => {
  it('interpolates midpoint accurately across the equator', () => {
    const mid = interpolateGreatCircle(0, 0, 0, 90, 0.5);
    expect(mid.lat).toBeCloseTo(0, 4);
    expect(mid.lng).toBeCloseTo(45, 4);
  });

  it('crosses the antimeridian (±180°) via the shortest path', () => {
    const mid = interpolateGreatCircle(0, 179, 0, -179, 0.5);
    expect(Math.abs(mid.lng)).toBeCloseTo(180, 3);
    expect(mid.lat).toBeCloseTo(0, 4);
  });

  it('splits line segments at the antimeridian to avoid map streaks', () => {
    const segs = splitLineAtAntimeridian([
      [178, 10],
      [179.5, 11],
      [-179.2, 12],
      [-177, 13],
    ]);
    expect(segs).toHaveLength(2);
  });

  it('computes cardinal bearings accurately', () => {
    expect(computeBearing(0, 0, 10, 0)).toBeCloseTo(0, 1);
    expect(computeBearing(0, 0, 0, 10)).toBeCloseTo(90, 1);
  });

  it('computes great-circle distance', () => {
    expect(haversineDistanceKm(0, 0, 0, 90)).toBeCloseTo(10007.5, 0);
  });

  it('converts WGS-84 ECEF coordinates to geodetic lat/lng/alt', () => {
    const eq = ecefToGeodetic(6378137, 0, 0);
    expect(eq.lat).toBeCloseTo(0, 3);
    expect(eq.lng).toBeCloseTo(0, 3);
    expect(eq.altMeters).toBeCloseTo(0, 0);

    const northPole = ecefToGeodetic(0, 0, 6356752.314);
    expect(northPole.lat).toBeCloseTo(90, 3);
  });

  it('evaluates live CZML telemetry accurately at a given timestamp', () => {
    const base = Date.parse('2026-12-24T21:30:00Z');
    const payload: TelemetryPayload = {
      mode: 'live-czml',
      serverTimeMs: base,
      chunkEndMs: base + 900_000,
      track: [
        { tsMs: base - 10_000, lat: 42.66, lng: 21.16, altFt: 30000, speedKmh: 5000 },
        { tsMs: base + 10_000, lat: 43.85, lng: 18.41, altFt: 40000, speedKmh: 6000 },
      ],
      presents: {
        epochMs: base - 100_000,
        durationSec: 200,
        finalGifts: 1_000_000,
      },
      previous: [{ startMs: base - 15_000, endMs: base + 15_000, label: 'Pristina, Kosovo' }],
      next: [{ startMs: base - 15_000, endMs: base + 10_000, label: 'Sarajevo, Bosnia' }],
      stops: [
        { id: '1', name: 'Pristina, Kosovo', lat: 42.66, lng: 21.16, arrivalMs: base - 20_000 },
        { id: '2', name: 'Sarajevo, Bosnia', lat: 43.85, lng: 18.41, arrivalMs: base + 10_000 },
      ],
    };

    const state = evaluateCzmlTelemetry(payload, base);
    expect(state.isLive).toBe(true);
    expect(state.lastSeen).toBe('Pristina, Kosovo');
    expect(state.headingFor).toBe('Sarajevo, Bosnia');
    expect(state.etaSeconds).toBe(10);
    expect(state.giftsDelivered).toBe(500_000);
    expect(state.altitudeFt).toBe(35000);
    expect(state.speedKmh).toBe(5500);
    expect(state.visitedStops).toHaveLength(1);
  });
});
