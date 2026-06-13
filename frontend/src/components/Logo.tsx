interface Props {
  size?: number;
  wordmark?: boolean;
}

export function Logo({ size = 40, wordmark = false }: Props) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", userSelect: "none" }}>
      <LogoMark size={size} />
      {wordmark && <LogoWordmark size={size} />}
    </div>
  );
}

export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Umbra logo mark"
    >
      <defs>
        {/* Primary blue-to-indigo gradient */}
        <linearGradient id="gPrimary" x1="10" y1="10" x2="90" y2="90" gradientUnits="userSpaceOnUse">
          <stop offset="0%"   stopColor="#2563eb" />
          <stop offset="100%" stopColor="#4f46e5" />
        </linearGradient>

        {/* Star gradient: bright blue center → violet tips */}
        <linearGradient id="gStar" x1="50" y1="15" x2="50" y2="85" gradientUnits="userSpaceOnUse">
          <stop offset="0%"   stopColor="#93c5fd" />
          <stop offset="50%"  stopColor="#60a5fa" />
          <stop offset="100%" stopColor="#818cf8" />
        </linearGradient>

        {/* Emerald glow for the proof dot */}
        <radialGradient id="gProof" cx="50%" cy="50%" r="50%">
          <stop offset="0%"   stopColor="#34d399" />
          <stop offset="100%" stopColor="#059669" />
        </radialGradient>

        {/* Soft outer glow filter */}
        <filter id="fGlow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="3.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        {/* Tight inner glow for the dot */}
        <filter id="fDotGlow" x="-80%" y="-80%" width="360%" height="360%">
          <feGaussianBlur stdDeviation="2.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* ── Outer ring: solid left arc + dashed right arc ─────────
           Left arc  = prover  → knows the secret (solid, certain)
           Right arc = verifier → learns nothing  (dashed, hidden)
           The division IS the zero-knowledge concept.                */}

      {/* Solid left semicircle (prover side) */}
      <path
        d="M 50,6 A 44,44 0 0 0 50,94"
        stroke="url(#gPrimary)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />

      {/* Dashed right semicircle (verifier side — hidden information) */}
      <path
        d="M 50,94 A 44,44 0 0 0 50,6"
        stroke="url(#gPrimary)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray="7 5"
        opacity="0.55"
      />

      {/* ── Shield interior fill (subtle) ──────────────────────── */}
      <circle cx="50" cy="50" r="40" fill="url(#gPrimary)" opacity="0.08" />

      {/* ── 4-pointed Stellar diamond star ─────────────────────────
           Tip bezier curves give it a smooth, tapered arm shape.    */}
      <path
        d="
          M 50,18
          C 52,38  62,48  82,50
          C 62,52  52,62  50,82
          C 48,62  38,52  18,50
          C 38,48  48,38  50,18
          Z
        "
        fill="url(#gStar)"
        opacity="0.18"
      />
      <path
        d="
          M 50,18
          C 52,38  62,48  82,50
          C 62,52  52,62  50,82
          C 48,62  38,52  18,50
          C 38,48  48,38  50,18
          Z
        "
        stroke="url(#gStar)"
        strokeWidth="1.4"
        filter="url(#fGlow)"
      />

      {/* ── Inner smaller star (depth / layering effect) ─────────── */}
      <path
        d="
          M 50,34
          C 51,43  57,49  66,50
          C 57,51  51,57  50,66
          C 49,57  43,51  34,50
          C 43,49  49,43  50,34
          Z
        "
        stroke="#818cf8"
        strokeWidth="0.8"
        opacity="0.4"
      />

      {/* ── Dividing vertical axis (the proof boundary) ──────────── */}
      <line
        x1="50" y1="10" x2="50" y2="90"
        stroke="rgba(255,255,255,0.06)"
        strokeWidth="1"
        strokeDasharray="2 6"
      />

      {/* ── Center proof dot ─────────────────────────────────────────
           Green = "proof verified" — the only thing the verifier learns */}
      <circle cx="50" cy="50" r="5.5" fill="url(#gProof)" filter="url(#fDotGlow)" />
      <circle cx="50" cy="50" r="2.5" fill="#d1fae5" opacity="0.9" />

      {/* ── Small Stellar corner star marks (constellation feel) ──── */}
      <circle cx="50" cy="18" r="1.2" fill="#93c5fd" opacity="0.6" />
      <circle cx="82" cy="50" r="1.2" fill="#93c5fd" opacity="0.6" />
      <circle cx="50" cy="82" r="1.2" fill="#93c5fd" opacity="0.6" />
      <circle cx="18" cy="50" r="1.2" fill="#93c5fd" opacity="0.6" />
    </svg>
  );
}

export function LogoWordmark({ size = 40 }: { size?: number }) {
  const scale = size / 40;
  return (
    <svg
      width={Math.round(148 * scale)}
      height={Math.round(size)}
      viewBox="0 0 148 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Umbra wordmark"
    >
      <defs>
        <linearGradient id="wGrad" x1="0" y1="0" x2="130" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%"   stopColor="#93c5fd" />
          <stop offset="50%"  stopColor="#818cf8" />
          <stop offset="100%" stopColor="#60a5fa" />
        </linearGradient>
      </defs>

      {/* "UMBRA" — bold, wide tracking */}
      <text
        x="0" y="26"
        fontFamily="'Space Grotesk', 'Inter', sans-serif"
        fontWeight="700"
        fontSize="24"
        letterSpacing="1.5"
        fill="url(#wGrad)"
      >
        UMBRA
      </text>

      {/* "Private Payments · Stellar" — caption */}
      <text
        x="1" y="37"
        fontFamily="'Inter', sans-serif"
        fontWeight="400"
        fontSize="8.5"
        fill="#059669"
        letterSpacing="1.8"
      >
        PRIVATE · STELLAR
      </text>
    </svg>
  );
}
