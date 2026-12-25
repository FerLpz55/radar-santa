import { useEffect, useState } from 'react';
import { fetchCityPhotoClient } from './clientApi';
import type { CityPhoto, CzmlStop } from './types';

const PHOTO_CACHE_KEY = 'radar-santa:photos:v2';
const PHOTO_TTL_MS = 24 * 60 * 60_000;
const MAX_CACHED_PHOTOS = 60;

interface CachedPhotoEntry {
  photo: CityPhoto;
  savedAt: number;
}

const memoryCache = new Map<string, CityPhoto>();
const inflight = new Set<string>();
let storageHydrated = false;

function hydratePhotoCache(): void {
  if (storageHydrated || typeof window === 'undefined') return;
  storageHydrated = true;
  try {
    const raw = window.localStorage.getItem(PHOTO_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, CachedPhotoEntry>;
    const now = Date.now();
    for (const [key, entry] of Object.entries(parsed)) {
      if (entry?.photo && entry.savedAt && now - entry.savedAt < PHOTO_TTL_MS) {
        memoryCache.set(key, entry.photo);
      }
    }
  } catch {
    // Ignore storage parse/access errors
  }
}

function persistPhoto(key: string, photo: CityPhoto): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(PHOTO_CACHE_KEY);
    const parsed: Record<string, CachedPhotoEntry> = raw ? JSON.parse(raw) : {};
    const now = Date.now();
    for (const [k, entry] of Object.entries(parsed)) {
      if (!entry?.savedAt || now - entry.savedAt >= PHOTO_TTL_MS) {
        delete parsed[k];
      }
    }
    parsed[key] = { photo, savedAt: now };

    const keys = Object.keys(parsed);
    if (keys.length > MAX_CACHED_PHOTOS) {
      keys
        .sort((a, b) => (parsed[a]?.savedAt ?? 0) - (parsed[b]?.savedAt ?? 0))
        .slice(0, keys.length - MAX_CACHED_PHOTOS)
        .forEach((oldKey) => delete parsed[oldKey]);
    }

    window.localStorage.setItem(PHOTO_CACHE_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore quota/private-mode storage errors
  }
}

function getStopKey(stop: CzmlStop): string {
  return stop.wikiTitle || stop.name;
}

/**
 * Fetches real city photographs on demand (hero stop + user-selected stop)
 * with 24h localStorage caching so reloads and browsing trigger minimal requests.
 */
export function useCityPhotos(stops: CzmlStop[], selectedStop?: CzmlStop | null) {
  hydratePhotoCache();

  const [photos, setPhotos] = useState<Record<string, CityPhoto>>(() => {
    const init: Record<string, CityPhoto> = {};
    for (const [k, v] of memoryCache.entries()) init[k] = v;
    return init;
  });

  const heroStop = stops[0] ?? null;
  const heroKey = heroStop ? getStopKey(heroStop) : '';
  const heroName = heroStop?.name ?? '';
  const selectedKey = selectedStop ? getStopKey(selectedStop) : '';
  const selectedName = selectedStop?.name ?? '';

  useEffect(() => {
    let cancelled = false;
    const targets: Array<{ key: string; fallbackName: string }> = [];
    if (heroKey) targets.push({ key: heroKey, fallbackName: heroName });
    if (selectedKey && selectedKey !== heroKey) {
      targets.push({ key: selectedKey, fallbackName: selectedName });
    }

    for (const { key, fallbackName } of targets) {
      if (memoryCache.has(key)) {
        const cached = memoryCache.get(key)!;
        setPhotos((prev) => (prev[key] ? prev : { ...prev, [key]: cached }));
        continue;
      }
      if (inflight.has(key)) continue;
      inflight.add(key);

      fetchCityPhotoClient(key, fallbackName)
        .then((photo) => {
          if (photo.imageUrl) {
            memoryCache.set(key, photo);
            persistPhoto(key, photo);
          } else if (photo.extract) {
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
  }, [heroKey, heroName, selectedKey, selectedName]);

  const getPhoto = (stop: CzmlStop | null): CityPhoto | null => {
    if (!stop) return null;
    return photos[getStopKey(stop)] ?? memoryCache.get(getStopKey(stop)) ?? null;
  };

  return { getPhoto };
}
