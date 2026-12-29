import { useId, type CSSProperties, type ReactNode } from 'react';

interface CardBackProps {
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
  showSheen?: boolean;
}

/**
 * Bespoke luxury SVG playing card back inspired by royal parlor / Theory11 decks:
 * - Crisp pearl-ivory outer print margin
 * - Royal crimson-burgundy to deep midnight-velvet inner panel
 * - Fine diagonal gold guilloché lattice
 * - Champagne-gold double border with ornate corner flourishes
 * - Central 8-point compass-rose starburst incorporating all 4 suit silhouettes
 * - Soft diagonal specular sheen
 */
export function CardBack({
  className = '',
  style,
  children,
  showSheen = false,
}: CardBackProps) {
  const uid = useId().replace(/:/g, '');
  const bgGradId = `cb-bg-${uid}`;
  const goldGradId = `cb-gold-${uid}`;
  const latticeId = `cb-lat-${uid}`;
  const clipId = `cb-clip-${uid}`;
  const sheenGradId = `cb-sheen-${uid}`;

  return (
    <div
      style={style}
      className={`card-back-shell select-none ${showSheen ? 'card-sheen' : ''} ${className}`}
      aria-hidden={children ? undefined : true}
    >
      <svg
        viewBox="0 0 100 140"
        preserveAspectRatio="xMidYMid slice"
        className="block h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={bgGradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#5e1224" />
            <stop offset="48%" stopColor="#2b0b1c" />
            <stop offset="100%" stopColor="#0c1326" />
          </linearGradient>

          <linearGradient id={goldGradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f7e8b0" />
            <stop offset="45%" stopColor="#d4af37" />
            <stop offset="78%" stopColor="#a0781f" />
            <stop offset="100%" stopColor="#e8ce7c" />
          </linearGradient>

          <linearGradient id={sheenGradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
            <stop offset="48%" stopColor="#fff3c9" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>

          <pattern
            id={latticeId}
            width="8"
            height="8"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <path
              d="M 0 0 L 0 8 M 0 0 L 8 0"
              fill="none"
              stroke="#d4af37"
              strokeWidth="0.45"
              strokeOpacity="0.24"
            />
            <circle cx="4" cy="4" r="0.55" fill="#f3e3a1" fillOpacity="0.22" />
          </pattern>

          <clipPath id={clipId}>
            <rect x="6" y="6" width="88" height="128" rx="5" />
          </clipPath>
        </defs>

        {/* Subtle ivory hairline inner print inset */}
        <rect
          x="3.5"
          y="3.5"
          width="93"
          height="133"
          rx="6"
          fill="none"
          stroke="rgba(160, 128, 60, 0.28)"
          strokeWidth="0.6"
        />

        {/* Velvet crimson-to-midnight inner panel */}
        <rect x="6" y="6" width="88" height="128" rx="5" fill={`url(#${bgGradId})`} />

        {/* Guilloché diagonal lattice clipped inside panel */}
        <g clipPath={`url(#${clipId})`}>
          <rect x="6" y="6" width="88" height="128" fill={`url(#${latticeId})`} />
          {/* Soft radial vignette highlight around the center medallion */}
          <ellipse cx="50" cy="70" rx="36" ry="44" fill="#d4af37" fillOpacity="0.07" />
        </g>

        {/* Outer metallic champagne-gold frame */}
        <rect
          x="8.5"
          y="8.5"
          width="83"
          height="123"
          rx="4"
          fill="none"
          stroke={`url(#${goldGradId})`}
          strokeWidth="1.6"
        />

        {/* Inner metallic hairline frame */}
        <rect
          x="12.5"
          y="12.5"
          width="75"
          height="115"
          rx="2.6"
          fill="none"
          stroke={`url(#${goldGradId})`}
          strokeWidth="0.85"
          strokeOpacity="0.9"
        />

        {/* Ornate corner flourishes (curved arcs + diamond finials) */}
        <g fill={`url(#${goldGradId})`} stroke={`url(#${goldGradId})`} strokeWidth="0.85">
          {/* Top-left */}
          <path d="M12.5 24 Q20 20 24 12.5" fill="none" />
          <path d="M16 14 L18.2 16.2 L16 18.4 L13.8 16.2 Z" stroke="none" />
          {/* Top-right */}
          <path d="M87.5 24 Q80 20 76 12.5" fill="none" />
          <path d="M84 14 L86.2 16.2 L84 18.4 L81.8 16.2 Z" stroke="none" />
          {/* Bottom-left */}
          <path d="M12.5 116 Q20 120 24 127.5" fill="none" />
          <path d="M16 121.6 L18.2 123.8 L16 126 L13.8 123.8 Z" stroke="none" />
          {/* Bottom-right */}
          <path d="M87.5 116 Q80 120 76 127.5" fill="none" />
          <path d="M84 121.6 L86.2 123.8 L84 126 L81.8 123.8 Z" stroke="none" />
        </g>

        {/* Subtle top & bottom mirror crests */}
        <g fill={`url(#${goldGradId})`} opacity="0.9">
          <path d="M50 18 L54 25 L50 32 L46 25 Z" />
          <circle cx="42" cy="25" r="1.2" />
          <circle cx="58" cy="25" r="1.2" />
          <path d="M50 108 L54 115 L50 122 L46 115 Z" />
          <circle cx="42" cy="115" r="1.2" />
          <circle cx="58" cy="115" r="1.2" />
        </g>

        {/* Center geometric compass-rose / 8-point starburst medallion */}
        <g transform="translate(50 70)">
          {/* Outer filigree rings */}
          <circle r="27" fill="rgba(12, 19, 38, 0.55)" stroke={`url(#${goldGradId})`} strokeWidth="1.2" />
          <circle r="23.5" fill="none" stroke={`url(#${goldGradId})`} strokeWidth="0.6" strokeDasharray="2 2" />

          {/* Diagonal secondary rays */}
          <polygon
            points="0,-21 4,-4 21,0 4,4 0,21 -4,4 -21,0 -4,-4"
            fill={`url(#${goldGradId})`}
            fillOpacity="0.32"
            transform="rotate(45)"
          />

          {/* Primary 4-point compass starburst */}
          <polygon
            points="0,-25 4.2,-4.2 25,0 4.2,4.2 0,25 -4.2,4.2 -25,0 -4.2,-4.2"
            fill={`url(#${goldGradId})`}
          />

          {/* Inner dark velvet ring */}
          <circle r="11.5" fill="#1d0b1a" stroke={`url(#${goldGradId})`} strokeWidth="1.1" />

          {/* Subtle 4-suit silhouettes tucked around the medallion */}
          {/* Spade (top) */}
          <path
            d="M0 -3.2 C-1.4 -1.4 -3.1 -0.2 -3.1 1.2 C-3.1 2.2 -2.1 2.7 -1.1 2.0 L-1.0 3.1 L1.0 3.1 L1.1 2.0 C2.1 2.7 3.1 2.2 3.1 1.2 C3.1 -0.2 1.4 -1.4 0 -3.2 Z"
            fill="#f5e6aa"
            transform="translate(0 -15.6) scale(0.95)"
          />
          {/* Club (bottom) */}
          <path
            d="M0 -2.8 C1.1 -2.8 1.9 -1.9 1.9 -0.9 C1.9 -0.3 1.5 0.1 1.1 0.3 C1.6 0.2 2.2 0.1 2.5 0.3 C3.2 0.7 3.4 1.7 2.8 2.3 C2.2 2.9 1.1 2.8 0.5 2.0 L1.0 3.2 L-1.0 3.2 L-0.5 2.0 C-1.1 2.8 -2.2 2.9 -2.8 2.3 C-3.4 1.7 -3.2 0.7 -2.5 0.3 C-2.2 0.1 -1.6 0.2 -1.1 0.3 C-1.5 0.1 -1.9 -0.3 -1.9 -0.9 C-1.9 -1.9 -1.1 -2.8 0 -2.8 Z"
            fill="#f5e6aa"
            transform="translate(0 15.6) scale(0.92)"
          />
          {/* Heart (left) */}
          <path
            d="M0 2.7 C-2.8 0.8 -3.3 -1.4 -1.6 -2.5 C-0.8 -3 0 -2.2 0 -1.3 C0 -2.2 0.8 -3 1.6 -2.5 C3.3 -1.4 2.8 0.8 0 2.7 Z"
            fill="#e9b9b9"
            transform="translate(-15.6 0) scale(0.92)"
          />
          {/* Diamond (right) */}
          <path
            d="M0 -3.0 L2.6 0 L0 3.0 L-2.6 0 Z"
            fill="#e9b9b9"
            transform="translate(15.6 0) scale(0.95)"
          />

          {/* Center gold diamond jewel */}
          <path d="M0 -5.2 L5.2 0 L0 5.2 L-5.2 0 Z" fill={`url(#${goldGradId})`} />
          <path d="M0 -2.2 L2.2 0 L0 2.2 L-2.2 0 Z" fill="#5e1224" />
        </g>

        {/* Soft diagonal glossy sheen across top-left corner */}
        <polygon
          points="6,6 82,6 6,96"
          fill={`url(#${sheenGradId})`}
          clipPath={`url(#${clipId})`}
        />
      </svg>

      {children && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          {children}
        </div>
      )}
    </div>
  );
}
