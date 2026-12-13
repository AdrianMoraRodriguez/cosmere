// Identidad visual de Arcanum: emblema (d20 rúnico), logotipo y la escena
// arcana de fondo que usan el login y las invitaciones.

export const BRAND = {
  name: 'Arcanum',
  tagline: 'El grimorio de tus campañas',
  display: "'Cinzel', 'Trajan Pro', Georgia, serif",
  serif: "'Cormorant Garamond', Georgia, serif",
  runic: "'Noto Sans Runic', 'Segoe UI Historic', serif",
  gold: '#d9b45a',
  goldLight: '#f3dc9a',
  goldDark: '#8a6a24',
  violet: '#7b4bc4',
  ink: '#07060b',
};

// Dado de 20 caras visto de frente.
const HEX = [[50, 8], [86.4, 29], [86.4, 71], [50, 92], [13.6, 71], [13.6, 29]];
const A = [50, 31];
const B = [70, 65];
const C = [30, 65];
const D20_LINES = [
  [A, HEX[0]], [A, HEX[1]], [A, HEX[5]],
  [B, HEX[1]], [B, HEX[2]], [B, HEX[3]],
  [C, HEX[5]], [C, HEX[4]], [C, HEX[3]],
];

export function Emblem({ size = 64, glow = true, number = '20', style }) {
  const id = `emb-${size}`;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{ overflow: 'visible', display: 'inline-block', verticalAlign: 'middle', flexShrink: 0, ...style }} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={BRAND.goldLight} />
          <stop offset="0.55" stopColor={BRAND.gold} />
          <stop offset="1" stopColor={BRAND.goldDark} />
        </linearGradient>
        <radialGradient id={`${id}-f`} cx="0.5" cy="0.45" r="0.6">
          <stop offset="0" stopColor="#2a1846" />
          <stop offset="1" stopColor="#0c0912" />
        </radialGradient>
        {glow && (
          <filter id={`${id}-glow`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2.4" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        )}
      </defs>
      <g filter={glow ? `url(#${id}-glow)` : undefined} stroke={`url(#${id}-g)`} strokeLinejoin="round" strokeLinecap="round">
        <polygon points={HEX.map(p => p.join(',')).join(' ')} fill={`url(#${id}-f)`} strokeWidth="3" />
        <polygon points={[A, B, C].map(p => p.join(',')).join(' ')} fill="rgba(123,75,196,0.18)" strokeWidth="2.2" />
        {D20_LINES.map(([p, q], i) => (
          <line key={i} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} strokeWidth="1.6" strokeOpacity="0.85" />
        ))}
      </g>
      {number && (
        <text x="50" y="58.5" textAnchor="middle" fontFamily={BRAND.display} fontWeight="700" fontSize="17"
          fill={`url(#${id}-g)`}>{number}</text>
      )}
    </svg>
  );
}

// "ARCANUM" con degradado dorado.
export function Wordmark({ size = 40, style }) {
  return (
    <span style={{
      fontFamily: BRAND.display, fontWeight: 700, fontSize: `${size}px`, letterSpacing: '0.16em',
      lineHeight: 1, textTransform: 'uppercase', paddingLeft: '0.16em',
      background: `linear-gradient(180deg, ${BRAND.goldLight} 0%, ${BRAND.gold} 55%, ${BRAND.goldDark} 100%)`,
      WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent',
      filter: 'drop-shadow(0 0 18px rgba(217,180,90,0.25))',
      ...style,
    }}>
      {BRAND.name}
    </span>
  );
}

// ── Escena de fondo ─────────────────────────────────────────────────────────

const RUNES_OUTER = 'ᚠᚢᚦᚨᚱᚲᚷᚹ ᚺᚾᛁᛃᛇᛈᛉᛊ ᛏᛒᛖᛗᛚᛜᛞᛟ ᚠᚢᚦᚨᚱᚲᚷᚹ ᚺᚾᛁᛃᛇᛈᛉᛊ ᛏᛒᛖᛗᛚᛜᛞᛟ ';
const RUNES_INNER = 'ᛟᛞᛜᛚᛗᛖᛒᛏ ᛊᛉᛈᛇᛃᛁᚾᚺ ᚹᚷᚲᚱᚨᚦᚢᚠ ᛟᛞᛜᛚᛗᛖᛒᛏ ';

