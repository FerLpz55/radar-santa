import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildFallbackPayload } from './czmlParser';
import { fetchLiveTelemetryClient } from './clientApi';
import { evaluateCzmlTelemetry } from './interpolator';
import type { SantaTelemetryState, TelemetryPayload } from './types';

const TELEMETRY_CACHE_KEY = 'radar-santa:telemetry:v1';
const LIVE_COOLDOWN_MS = 60_000;
const FALLBACK_COOLDOWN_MS = 300_000;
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
    if (parsed.payload.mode === 'live-czml' && now < parsed.payload.chunkEndMs - 15_000) {
      return parsed.payload;
    }
    if (parsed.payload.mode === 'fallback' && age < FALLBACK_COOLDOWN_MS) {
      return parsed.payload;
    }
    return null;
  } catch {
    return null;
  }
}

function writeCachedTelemetry(payload: TelemetryPayload): void {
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
  const clockOffsetRef = useRef<number>(
    initialCached ? initialCached.serverTimeMs - Date.now() : 0
  );
  const fetchingRef = useRef<boolean>(false);
  const lastFetchAtRef = useRef<number>(initialCached ? Date.now() : 0);
  const chunkEndRef = useRef<number>(payload.chunkEndMs);
  const modeRef = useRef<TelemetryPayload['mode']>(payload.mode);
  chunkEndRef.current = payload.chunkEndMs;
  modeRef.current = payload.mode;

  const fetchTelemetry = useCallback(async (force = false) => {
    if (fetchingRef.current) return;
    const now = Date.now();
    const cooldown =
      modeRef.current === 'fallback' ? FALLBACK_COOLDOWN_MS : LIVE_COOLDOWN_MS;
    if (!force && lastFetchAtRef.current > 0 && now - lastFetchAtRef.current < cooldown) {
      return;
    }

    fetchingRef.current = true;
    lastFetchAtRef.current = now;
    try {
      const data = await fetchLiveTelemetryClient();
      if (data && (data.track?.length >= 2 || data.fallbackStops?.length)) {
        clockOffsetRef.current = data.serverTimeMs - Date.now();
        setPayload(data);
        setNowMs(Date.now() + clockOffsetRef.current);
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

  // 1 Hz tick synced to server clock (smooth for Smart TVs) + chunk rotation with cooldown
  useEffect(() => {
    const id = window.setInterval(() => {
      const synced = Date.now() + clockOffsetRef.current;
      setNowMs(synced);
      if (synced >= chunkEndRef.current - 10_000) {
        fetchTelemetry(false);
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
