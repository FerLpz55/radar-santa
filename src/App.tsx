import { useCallback, useMemo, useState } from 'react';
import { TopBar } from './components/TopBar';
import { Sidebar } from './components/Sidebar';
import { SantaGlobe } from './components/SantaGlobe';
import { useSantaTelemetry } from './telemetry/useSantaTelemetry';
import { useCityPhotos } from './telemetry/useCityPhotos';
import type { CzmlStop } from './telemetry/types';

const SPOTIFY_EMBED_URL =
  'https://open.spotify.com/embed/track/2FRnf9qhLbvw8fu4IBXx78?utm_source=generator&theme=0';

export function App() {
  const { telemetry } = useSantaTelemetry();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [is3D, setIs3D] = useState(true);
  const [followSanta, setFollowSanta] = useState(true);
  const [selectedStop, setSelectedStop] = useState<CzmlStop | null>(null);
  const [focusStop, setFocusStop] = useState<CzmlStop | null>(null);
  const [musicOpen, setMusicOpen] = useState(false);

  const handleToggleMusic = useCallback(() => {
    setMusicOpen((v) => !v);
  }, []);

  const recentStops = useMemo(
    () => [...telemetry.visitedStops].reverse().slice(0, 10),
    [telemetry.visitedStops]
  );

  const { getPhoto } = useCityPhotos(recentStops, selectedStop);

  const handleUserInteract = useCallback(() => {
    setFollowSanta(false);
  }, []);

  const handleSelectStop = useCallback((stop: CzmlStop) => {
    setMobileMenuOpen(false);
    setFollowSanta(false);
    setFocusStop(stop);
    setSelectedStop(stop);
  }, []);

  const handleReturnToSanta = useCallback(() => {
    setMobileMenuOpen(false);
    setSelectedStop(null);
    setFocusStop(null);
    setFollowSanta(true);
  }, []);

  return (
    <div className="app-layout">
      <TopBar
        mobileMenuOpen={mobileMenuOpen}
        followSanta={followSanta}
        musicPlaying={musicOpen}
        onToggleMobileMenu={() => setMobileMenuOpen((v) => !v)}
        onCenterSanta={handleReturnToSanta}
        onToggleMusic={handleToggleMusic}
      />

      <main className="workspace">
        <Sidebar
          mobileOpen={mobileMenuOpen}
          telemetry={telemetry}
          recentStops={recentStops}
          selectedStop={selectedStop}
          getPhoto={getPhoto}
          onSelectStop={handleSelectStop}
          onReturnToSanta={handleReturnToSanta}
        />

        <SantaGlobe
          telemetry={telemetry}
          is3D={is3D}
          followSanta={followSanta}
          focusStop={focusStop}
          onUserInteract={handleUserInteract}
          onToggle3D={() => setIs3D((v) => !v)}
          onFollowClick={handleReturnToSanta}
          onSelectStop={handleSelectStop}
        />

        {musicOpen && (
          <div className="spotify-dock" role="region" aria-label="Reproductor de Spotify: Last Christmas">
            <iframe
              title="Last Christmas — Wham! en Spotify"
              src={SPOTIFY_EMBED_URL}
              width="300"
              height="80"
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              loading="lazy"
            />
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