// Posiciones fijas (no aleatorias) para que el servidor y el navegador
// pinten lo mismo.
const EMBERS = Array.from({ length: 26 }, (_, i) => ({
  left: (i * 37.7) % 100,
  size: 2 + ((i * 7) % 4),
  delay: -((i * 1.9) % 14),
  duration: 11 + ((i * 5) % 9),
  drift: ((i % 5) - 2) * 18,
  hue: i % 3 === 0 ? BRAND.violet : i % 3 === 1 ? '#f0a24a' : BRAND.gold,
}));

// Dados que flotan muy tenues alrededor.
const DICE = [
  { kind: 'd20', top: '12%', left: '9%', size: 74, rot: -14, dur: 19 },
  { kind: 'd6', top: '70%', left: '6%', size: 58, rot: 18, dur: 23 },
  { kind: 'd8', top: '18%', left: '84%', size: 64, rot: 10, dur: 21 },
  { kind: 'd20', top: '74%', left: '86%', size: 88, rot: 24, dur: 25 },
  { kind: 'd4', top: '46%', left: '93%', size: 46, rot: -8, dur: 17 },
  { kind: 'd8', top: '88%', left: '42%', size: 40, rot: 30, dur: 20 },
];

function DieOutline({ kind, size }) {
  const common = { fill: 'none', stroke: BRAND.gold, strokeWidth: 2, strokeLinejoin: 'round' };
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      {kind === 'd20' && (
        <>
          <polygon {...common} points={HEX.map(p => p.join(',')).join(' ')} />
          <polygon {...common} points={[A, B, C].map(p => p.join(',')).join(' ')} />
          {D20_LINES.map(([p, q], i) => <line key={i} {...common} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} />)}
        </>
      )}
      {kind === 'd6' && (
        <>
          <polygon {...common} points="50,10 88,30 88,72 50,92 12,72 12,30" />
          <polyline {...common} points="12,30 50,50 88,30" />
          <line {...common} x1="50" y1="50" x2="50" y2="92" />
        </>
      )}
      {kind === 'd8' && (
        <>
          <polygon {...common} points="50,6 90,50 50,94 10,50" />
          <polyline {...common} points="10,50 50,62 90,50" />
          <line {...common} x1="50" y1="6" x2="50" y2="94" />
        </>
      )}
      {kind === 'd4' && (
        <>
          <polygon {...common} points="50,8 92,84 8,84" />
          <polyline {...common} points="50,8 50,60 92,84" />
          <line {...common} x1="50" y1="60" x2="8" y2="84" />
        </>
      )}
    </svg>
  );
}

