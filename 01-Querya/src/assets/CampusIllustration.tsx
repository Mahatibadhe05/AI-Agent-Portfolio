/**
 * Decorative campus-themed architectural illustration for the Querya welcome hero.
 * Styled to blend gently into the light lavender hero canvas (and muted dark surface).
 * Explicitly decorative; not presented as an authenticated photograph of KJSIT.
 */
export function CampusIllustration({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 460 280"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Decorative campus architectural illustration"
      className={className}
    >
      <defs>
        <linearGradient id="campusSky" x1="40" y1="0" x2="420" y2="260" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EDE9FE" stopOpacity="0.15" />
          <stop offset="50%" stopColor="#DDD6FE" stopOpacity="0.48" />
          <stop offset="100%" stopColor="#EDE9FE" stopOpacity="0.1" />
        </linearGradient>
        <linearGradient id="sandstoneMain" x1="160" y1="60" x2="430" y2="230" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FBF3E6" />
          <stop offset="55%" stopColor="#F3E2C7" />
          <stop offset="100%" stopColor="#E6CEAB" />
        </linearGradient>
        <linearGradient id="sandstoneShadow" x1="75" y1="120" x2="220" y2="235" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EFE1CB" />
          <stop offset="100%" stopColor="#DFC7A5" />
        </linearGradient>
        <linearGradient id="glassPane" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6D7A9C" />
          <stop offset="100%" stopColor="#434C6B" />
        </linearGradient>
        <linearGradient id="foliageDark" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6BA368" />
          <stop offset="100%" stopColor="#437448" />
        </linearGradient>
        <linearGradient id="foliageLight" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#94C585" />
          <stop offset="100%" stopColor="#5D9258" />
        </linearGradient>
        <linearGradient id="lawnGrad" x1="40" y1="230" x2="450" y2="275" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E8F0E0" stopOpacity="0.2" />
          <stop offset="40%" stopColor="#CFE2BC" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#B8D4A1" stopOpacity="0.95" />
        </linearGradient>
        <linearGradient id="leftFade" x1="0" y1="0" x2="115" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="white" stopOpacity="1" />
          <stop offset="100%" stopColor="white" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Soft lavender architectural halo */}
      <path
        d="M92 250 C96 145, 162 28, 304 16 C382 10, 444 48, 460 112 L460 278 L72 278 Z"
        fill="url(#campusSky)"
        className="dark:opacity-25"
      />

      {/* Distant subtle cloud lines */}
      <path
        d="M178 62 C188 54, 208 54, 218 62 C226 60, 236 63, 240 68 L168 68 C170 64, 174 62, 178 62 Z"
        fill="#FFFFFF"
        fillOpacity="0.65"
        className="dark:fill-violet-300 dark:fill-opacity-10"
      />
      <path
        d="M368 44 C378 36, 398 36, 408 44 C416 42, 424 46, 428 50 L360 50 C362 46, 365 44, 368 44 Z"
        fill="#FFFFFF"
        fillOpacity="0.55"
        className="dark:fill-violet-300 dark:fill-opacity-10"
      />

      {/* Left lower courtyard wing */}
      <g>
        <polygon points="86,154 206,120 206,232 86,232" fill="url(#sandstoneShadow)" stroke="#B89B75" strokeWidth="1" />
        <polygon points="82,150 206,114 206,122 82,158" fill="#E8D2B0" stroke="#B89B75" strokeWidth="1" />
        {/* Wing windows */}
        {[106, 134, 162, 186].map((x, idx) => {
          const yTop = 160 - idx * 7;
          return (
            <g key={`wing-win-${x}`}>
              <rect x={x} y={yTop} width="16" height="22" rx="1.5" fill="url(#glassPane)" stroke="#8B7355" strokeWidth="0.9" />
              <line x1={x + 8} y1={yTop} x2={x + 8} y2={yTop + 22} stroke="#D9C3A3" strokeWidth="0.8" />
              <rect x={x} y={yTop + 34} width="16" height="22" rx="1.5" fill="url(#glassPane)" stroke="#8B7355" strokeWidth="0.9" />
              <line x1={x + 8} y1={yTop + 34} x2={x + 8} y2={yTop + 56} stroke="#D9C3A3" strokeWidth="0.8" />
            </g>
          );
        })}
      </g>

      {/* Main Academic Building Block */}
      <g>
        {/* Side right wing */}
        <polygon points="368,94 456,110 456,234 368,234" fill="#EAD4B4" stroke="#B89B75" strokeWidth="1" />
        <polygon points="368,86 458,104 458,112 368,95" fill="#F5E6CD" stroke="#B89B75" strokeWidth="1" />

        {/* Right wing windows */}
        {[382, 408, 434].map((x, idx) => {
          const yOff = idx * 4;
          return (
            <g key={`rwing-${x}`}>
              <rect x={x} y={116 + yOff} width="16" height="24" rx="1.5" fill="url(#glassPane)" stroke="#8B7355" strokeWidth="0.9" />
              <rect x={x} y={154 + yOff} width="16" height="24" rx="1.5" fill="url(#glassPane)" stroke="#8B7355" strokeWidth="0.9" />
              <rect x={x} y={192 + yOff} width="16" height="24" rx="1.5" fill="url(#glassPane)" stroke="#8B7355" strokeWidth="0.9" />
            </g>
          );
        })}

        {/* Central Main Facade */}
        <rect x="206" y="76" width="164" height="158" fill="url(#sandstoneMain)" stroke="#B59670" strokeWidth="1.1" />
        {/* Roofline & Pediment */}
        <polygon points="200,76 288,52 376,76" fill="#F7EAD6" stroke="#B59670" strokeWidth="1.1" />
        <rect x="198" y="73" width="180" height="7" rx="1" fill="#EFE0C6" stroke="#B59670" strokeWidth="1" />
        <rect x="242" y="64" width="92" height="10" rx="1" fill="#F9EFE0" stroke="#B59670" strokeWidth="0.9" />

        {/* Horizontal architectural stringcourses */}
        <line x1="206" y1="126" x2="370" y2="126" stroke="#C5A882" strokeWidth="1.5" />
        <line x1="206" y1="176" x2="370" y2="176" stroke="#C5A882" strokeWidth="1.5" />

        {/* Central Portico Pillars */}
        <rect x="254" y="132" width="68" height="102" fill="#F4E4CB" stroke="#B59670" strokeWidth="1" />
        <rect x="250" y="128" width="76" height="6" rx="1" fill="#E6CFAF" stroke="#B59670" strokeWidth="1" />
        {[260, 276, 296, 312].map((px) => (
          <rect key={`pillar-${px}`} x={px} y="134" width="6" height="96" fill="#FCF5EA" stroke="#C5A882" strokeWidth="0.8" />
        ))}

        {/* Arched Entrance Doors */}
        <path d="M274 232 L274 196 C274 188, 302 188, 302 196 L302 232 Z" fill="#4B5576" stroke="#8B7355" strokeWidth="1" />
        <line x1="288" y1="190" x2="288" y2="232" stroke="#D9C3A3" strokeWidth="1.1" />

        {/* Upper Floor Windows */}
        {[218, 240, 266, 294, 320, 342].map((wx) => (
          <g key={`top-win-${wx}`}>
            <rect x={wx} y="90" width="16" height="26" rx="1.5" fill="url(#glassPane)" stroke="#8B7355" strokeWidth="0.9" />
            <line x1={wx + 8} y1="90" x2={wx + 8} y2="116" stroke="#E8D8BE" strokeWidth="0.8" />
            <line x1={wx} y1="103" x2={wx + 16} y2="103" stroke="#E8D8BE" strokeWidth="0.8" />
          </g>
        ))}

        {/* Mid Floor Side Windows */}
        {[218, 236, 326, 344].map((wx) => (
          <g key={`mid-win-${wx}`}>
            <rect x={wx} y="140" width="14" height="24" rx="1.5" fill="url(#glassPane)" stroke="#8B7355" strokeWidth="0.9" />
            <rect x={wx} y="188" width="14" height="26" rx="1.5" fill="url(#glassPane)" stroke="#8B7355" strokeWidth="0.9" />
          </g>
        ))}

        {/* Grand Entrance Steps */}
        <polygon points="262,232 314,232 324,254 252,254" fill="#EFE0C6" stroke="#B59670" strokeWidth="0.9" />
        <line x1="259" y1="238" x2="317" y2="238" stroke="#C5A882" strokeWidth="0.9" />
        <line x1="256" y1="244" x2="320" y2="244" stroke="#C5A882" strokeWidth="0.9" />
        <line x1="253" y1="250" x2="323" y2="250" stroke="#C5A882" strokeWidth="0.9" />
      </g>

      {/* Lawn & Courtyard Path */}
      <path d="M40 232 L460 232 L460 278 L40 278 Z" fill="url(#lawnGrad)" className="dark:opacity-65" />
      <polygon points="252,254 324,254 348,278 228,278" fill="#F2E9DB" fillOpacity="0.88" className="dark:fill-slate-700 dark:fill-opacity-45" />
      <path d="M58 240 Q180 248 256 254" stroke="#E6DAC7" strokeWidth="4" fill="none" strokeLinecap="round" className="dark:stroke-slate-700/60" />

      {/* Organic Campus Foliage - Left Cluster */}
      <g>
        <rect x="116" y="218" width="5" height="26" rx="2" fill="#7D5E47" />
        <circle cx="118" cy="204" r="19" fill="url(#foliageDark)" />
        <circle cx="107" cy="212" r="14" fill="url(#foliageLight)" />
        <circle cx="131" cy="213" r="13" fill="url(#foliageLight)" />

        <circle cx="164" cy="226" r="13" fill="url(#foliageDark)" />
        <circle cx="177" cy="230" r="10" fill="url(#foliageLight)" />
        <circle cx="152" cy="232" r="9" fill="url(#foliageLight)" />

        <circle cx="76" cy="230" r="12" fill="url(#foliageLight)" fillOpacity="0.85" />
      </g>

      {/* Organic Campus Foliage - Right Cluster */}
      <g>
        <rect x="404" y="206" width="6" height="36" rx="2.5" fill="#7D5E47" />
        <circle cx="407" cy="186" r="24" fill="url(#foliageDark)" />
        <circle cx="388" cy="197" r="18" fill="url(#foliageLight)" />
        <circle cx="424" cy="198" r="17" fill="url(#foliageLight)" />
        <circle cx="406" cy="172" r="14" fill="#A5D296" fillOpacity="0.65" />

        <circle cx="352" cy="228" r="12" fill="url(#foliageDark)" />
        <circle cx="364" cy="232" r="9" fill="url(#foliageLight)" />
      </g>
    </svg>
  );
}
