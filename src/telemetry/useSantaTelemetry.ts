import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildFallbackPayload } from './czmlParser';
import { fetchLiveTelemetryClient } from './clientApi';
import { evaluateCzmlTelemetry } from './interpolator';
import type { SantaTelemetryState, TelemetryPayload } from './types';

const TELEMETRY_CACHE_KEY = 'radar-santa:telemetry:v2';
const RETRY_COOLDOWN_MS = 15_000;
const FALLBACK_COOLDOWN_MS = 120_000;
const TICK_INTERVAL_MS = 1000;

interface CachedTelemetry {
  payload: TelemetryPayload;
  savedAt: number;
}

function readCachedTelemetry(): TelemetryPayload | null {
  try {
    const raw = window.localStorage.getItem(TELEMETRY_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedTelemetry;
    if (!parsed?.payload || !parsed.savedAt) return null;
    const now = Date.now();
    const age = now - parsed.savedAt;
    if (age < 0 || age > 15 * 60_000) return null;
    if (
      parsed.payload.mode === 'live-czml' &&
      parsed.payload.track.length >= 2 &&
      now < parsed.payload.chunkEndMs - 10_000
    ) {
      return parsed.payload;
    }
    return null;
  } catch {
    return null;
  }
}

function writeCachedTelemetry(payload: TelemetryPayload): void {
  if (payload.mode !== 'live-czml') return;
  try {
    const entry: CachedTelemetry = { payload, savedAt: Date.now() };
    window.localStorage.setItem(TELEMETRY_CACHE_KEY, JSON.stringify(entry));
  } catch {
    // Ignore quota/private-mode storage errors
  }
}

export function useSantaTelemetry() {
  const initialCached = useMemo(() => readCachedTelemetry(), []);
  const [payload, setPayload] = useState<TelemetryPayload>(
    () => initialCached ?? buildFallbackPayload()
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const fetchingRef = useRef<boolean>(false);
  const lastAttemptAtRef = useRef<number>(0);
  const chunkEndRef = useRef<number>(payload.chunkEndMs);
  const modeRef = useRef<TelemetryPayload['mode']>(payload.mode);
  chunkEndRef.current = payload.chunkEndMs;
  modeRef.current = payload.mode;

  const fetchTelemetry = useCallback(async (force = false, targetMs?: number) => {
    if (fetchingRef.current) return;
    const now = Date.now();
    const cooldown =
      modeRef.current === 'fallback' ? FALLBACK_COOLDOWN_MS : RETRY_COOLDOWN_MS;
    if (!force && lastAttemptAtRef.current > 0 && now - lastAttemptAtRef.current < cooldown) {
      return;
    }

    fetchingRef.current = true;
    lastAttemptAtRef.current = now;
    try {
      const data = await fetchLiveTelemetryClient(targetMs ?? now);
      if (data && (data.track?.length >= 2 || data.fallbackStops?.length)) {
        setPayload(data);
        setNowMs(Date.now());
        writeCachedTelemetry(data);
      }
    } catch {
      // Keep current state silently and retry after cooldown
    } finally {
      fetchingRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!initialCached) {
      fetchTelemetry(true);
    }
  }, [fetchTelemetry, initialCached]);

  // 1 Hz real-time UTC clock + lookahead 15-minute chunk rotation (zero freeze at chunk boundaries)
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (now >= chunkEndRef.current - 5_000) {
        const nextTargetMs = Math.max(now + 10_000, chunkEndRef.current + 1_000);
        fetchTelemetry(false, nextTargetMs);
      }
    }, TICK_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [fetchTelemetry]);

  const telemetry: SantaTelemetryState = useMemo(
    () => evaluateCzmlTelemetry(payload, nowMs),
    [payload, nowMs]
  );

  return { telemetry };
}
