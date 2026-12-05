export function AppSkeleton({ variant = 'personal' }: { variant?: 'personal' | 'gym' }) {
  return (
    <main className="skeleton-page" aria-busy="true" aria-label="Cargando Gymia">
      <div className="skeleton-topbar">
        <div className="skeleton-pill w-28" />
        <div className="skeleton-nav-group">
          <div className="skeleton-pill w-16" />
          <div className="skeleton-pill w-16" />
          <div className="skeleton-pill w-16" />
          <div className="skeleton-pill w-16" />
        </div>
        <div className="skeleton-pill w-24" />
      </div>

      <div className="skeleton-shell">
        <div className="skeleton-hero-card">
          <div className="skeleton-line w-32" />
          <div className="skeleton-title" />
          <div className="skeleton-line w-64" />
          <div className="skeleton-actions">
            <div className="skeleton-btn" />
            <div className="skeleton-btn secondary" />
          </div>
        </div>

        <div className={variant === 'gym' ? 'skeleton-grid-4' : 'skeleton-grid-2'}>
          <div className="skeleton-card" />
          <div className="skeleton-card" />
          {variant === 'gym' && (
            <>
              <div className="skeleton-card" />
              <div className="skeleton-card" />
            </>
          )}
        </div>
      </div>
    </main>
  );
}
