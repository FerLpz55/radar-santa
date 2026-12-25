import { useEffect, useRef } from 'react';
import maplibregl, { type GeoJSONSource, type Map as MapLibreMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { LocateFixed, Minus, Plus } from 'lucide-react';
import type { CzmlStop, SantaTelemetryState } from '../telemetry/types';
import { buildGreatCircleSegments } from '../telemetry/interpolator';

interface SantaGlobeProps {
  telemetry: SantaTelemetryState;
  is3D: boolean;
  followSanta: boolean;
  focusStop: CzmlStop | null;
  onUserInteract: () => void;
  onToggle3D: () => void;
  onFollowClick: () => void;
  onSelectStop: (stop: CzmlStop) => void;
}

const GLOBE_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  name: 'Radar Santa Cartography',
  sources: {
    'esri-imagery': {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      attribution: 'Tiles © Esri',
      maxzoom: 18,
    },
    'esri-labels': {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      attribution: '© Esri',
      maxzoom: 18,
    },
  },
  layers: [
    {
      id: 'space-bg',
      type: 'background',
      paint: { 'background-color': '#0b1822' },
    },
    {
      id: 'earth-imagery',
      type: 'raster',
      source: 'esri-imagery',
      paint: {
        'raster-brightness-max': 0.98,
        'raster-brightness-min': 0.02,
        'raster-saturation': -0.06,
        'raster-contrast': 0.05,
      },
    },
    {
      id: 'earth-labels',
      type: 'raster',
      source: 'esri-labels',
      paint: { 'raster-opacity': 0.88 },
    },
  ],
};

