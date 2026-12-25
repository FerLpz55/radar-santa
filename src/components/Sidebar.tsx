import { useState } from 'react';
import { CornerDownRight, ExternalLink, Gift, Navigation } from 'lucide-react';
import type { CityPhoto, CzmlStop, SantaTelemetryState } from '../telemetry/types';

interface SidebarProps {
  mobileOpen: boolean;
  telemetry: SantaTelemetryState;
  recentStops: CzmlStop[];
  selectedStop: CzmlStop | null;
  getPhoto: (stop: CzmlStop | null) => CityPhoto | null;
  onSelectStop: (stop: CzmlStop) => void;
  onReturnToSanta: () => void;
}

const numberFmt = new Intl.NumberFormat('es-ES');

function splitName(full: string): { city: string; country: string } {
  const parts = full.split(',');
  return {
    city: parts[0]?.trim() || full,
    country: parts.slice(1).join(',').trim(),
  };
}

function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function Sidebar({
  mobileOpen,
  telemetry,
  recentStops,
  selectedStop,
  getPhoto,
  onSelectStop,
  onReturnToSanta,
}: SidebarProps) {
  const activeStop = selectedStop ?? recentStops[0] ?? null;
  const photo = getPhoto(activeStop);
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const heroImageUrl =
    photo?.imageUrl && photo.imageUrl !== failedImageUrl ? photo.imageUrl : null;
  const { city, country } = splitName(activeStop?.name ?? telemetry.lastSeen);
  const nextParts = splitName(telemetry.headingFor);
  const progressPct = Math.min(100, Math.max(0, telemetry.progress * 100));
  const arrivingSoon = telemetry.etaSeconds <= 10;

  return (
    <aside
      className={`sidebar ${mobileOpen ? 'is-mobile-open' : ''}`}
      aria-label="Última parada y lugares visitados"
    >
      <div className="sidebar-hero">
        {heroImageUrl ? (
          <img
            key={heroImageUrl}
            src={heroImageUrl}
            alt={activeStop?.name ?? telemetry.lastSeen}
            referrerPolicy="no-referrer"
            decoding="async"
            onError={() => setFailedImageUrl(heroImageUrl)}
          />
        ) : (
          <div className="sidebar-hero-fallback" aria-hidden="true" />
        )}
        <div className="sidebar-hero-scrim" aria-hidden="true" />

        <div className="sidebar-hero-caption">
          <span className="hero-eyebrow">
            {selectedStop ? 'Parada explorada' : 'Última vez visto'}
          </span>
          <h2 className="hero-city">{city}</h2>
          {country && <span className="hero-country">{country}</span>}
        </div>
      </div>

      {/* Festive Google-Santa-Tracker-inspired Arrival Callout (zero map obstruction) */}
      <div className="arrival-banner" aria-label="Próxima llegada de Santa">
        <div className="arrival-dest">
          <span className="arrival-kicker">Próxima parada</span>
          <p className="arrival-city" title={telemetry.headingFor}>
            <CornerDownRight size={16} className="arrival-arrow" aria-hidden="true" />
            <span>{nextParts.city}</span>
          </p>
        </div>

        <div className="arrival-timer">
          <span className="arrival-kicker">
            {arrivingSoon ? 'Llegando' : 'Llegará en'}
          </span>
          <strong className="arrival-clock tabular-nums">
            {formatCountdown(telemetry.etaSeconds)}
          </strong>
        </div>
      </div>

      <div className="sidebar-body">
        {selectedStop ? (
          <section className="sidebar-section">
            {photo?.description && (
              <p className="city-desc">{photo.description}</p>
            )}
            <p className="city-extract">
              {photo?.extract ||
                `Santa pasó por ${selectedStop.name} repartiendo regalos durante esta Nochebuena.`}
            </p>
            <div className="city-actions">
              <button
                type="button"
                className="btn-primary"
                onClick={onReturnToSanta}
              >
                <Navigation size={14} aria-hidden="true" />
                <span>Seguir a Santa</span>
              </button>
              {photo?.pageUrl && (
                <a
                  href={photo.pageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary"
                >
                  <span>Wikipedia</span>
                  <ExternalLink size={13} aria-hidden="true" />
                </a>
              )}
            </div>
          </section>
        ) : (
          <section className="sidebar-section">
            <div className="gifts-highlight">
              <span className="gifts-label">
                <Gift size={15} className="kpi-icon-red" aria-hidden="true" />
                <span>Regalos entregados</span>
              </span>
              <strong className="gifts-total tabular-nums" aria-live="off">
                {numberFmt.format(telemetry.giftsDelivered)}
              </strong>
            </div>

            <div className="progress-block">
              <div className="progress-head tabular-nums">
                <span>Recorrido navideño</span>
                <strong>{progressPct.toFixed(1)}%</strong>
              </div>
              <div className="progress-rail" aria-hidden="true">
                <div
                  className="progress-fill"
                  style={{ width: `${progressPct.toFixed(1)}%` }}
                />
              </div>
              <div className="flight-telemetry tabular-nums" aria-live="off">
                <span>
                  Velocidad <strong>{numberFmt.format(telemetry.speedKmh)} km/h</strong>
                </span>
                <span>
                  Altitud <strong>{numberFmt.format(telemetry.altitudeFt)} ft</strong>
                </span>
              </div>
            </div>
          </section>
        )}

        <section className="sidebar-section stops-section">
          <h3 className="section-heading">Lugares visitados</h3>
          <ol className="stops-timeline">
            {recentStops.map((stop, idx) => {
              const isSelected = selectedStop
                ? selectedStop.id === stop.id
                : idx === 0;
              const parts = splitName(stop.name);
              return (
                <li key={stop.id} className="timeline-entry">
                  <button
                    type="button"
                    className={`stop-item ${isSelected ? 'is-selected' : ''}`}
                    onClick={() =>
                      idx === 0 && !selectedStop
                        ? onReturnToSanta()
                        : onSelectStop(stop)
                    }
                  >
                    <span
                      className={`timeline-node ${idx === 0 ? 'is-latest' : ''}`}
                      aria-hidden="true"
                    >
                      <Gift size={13} strokeWidth={2.2} />
                    </span>
                    <span className="stop-copy">
                      <span className="stop-city">{parts.city}</span>
                      {parts.country && (
                        <span className="stop-country">{parts.country}</span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </aside>
  );
}
