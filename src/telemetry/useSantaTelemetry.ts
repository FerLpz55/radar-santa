import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildFallbackPayload } from './czmlParser';
import { fetchLiveTelemetryClient } from './clientApi';
import { evaluateCzmlTelemetry } from './interpolator';
import type { SantaTelemetryState, TelemetryPayload } from './types';

export function useSantaTelemetry() {
  const [payload, setPayload] = useState<TelemetryPayload>(() => buildFallbackPayload());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const clockOffsetRef = useRef<number>(0);
  const fetchingRef = useRef<boolean>(false);
  const chunkEndRef = useRef<number>(payload.chunkEndMs);
  chunkEndRef.current = payload.chunkEndMs;

  const fetchTelemetry = useCallback(async () => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;
    try {
      const data = await fetchLiveTelemetryClient();
      if (data && (data.track?.length >= 2 || data.fallbackStops?.length)) {
        clockOffsetRef.current = data.serverTimeMs - Date.now();
        setPayload(data);
        setNowMs(Date.now() + clockOffsetRef.current);
      }
    } catch {
      // Keep current state silently and retry on next cycle
    } finally {
      fetchingRef.current = false;
    }
  }, []);

  useEffect(() => {
    fetchTelemetry();
  }, [fetchTelemetry]);

  // Real-time 10 Hz tick synced to clock + seamless 15-minute chunk rotation
  useEffect(() => {
    const id = window.setInterval(() => {
      const synced = Date.now() + clockOffsetRef.current;
      setNowMs(synced);
      if (synced >= chunkEndRef.current - 10_000) {
        fetchTelemetry();
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [fetchTelemetry]);

  const telemetry: SantaTelemetryState = useMemo(
    () => evaluateCzmlTelemetry(payload, nowMs),
    [payload, nowMs]
  );

  return { telemetry };
}
