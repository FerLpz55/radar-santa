import { Menu, Navigation, TreePine, Volume2, VolumeX, X } from 'lucide-react';

interface TopBarProps {
  mobileMenuOpen: boolean;
  followSanta: boolean;
  musicPlaying: boolean;
  onToggleMobileMenu: () => void;
  onCenterSanta: () => void;
  onToggleMusic: () => void;
}

export function TopBar({
  mobileMenuOpen,
  followSanta,
  musicPlaying,
  onToggleMobileMenu,
  onCenterSanta,
  onToggleMusic,
}: TopBarProps) {
  return (
    <header className="topbar">
      <div className="topbar-brand-group">
        <button
          type="button"
          className="mobile-drawer-btn"
          onClick={onToggleMobileMenu}
          aria-label={mobileMenuOpen ? 'Cerrar lugares visitados' : 'Ver lugares visitados'}
          aria-expanded={mobileMenuOpen}
        >
          {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
        </button>

        <div className="topbar-brand">
          <TreePine size={20} className="brand-pine" aria-hidden="true" />
          <h1 className="brand-name">Radar Santa</h1>
        </div>
      </div>

      <div className="topbar-right">
        <button
          type="button"
          className={`music-toggle-btn ${musicPlaying ? 'is-playing' : ''}`}
          onClick={onToggleMusic}
          aria-label={musicPlaying ? 'Silenciar música navideña' : 'Reproducir música navideña'}
          aria-pressed={musicPlaying}
          title={musicPlaying ? 'Silenciar música' : 'Música navideña'}
        >
          {musicPlaying ? <Volume2 size={15} aria-hidden="true" /> : <VolumeX size={15} aria-hidden="true" />}
        </button>

        {followSanta ? (
          <span className="live-status" aria-label="Transmisión en vivo activa">
            <span className="live-dot" aria-hidden="true" />
            <span>En vivo</span>
          </span>
        ) : (
          <button
            type="button"
            className="return-live-pill"
            onClick={onCenterSanta}
          >
            <Navigation size={13} aria-hidden="true" />
            <span>Volver con Santa</span>
          </button>
        )}
      </div>
    </header>
  );
}