function makeGiftSvgDataUrl(): string {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36">
      <circle cx="18" cy="18" r="15" fill="#fcfbf8" stroke="#d93025" stroke-width="2" />
      <g transform="translate(8, 8) scale(0.8333)" fill="none" stroke="#d93025" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
        <rect x="3" y="8" width="18" height="4" rx="1" />
        <path d="M12 8v13" />
        <path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
        <path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5" />
      </g>
    </svg>
  `.trim();
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function makeBeaconElement(): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'santa-beacon';
  el.setAttribute('aria-label', 'Ubicación actual de Santa Claus');
  el.innerHTML = `
    <span class="beacon-ring" aria-hidden="true"></span>
    <span class="beacon-core" data-sleigh-arrow>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polygon points="12 2 19 21 12 17 5 21 12 2" fill="#ffffff" />
      </svg>
    </span>
  `;
  return el;
}

export function SantaGlobe({
  telemetry,
  is3D,
  followSanta,
  focusStop,
  onUserInteract,
  onToggle3D,
  onFollowClick,
  onSelectStop,
}: SantaGlobeProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const arrowRef = useRef<HTMLElement | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const readyRef = useRef(false);
  const lastStopSigRef = useRef<string>('');
  const lastRouteUpdateRef = useRef<number>(0);
  const wasFollowingRef = useRef<boolean>(followSanta);
  const cameraBearingRef = useRef<number>(0);
  const headingRef = useRef<number>(telemetry.heading);
  const targetHeadingRef = useRef<number>(telemetry.heading);
  const glideRef = useRef<{
    fromLng: number;
    fromLat: number;
    toLng: number;
    toLat: number;
    startMs: number;
  }>({
    fromLng: telemetry.lng,
    fromLat: telemetry.lat,
    toLng: telemetry.lng,
    toLat: telemetry.lat,
    startMs: performance.now(),
  });
  const onInteractRef = useRef(onUserInteract);
  onInteractRef.current = onUserInteract;
  const onSelectStopRef = useRef(onSelectStop);
  onSelectStopRef.current = onSelectStop;
  const stopsLookupRef = useRef<Map<string, CzmlStop>>(new Map());

  useEffect(() => {
    const m = new Map<string, CzmlStop>();
    for (const s of telemetry.allStops) m.set(s.id, s);
    stopsLookupRef.current = m;
  }, [telemetry.allStops]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: GLOBE_STYLE,
      center: [telemetry.lng, telemetry.lat],
      zoom: 4.8,
      pitch: 52,
      bearing: 0,
      maxPitch: 75,
      dragRotate: true,
      pitchWithRotate: true,
      touchPitch: true,
      attributionControl: false,
      fadeDuration: 0,
      maxTileCacheSize: 48,
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
    });

    map.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      'bottom-right'
    );

    const popup = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 12,
      className: 'stop-tooltip',
    });
    popupRef.current = popup;

    const disableFollow = (e?: { originalEvent?: Event }) => {
      if (e?.originalEvent) onInteractRef.current();
    };
    map.on('dragstart', disableFollow);
    map.on('rotatestart', disableFollow);
    map.on('pitchstart', disableFollow);
    map.on('wheel', disableFollow);
    map.on('touchstart', disableFollow);
    map.on('rotateend', (e) => {
      if (e?.originalEvent) {
        cameraBearingRef.current = map.getBearing();
      }
    });

    map.on('load', () => {
      try {
        map.setProjection({ type: is3D ? 'globe' : 'mercator' });
        map.setSky?.({
          'sky-color': '#0b1822',
          'sky-horizon-blend': 0.3,
          'horizon-color': '#93c5fd',
          'horizon-fog-blend': 0.25,
          'fog-color': '#dbeafe',
          'fog-ground-blend': 0.08,
          'atmosphere-blend': 0.5,
        });
      } catch {
        // Ignore if environment lacks sky/globe support
      }

      map.addSource('route-older', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'route-older-line',
        type: 'line',
        source: 'route-older',
        paint: {
          'line-color': '#ffffff',
          'line-width': 1.3,
          'line-opacity': 0.34,
        },
      });

      // Active forward dashed arc from Santa -> next destination
      map.addSource('route-next', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'route-next-line',
        type: 'line',
        source: 'route-next',
        paint: {
          'line-color': '#ffffff',
          'line-width': 2.2,
          'line-opacity': 0.85,
          'line-dasharray': [2, 2.5],
        },
      });

      // Recent visited path in crisp holiday crimson with white casing
      map.addSource('route-recent', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'route-recent-casing',
        type: 'line',
        source: 'route-recent',
        paint: {
          'line-color': '#ffffff',
          'line-width': 4.4,
          'line-opacity': 0.9,
        },
      });
      map.addLayer({
        id: 'route-recent-line',
        type: 'line',
        source: 'route-recent',
        paint: {
          'line-color': '#d93025',
          'line-width': 2.4,
          'line-opacity': 1,
        },
      });

      map.addSource('stops', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'stops-dots',
        type: 'circle',
        source: 'stops',
        paint: {
          'circle-radius': [
            'match',
            ['get', 'tier'],
            'next', 6.5,
            'last', 5.8,
            'recent', 4.4,
            'visited', 2.4,
            0,
          ],
          'circle-color': [
            'match',
            ['get', 'tier'],
            'next', 'rgba(255, 255, 255, 0.2)',
            'last', '#d93025',
            'recent', '#134e2a',
            '#ffffff',
          ],
          'circle-opacity': [
            'match',
            ['get', 'tier'],
            'next', 1,
            'last', 1,
            'recent', 0.94,
            'visited', 0.5,
            0,
          ],
          'circle-stroke-width': [
            'match',
            ['get', 'tier'],
            'next', 2.2,
            'last', 2.2,
            'recent', 1.8,
            0.6,
          ],
          'circle-stroke-color': '#ffffff',
        },
      });

      const giftImg = new Image(36, 36);
      giftImg.onload = () => {
        if (!map.hasImage('stop-gift-red')) {
          map.addImage('stop-gift-red', giftImg, { pixelRatio: 2 });
        }
        if (!map.getLayer('stops-gifts')) {
          map.addLayer({
            id: 'stops-gifts',
            type: 'symbol',
            source: 'stops',
            filter: ['in', ['get', 'tier'], ['literal', ['visited', 'recent', 'last']]],
            layout: {
              'icon-image': 'stop-gift-red',
              'icon-size': [
                'match',
                ['get', 'tier'],
                'last', 1.18,
                'recent', 0.95,
                0.76,
              ],
              'icon-allow-overlap': false,
              'icon-padding': 2,
            },
          });
        }
      };
      giftImg.src = makeGiftSvgDataUrl();

      const handleStopHover = (e: maplibregl.MapLayerMouseEvent) => {
        const feat = e.features?.[0];
        if (!feat || feat.properties?.tier === 'upcoming') return;
        map.getCanvas().style.cursor = 'pointer';
        const coords = (feat.geometry as GeoJSON.Point).coordinates as [number, number];
        const prefix = feat.properties?.tier === 'next' ? 'Próxima parada: ' : '';
        popup.setLngLat(coords).setText(`${prefix}${String(feat.properties?.name ?? '')}`).addTo(map);
      };

      const handleStopLeave = () => {
        map.getCanvas().style.cursor = '';
        popup.remove();
      };

      const handleStopClick = (e: maplibregl.MapLayerMouseEvent) => {
        const props = e.features?.[0]?.properties;
        if (!props || props.tier === 'upcoming' || props.tier === 'next') return;
        const stop = stopsLookupRef.current.get(String(props.id ?? ''));
        if (stop) onSelectStopRef.current(stop);
      };

      map.on('mouseenter', 'stops-dots', handleStopHover);
      map.on('mouseleave', 'stops-dots', handleStopLeave);
      map.on('click', 'stops-dots', handleStopClick);
      map.on('mouseenter', 'stops-gifts', handleStopHover);
      map.on('mouseleave', 'stops-gifts', handleStopLeave);
      map.on('click', 'stops-gifts', handleStopClick);

      readyRef.current = true;
    });

    const el = makeBeaconElement();
    arrowRef.current = el.querySelector('[data-sleigh-arrow]');
    const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
      .setLngLat([telemetry.lng, telemetry.lat])
      .addTo(map);

    mapRef.current = map;
    markerRef.current = marker;

    let rafId = 0;
    const animateMarker = (now: number) => {
      if (document.visibilityState === 'visible') {
        const g = glideRef.current;
        const t = Math.min(1, Math.max(0, (now - g.startMs) / 1000));
        let dLng = g.toLng - g.fromLng;
        if (dLng > 180) dLng -= 360;
        else if (dLng < -180) dLng += 360;
        const lng = g.fromLng + dLng * t;
        const lat = g.fromLat + (g.toLat - g.fromLat) * t;
        marker.setLngLat([lng, lat]);

        // Smooth shortest-angle heading & compensate for map bearing so arrow always matches flight path
        const hDiff = ((targetHeadingRef.current - headingRef.current + 540) % 360) - 180;
        headingRef.current = (headingRef.current + hDiff * 0.16 + 360) % 360;
        if (arrowRef.current) {
          const screenAngle = headingRef.current - map.getBearing();
          arrowRef.current.style.transform = `rotate(${screenAngle.toFixed(1)}deg)`;
        }
      }
      rafId = window.requestAnimationFrame(animateMarker);
    };
    rafId = window.requestAnimationFrame(animateMarker);

    return () => {
      window.cancelAnimationFrame(rafId);
      readyRef.current = false;
      popup.remove();
      marker.remove();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    try {
      map.setProjection({ type: is3D ? 'globe' : 'mercator' });
      map.easeTo({
        pitch: is3D ? 52 : 0,
        bearing: is3D ? cameraBearingRef.current : 0,
        padding: is3D ? { top: 90, bottom: 0, left: 0, right: 0 } : { top: 0, bottom: 0, left: 0, right: 0 },
        duration: 500,
      });
    } catch {
      // ignore
    }
  }, [is3D]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !readyRef.current || !focusStop) return;
    map.flyTo({
      center: [focusStop.lng, focusStop.lat],
      zoom: Math.max(map.getZoom(), 5.5),
      duration: 850,
    });
  }, [focusStop]);

  useEffect(() => {
    const prev = glideRef.current;
    const nowPerf = performance.now();
    const prevT = Math.min(1, Math.max(0, (nowPerf - prev.startMs) / 1000));
    let dLng = prev.toLng - prev.fromLng;
    if (dLng > 180) dLng -= 360;
    else if (dLng < -180) dLng += 360;

    const curLng = prev.fromLng + dLng * prevT;
    const curLat = prev.fromLat + (prev.toLat - prev.fromLat) * prevT;

    // If jump is tiny or first load, snap cleanly; otherwise glide over 1s
    const dist = Math.hypot(telemetry.lng - curLng, telemetry.lat - curLat);
    if (dist > 25 && dist < 330) {
      glideRef.current = {
        fromLng: telemetry.lng,
        fromLat: telemetry.lat,
        toLng: telemetry.lng,
        toLat: telemetry.lat,
        startMs: nowPerf,
      };
      markerRef.current?.setLngLat([telemetry.lng, telemetry.lat]);
    } else {
      glideRef.current = {
        fromLng: curLng,
        fromLat: curLat,
        toLng: telemetry.lng,
        toLat: telemetry.lat,
        startMs: nowPerf,
      };
    }

    targetHeadingRef.current = telemetry.heading;

    const map = mapRef.current;
    if (!map || !readyRef.current) return;

    const visited = telemetry.visitedStops;
    const RECENT_COUNT = 8;
    const splitIdx = Math.max(0, visited.length - RECENT_COUNT);
    const lastId = visited[visited.length - 1]?.id;
    const nextId = telemetry.nextStop?.id;
    const stopSig = `${visited.length}:${lastId ?? ''}:${nextId ?? ''}:${telemetry.allStops.length}`;
    const stopsChanged = stopSig !== lastStopSigRef.current;

    if (stopsChanged) {
      lastStopSigRef.current = stopSig;

      const olderPoints = visited.slice(0, splitIdx + 1).map((s) => ({ lat: s.lat, lng: s.lng }));
      const olderSrc = map.getSource('route-older') as GeoJSONSource | undefined;
      olderSrc?.setData({
        type: 'FeatureCollection',
        features: buildGreatCircleSegments(olderPoints, 3).map((coords) => ({
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: coords },
        })),
      });

      const recentIds = new Set(visited.slice(splitIdx).map((s) => s.id));
      const visitedIds = new Set(visited.map((s) => s.id));

      const stopsSrc = map.getSource('stops') as GeoJSONSource | undefined;
      stopsSrc?.setData({
        type: 'FeatureCollection',
        features: telemetry.allStops.map((stop) => ({
          type: 'Feature',
          properties: {
            id: stop.id,
            name: stop.name,
            tier:
              stop.id === nextId
                ? 'next'
                : stop.id === lastId
                  ? 'last'
                  : recentIds.has(stop.id)
                    ? 'recent'
                    : visitedIds.has(stop.id)
                      ? 'visited'
                      : 'upcoming',
          },
          geometry: { type: 'Point', coordinates: [stop.lng, stop.lat] },
        })),
      });
    }

    const now = Date.now();
    if (stopsChanged || now - lastRouteUpdateRef.current >= 2000) {
      lastRouteUpdateRef.current = now;

      const recentPoints = [
        ...visited.slice(splitIdx).map((s) => ({ lat: s.lat, lng: s.lng })),
        { lat: telemetry.lat, lng: telemetry.lng },
      ];
      const recentSrc = map.getSource('route-recent') as GeoJSONSource | undefined;
      recentSrc?.setData({
        type: 'FeatureCollection',
        features: buildGreatCircleSegments(recentPoints, 5).map((coords) => ({
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: coords },
        })),
      });

      // Forward dashed arc to next stop
      const nextSrc = map.getSource('route-next') as GeoJSONSource | undefined;
      if (telemetry.nextStop) {
        const nextSegs = buildGreatCircleSegments(
          [
            { lat: telemetry.lat, lng: telemetry.lng },
            { lat: telemetry.nextStop.lat, lng: telemetry.nextStop.lng },
          ],
          8
        );
        nextSrc?.setData({
          type: 'FeatureCollection',
          features: nextSegs.map((coords) => ({
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: coords },
          })),
        });
      } else {
        nextSrc?.setData({ type: 'FeatureCollection', features: [] });
      }
    }

    if (followSanta) {
      // Gently align 3D chase camera bearing with Santa's heading when cruising
      if (is3D && telemetry.speedKmh > 120) {
        let diff = ((telemetry.heading - cameraBearingRef.current + 540) % 360) - 180;
        cameraBearingRef.current = (cameraBearingRef.current + diff * 0.14 + 360) % 360;
      }

      const targetPitch = is3D ? 52 : 0;
      const targetBearing = is3D ? cameraBearingRef.current : 0;
      const targetPadding = is3D
        ? { top: 90, bottom: 0, left: 0, right: 0 }
        : { top: 0, bottom: 0, left: 0, right: 0 };

      const resumedFollow = !wasFollowingRef.current;
      if (resumedFollow) {
        map.flyTo({
          center: [telemetry.lng, telemetry.lat],
          zoom: Math.max(map.getZoom(), is3D ? 4.8 : 4.1),
          pitch: targetPitch,
          bearing: targetBearing,
          padding: targetPadding,
          duration: 900,
        });
      } else {
        map.easeTo({
          center: [telemetry.lng, telemetry.lat],
          pitch: targetPitch,
          bearing: targetBearing,
          padding: targetPadding,
          duration: 980,
          easing: (t) => t,
        });
      }
    }
    wasFollowingRef.current = followSanta;
  }, [telemetry, followSanta, is3D]);

  return (
    <div className="map-stage">
      <div
        ref={containerRef}
        className="globe-canvas"
        aria-label="Mapa satelital en vivo de Santa Claus"
      />

      <div className="snow-overlay" aria-hidden="true" />

      {/* Cohesive camera controls grouped by Gestalt Proximity */}
      <div className="map-rail" role="group" aria-label="Controles de cámara">
        <button
          type="button"
          className="rail-btn rail-mode"
          onClick={onToggle3D}
          aria-pressed={is3D}
          aria-label={is3D ? 'Cambiar a mapa 2D' : 'Cambiar a globo 3D'}
          title={is3D ? 'Cambiar a mapa 2D' : 'Cambiar a globo 3D'}
        >
          {is3D ? '3D' : '2D'}
        </button>
        <button
          type="button"
          className="rail-btn"
          onClick={() => mapRef.current?.zoomIn({ duration: 250 })}
          aria-label="Acercar"
          title="Acercar"
        >
          <Plus size={16} />
        </button>
        <button
          type="button"
          className="rail-btn"
          onClick={() => mapRef.current?.zoomOut({ duration: 250 })}
          aria-label="Alejar"
          title="Alejar"
        >
          <Minus size={16} />
        </button>
        <button
          type="button"
          className={`rail-btn ${followSanta ? 'is-active' : ''}`}
          onClick={() => {
            onFollowClick();
            mapRef.current?.flyTo({
              center: [telemetry.lng, telemetry.lat],
              zoom: Math.max(mapRef.current.getZoom(), is3D ? 4.8 : 4.1),
              pitch: is3D ? 52 : 0,
              bearing: is3D ? cameraBearingRef.current : 0,
              padding: is3D ? { top: 90, bottom: 0, left: 0, right: 0 } : { top: 0, bottom: 0, left: 0, right: 0 },
              duration: 750,
            });
          }}
          aria-label="Centrar en Santa"
          aria-pressed={followSanta}
          title="Centrar en Santa"
        >
          <LocateFixed size={16} />
        </button>
      </div>
    </div>
  );
}
