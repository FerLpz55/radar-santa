export interface CzmlTrackPoint {
  tsMs: number;
  lat: number;
  lng: number;
  altFt: number;
  speedKmh: number;
  x?: number;
  y?: number;
  z?: number;
  vx?: number;
  vy?: number;
  vz?: number;
}

export interface CzmlIntervalLabel {
  startMs: number;
  endMs: number;
  label: string;
}

export interface CzmlPresentsModel {
  epochMs: number;
  durationSec: number;
  finalGifts: number;
}

export interface CzmlStop {
  id: string;
  name: string;
  lat: number;
  lng: number;
  arrivalMs: number;
  wikiTitle?: string;
}

export interface CityPhoto {
  key: string;
  title: string;
  description: string;
  extract: string;
  imageUrl: string | null;
  pageUrl: string | null;
}

export interface RouteStop {
  id: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
  arrivalOffsetSec: number;
  giftsCumulative: number;
  fact?: string;
}

export interface TelemetryPayload {
  mode: 'live-czml' | 'fallback';
  serverTimeMs: number;
  chunkEndMs: number;
  track: CzmlTrackPoint[];
  presents: CzmlPresentsModel | null;
  previous: CzmlIntervalLabel[];
  next: CzmlIntervalLabel[];
  stops: CzmlStop[];
  fallbackStops?: RouteStop[];
}

export interface SantaTelemetryState {
  lat: number;
  lng: number;
  heading: number;
  altitudeFt: number;
  speedKmh: number;
  giftsDelivered: number;
  etaSeconds: number;
  progress: number;
  lastSeen: string;
  headingFor: string;
  nextStop: CzmlStop | null;
  visitedStops: CzmlStop[];
  allStops: CzmlStop[];
  isLive: boolean;
}
