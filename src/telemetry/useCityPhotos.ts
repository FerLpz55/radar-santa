import { useEffect, useState } from 'react';
import { fetchCityPhotoClient } from './clientApi';
import type { CityPhoto, CzmlStop } from './types';

const memoryCache = new Map<string, CityPhoto>();
const inflight = new Set<string>();

function getStopKey(stop: CzmlStop): string {
  return stop.wikiTitle || stop.name;
}

/**
 * Prefetches real city photographs and summaries directly via Wikipedia's CORS REST API
 * so static deployments (AWS Amplify) work out of the box without a backend proxy.
 */
export function useCityPhotos(stops: CzmlStop[]) {
  const [photos, setPhotos] = useState<Record<string, CityPhoto>>(() => {
    const init: Record<string, CityPhoto> = {};
    for (const [k, v] of memoryCache.entries()) init[k] = v;
    return init;
  });

  useEffect(() => {
    let cancelled = false;
    const targets = stops.slice(0, 8);

    for (const stop of targets) {
      const key = getStopKey(stop);
      if (memoryCache.has(key) || inflight.has(key)) continue;
      inflight.add(key);

      fetchCityPhotoClient(key)
        .then((photo) => {
          if (photo.imageUrl || photo.extract) {
            memoryCache.set(key, photo);
          }
          if (!cancelled) {
            setPhotos((prev) => ({ ...prev, [key]: photo }));
          }
        })
        .catch(() => {
          // Graceful fallback card if offline
        })
        .finally(() => {
          inflight.delete(key);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [stops]);

  const getPhoto = (stop: CzmlStop | null): CityPhoto | null => {
    if (!stop) return null;
    return photos[getStopKey(stop)] ?? memoryCache.get(getStopKey(stop)) ?? null;
  };

  return { getPhoto };
}
