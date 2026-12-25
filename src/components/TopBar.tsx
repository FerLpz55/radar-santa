import { Menu, Navigation, TreePine, X } from 'lucide-react';

interface TopBarProps {
  mobileMenuOpen: boolean;
  followSanta: boolean;
  onToggleMobileMenu: () => void;
  onCenterSanta: () => void;
}

export function TopBar({
  mobileMenuOpen,
  followSanta,
  onToggleMobileMenu,
  onCenterSanta,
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
