import { glassTheme } from './glass-theme'

/**
 * Shown while a glass dashboard loads. It fills the window like the dashboard
 * itself, so the classic header and sidebar underneath never flash.
 */
export default function GlassLoading() {
  const block = (style: React.CSSProperties) => <div style={{ background: '#ffffff', opacity: 0.55, borderRadius: 17, ...style }} />
  return (
    <div
      aria-busy="true"
      aria-label="Loading your dashboard"
      className="glass-loading"
      style={{ ...glassTheme, position: 'fixed', inset: 0, zIndex: 60, background: glassTheme['--gw-background' as keyof typeof glassTheme] as string, padding: '38px 28px' }}
    >
      <style>{`
        .glass-loading [data-pulse] { animation: glass-pulse 1.4s ease-in-out infinite; }
        @keyframes glass-pulse { 50% { opacity: .32; } }
        @media (prefers-reduced-motion: reduce) { .glass-loading [data-pulse] { animation: none; } }
        @media (max-width: 1050px) { .glass-loading [data-side] { display: none; } }
        @media (max-width: 700px) { .glass-loading { padding: 12px 10px !important; } .glass-loading [data-grid] { grid-template-columns: 1fr !important; } }
      `}</style>
      <div style={{ maxWidth: 1440, margin: '0 auto' }}>
        <div data-pulse>{block({ height: 62, borderRadius: 20, marginBottom: 18 })}</div>
        <div style={{ display: 'flex', gap: 16 }}>
          <div data-side data-pulse style={{ width: 232, flex: 'none' }}>{block({ height: 520, borderRadius: 23 })}</div>
          <div data-pulse style={{ flex: 1, minWidth: 0, background: '#ffffff55', borderRadius: 27, padding: 30 }}>
            {block({ height: 34, width: 220, marginBottom: 28 })}
            <div data-grid style={{ display: 'grid', gridTemplateColumns: '0.82fr 1.5fr', gap: 16, marginBottom: 16 }}>
              {block({ height: 300 })}
              {block({ height: 300 })}
            </div>
            <div data-grid style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 16 }}>
              {block({ height: 280 })}
              {block({ height: 280 })}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