function RuneCircle() {
  const g = BRAND.gold;
  return (
    <svg viewBox="0 0 600 600" style={{ width: '100%', height: '100%' }} aria-hidden="true">
      <defs>
        <path id="rc-outer" d="M300,300 m-262,0 a262,262 0 1,1 524,0 a262,262 0 1,1 -524,0" />
        <path id="rc-inner" d="M300,300 m-196,0 a196,196 0 1,1 392,0 a196,196 0 1,1 -392,0" />
        <radialGradient id="rc-fade" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0.55" stopColor="#fff" stopOpacity="1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.35" />
        </radialGradient>
        <mask id="rc-mask"><rect width="600" height="600" fill="url(#rc-fade)" /></mask>
      </defs>
      <g mask="url(#rc-mask)">
        {/* Anillo exterior: gira en un sentido */}
        <g className="arc-spin" style={{ transformOrigin: '300px 300px' }}>
          <circle cx="300" cy="300" r="290" fill="none" stroke={g} strokeOpacity="0.35" strokeWidth="1.2" />
          <circle cx="300" cy="300" r="282" fill="none" stroke={g} strokeOpacity="0.18" strokeWidth="0.8" strokeDasharray="2 7" />
          <text fill={g} fillOpacity="0.55" fontSize="22" fontFamily={BRAND.runic} letterSpacing="7">
            <textPath href="#rc-outer">{RUNES_OUTER}</textPath>
          </text>
          <circle cx="300" cy="300" r="240" fill="none" stroke={g} strokeOpacity="0.3" strokeWidth="1" />
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * Math.PI * 2;
            return <circle key={i} cx={300 + Math.cos(a) * 240} cy={300 + Math.sin(a) * 240} r={i % 3 === 0 ? 4.5 : 2.2}
              fill={i % 3 === 0 ? BRAND.violet : g} fillOpacity="0.8" />;
          })}
        </g>
        {/* Anillo interior: gira al revés */}
        <g className="arc-spin-rev" style={{ transformOrigin: '300px 300px' }}>
          <text fill={BRAND.violet} fillOpacity="0.75" fontSize="17" fontFamily={BRAND.runic} letterSpacing="9">
            <textPath href="#rc-inner">{RUNES_INNER}</textPath>
          </text>
          <circle cx="300" cy="300" r="178" fill="none" stroke={g} strokeOpacity="0.28" strokeWidth="1" />
          {/* Heptagrama */}
          <polygon
            points={Array.from({ length: 7 }, (_, i) => {
              const a = -Math.PI / 2 + (i * 3 * 2 * Math.PI) / 7;
              return `${300 + Math.cos(a) * 178},${300 + Math.sin(a) * 178}`;
            }).join(' ')}
            fill="none" stroke={g} strokeOpacity="0.22" strokeWidth="1"
          />
        </g>
      </g>
    </svg>
  );
}

export function ArcaneScene() {
  return (
    <div aria-hidden="true" style={{ position: 'fixed', inset: 0, overflow: 'hidden', background: BRAND.ink, zIndex: 0 }}>
      <style>{`
        @keyframes arc-spin { to { transform: rotate(360deg); } }
        @keyframes arc-spin-rev { to { transform: rotate(-360deg); } }
        @keyframes arc-ember {
          0% { transform: translate3d(0, 0, 0) scale(1); opacity: 0; }
          10% { opacity: 1; }
          85% { opacity: .8; }
          100% { transform: translate3d(var(--drift), -105vh, 0) scale(.4); opacity: 0; }
        }
        @keyframes arc-float {
          0%, 100% { transform: translateY(0) rotate(var(--rot)); }
          50% { transform: translateY(-14px) rotate(calc(var(--rot) + 8deg)); }
        }
        @keyframes arc-breathe { 0%, 100% { opacity: .55; } 50% { opacity: .85; } }
        .arc-spin { animation: arc-spin 160s linear infinite; }
        .arc-spin-rev { animation: arc-spin-rev 110s linear infinite; }
        .arc-ember { animation: arc-ember var(--dur) linear infinite; }
        .arc-die { animation: arc-float var(--dur) ease-in-out infinite; }
        .arc-breathe { animation: arc-breathe 7s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .arc-spin, .arc-spin-rev, .arc-ember, .arc-die, .arc-breathe { animation: none; }
        }
      `}</style>

      {/* Luces: violeta arcano arriba, brasa cálida abajo (como una vela sobre la mesa) */}
      <div style={{
        position: 'absolute', inset: 0,
        background: `
          radial-gradient(ellipse 60% 50% at 50% 42%, rgba(88,46,150,0.38) 0%, transparent 70%),
          radial-gradient(ellipse 80% 45% at 50% 108%, rgba(214,120,40,0.26) 0%, transparent 70%),
          radial-gradient(ellipse 120% 90% at 50% 50%, transparent 40%, rgba(0,0,0,0.85) 100%)`,
      }} />

      {/* Círculo rúnico detrás del formulario */}
      <div className="arc-breathe" style={{
        position: 'absolute', left: '50%', top: '50%', width: 'min(880px, 150vw)', aspectRatio: '1',
        transform: 'translate(-50%, -50%)',
      }}>
        <RuneCircle />
      </div>

      {/* Dados */}
      {DICE.map((d, i) => (
        <div key={i} className="arc-die" style={{
          position: 'absolute', top: d.top, left: d.left, opacity: 0.13,
          '--rot': `${d.rot}deg`, '--dur': `${d.dur}s`,
        }}>
          <DieOutline kind={d.kind} size={d.size} />
        </div>
      ))}

      {/* Brasas que suben */}
      {EMBERS.map((e, i) => (
        <span key={i} className="arc-ember" style={{
          position: 'absolute', bottom: '-12px', left: `${e.left}%`, width: e.size, height: e.size, borderRadius: '50%',
          background: e.hue, boxShadow: `0 0 ${e.size * 3}px ${e.hue}`,
          '--dur': `${e.duration}s`, '--drift': `${e.drift}px`, animationDelay: `${e.delay}s`,
        }} />
      ))}

      {/* Grano sutil para que no quede plano */}
      <div style={{
        position: 'absolute', inset: 0, opacity: 0.06, mixBlendMode: 'overlay',
        backgroundImage: "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")",
      }} />
    </div>
  );
}

