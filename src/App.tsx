import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TopBar } from './components/TopBar';
import { Sidebar } from './components/Sidebar';
import { SantaGlobe } from './components/SantaGlobe';
import { useSantaTelemetry } from './telemetry/useSantaTelemetry';
import { useCityPhotos } from './telemetry/useCityPhotos';
import { chiptunePlayer } from './audio/chiptunePlayer';
import type { CzmlStop } from './telemetry/types';

export function App() {
  const { telemetry } = useSantaTelemetry();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [is3D, setIs3D] = useState(true);
  const [followSanta, setFollowSanta] = useState(true);
  const [selectedStop, setSelectedStop] = useState<CzmlStop | null>(null);
  const [focusStop, setFocusStop] = useState<CzmlStop | null>(null);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const userToggledRef = useRef(false);

  // Unlock 8-bit background music on first user interaction unless explicitly muted
  useEffect(() => {
    const startOnGesture = () => {
      if (userToggledRef.current) return;
      if (chiptunePlayer.start()) {
        setMusicPlaying(true);
      }
      window.removeEventListener('pointerdown', startOnGesture);
      window.removeEventListener('keydown', startOnGesture);
    };

    window.addEventListener('pointerdown', startOnGesture, { once: true });
    window.addEventListener('keydown', startOnGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', startOnGesture);
      window.removeEventListener('keydown', startOnGesture);
      chiptunePlayer.stop();
    };
  }, []);

  const handleToggleMusic = useCallback(() => {
    userToggledRef.current = true;
    setMusicPlaying(chiptunePlayer.toggle());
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
        musicPlaying={musicPlaying}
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
      </main>
    </div>
  );
}

export default App;