// Marco de tarjeta con esquinas ornamentadas (como las tapas de un tomo).
export function OrnateCard({ children, width = 420, style }) {
  const corner = pos => {
    const [v, h] = pos;
    return (
      <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true" style={{
        position: 'absolute', [v]: '-1px', [h]: '-1px',
        transform: `scale(${h === 'right' ? -1 : 1}, ${v === 'bottom' ? -1 : 1})`,
      }}>
        <path d="M1 33 V8 Q1 1 8 1 H33" fill="none" stroke={BRAND.gold} strokeWidth="1.6" />
        <path d="M6 33 V12 Q6 6 12 6 H33" fill="none" stroke={BRAND.gold} strokeOpacity="0.45" strokeWidth="1" />
        <circle cx="8" cy="8" r="2.2" fill={BRAND.gold} />
      </svg>
    );
  };
  return (
    <div style={{
      position: 'relative', width: `min(${width}px, calc(100vw - 32px))`, padding: '34px 34px 28px',
      background: 'linear-gradient(180deg, rgba(22,16,32,0.86) 0%, rgba(12,9,18,0.92) 100%)',
      border: '1px solid rgba(217,180,90,0.28)', borderRadius: '6px',
      boxShadow: '0 30px 80px rgba(0,0,0,0.7), inset 0 0 0 1px rgba(255,255,255,0.02), inset 0 0 60px rgba(123,75,196,0.08)',
      backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)',
      ...style,
    }}>
      {corner(['top', 'left'])}
      {corner(['top', 'right'])}
      {corner(['bottom', 'left'])}
      {corner(['bottom', 'right'])}
      {children}
    </div>
  );
}

// Separador con rombo central.
export function Divider({ style }) {
  return (
    <div aria-hidden="true" style={{ display: 'flex', alignItems: 'center', gap: '10px', ...style }}>
      <span style={{ flex: 1, height: '1px', background: `linear-gradient(90deg, transparent, ${BRAND.gold}88)` }} />
      <span style={{ width: '7px', height: '7px', transform: 'rotate(45deg)', border: `1px solid ${BRAND.gold}`, background: 'rgba(123,75,196,0.4)' }} />
      <span style={{ flex: 1, height: '1px', background: `linear-gradient(90deg, ${BRAND.gold}88, transparent)` }} />
    </div>
  );
}

// Pantalla completa con la escena y el contenido centrado.
export function BrandScreen({ children }) {
  return (
    <div style={{ minHeight: '100vh', position: 'relative' }}>
      <ArcaneScene />
      <div style={{
        position: 'relative', zIndex: 1, minHeight: '100vh', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', padding: '32px 16px', gap: '18px',
      }}>
        {children}
      </div>
    </div>
  );
}

// Estilo dorado para los botones principales de las pantallas de marca.
export const goldButton = {
  background: `linear-gradient(180deg, ${BRAND.goldLight} 0%, ${BRAND.gold} 45%, ${BRAND.goldDark} 100%)`,
  border: `1px solid ${BRAND.goldLight}`, color: '#1a1206', borderRadius: '4px',
  fontFamily: BRAND.display, letterSpacing: '0.12em', textTransform: 'uppercase', fontWeight: 700,
};
