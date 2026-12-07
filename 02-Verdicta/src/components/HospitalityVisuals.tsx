import React from 'react';
import { VenueType } from '../types/review';

export const HospitalityStorefrontIllustration: React.FC = () => {
  return (
    <svg
      viewBox="0 0 180 124"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full max-w-[104px] h-auto mx-auto"
      aria-hidden="true"
    >
      {/* Soft sage backdrop hills */}
      <ellipse cx="90" cy="112" rx="76" ry="8" fill="#CDE2D4" />
      <path d="M22 108C22 92 35 84 44 86C48 78 60 80 62 92L22 108Z" fill="#9DC8AC" />
      <path d="M158 108C158 92 145 84 136 86C132 78 120 80 118 92L158 108Z" fill="#9DC8AC" />

      {/* Storefront / boutique hospitality facade */}
      <rect x="44" y="48" width="92" height="62" rx="4" fill="#FFFFFF" stroke="#237A43" strokeWidth="2" />
      <rect x="52" y="76" width="22" height="34" rx="2" fill="#DDECE2" stroke="#237A43" strokeWidth="1.8" />
      <circle cx="70" cy="94" r="1.8" fill="#184D38" />
      <rect x="82" y="76" width="20" height="18" rx="2" fill="#EAF5EE" stroke="#237A43" strokeWidth="1.8" />
      <rect x="108" y="76" width="20" height="18" rx="2" fill="#EAF5EE" stroke="#237A43" strokeWidth="1.8" />

      {/* Striped hospitality awning */}
      <path d="M38 48L46 66H134L142 48H38Z" fill="#237A43" />
      <path d="M52 48L57 66H71L68 48H52Z" fill="#F4F8F5" />
      <path d="M84 48L85 66H97L96 48H84Z" fill="#F4F8F5" />
      <path d="M112 48L109 66H123L128 48H112Z" fill="#F4F8F5" />
      <path d="M38 66C38 70 46 72 52 66C58 72 68 72 74 66C80 72 90 72 96 66C102 72 112 72 118 66C124 72 134 72 142 66" stroke="#184D38" strokeWidth="2" strokeLinecap="round" />

      {/* Emblem crest on roof */}
      <circle cx="90" cy="28" r="17" fill="#184D38" stroke="#FFFFFF" strokeWidth="2.5" />
      {/* Fork & knife / key hospitality crest */}
      <path d="M84 20V36M81 20V25C81 26.8 84 26.8 84 25V20M87 20V25C87 26.8 84 26.8 84 25" stroke="#DDECE2" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M96 20V36M96 20C98.5 21 98.5 26 96 27.5" stroke="#DDECE2" strokeWidth="1.6" strokeLinecap="round" />

      {/* Botanical planters */}
      <circle cx="34" cy="96" r="11" fill="#5FA378" />
      <circle cx="42" cy="99" r="8" fill="#237A43" />
      <circle cx="146" cy="96" r="11" fill="#5FA378" />
      <circle cx="138" cy="99" r="8" fill="#237A43" />
    </svg>
  );
};

interface HeaderArtProps {
  venueType: VenueType | 'all';
}

export const HospitalityHeaderArt: React.FC<HeaderArtProps> = ({ venueType }) => {
  const isHotel = venueType === 'hotel';

  return (
    <div
      className="relative w-full h-[144px] lg:h-[152px] overflow-hidden rounded-2xl border border-[#DCE8E0] bg-gradient-to-br from-[#EAF4ED] via-[#F7FBF8] to-[#DCECE1]"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 420 180"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full object-cover"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <linearGradient id="sunWash" x1="40" y1="10" x2="380" y2="170" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFF7E2" />
            <stop offset="55%" stopColor="#E6F2EA" />
            <stop offset="100%" stopColor="#C9E2D1" />
          </linearGradient>
          <linearGradient id="warmLamp" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F5C469" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#F5C469" stopOpacity="0" />
          </linearGradient>
        </defs>

        <rect width="420" height="180" fill="url(#sunWash)" />

        {/* Architectural Arched Windows */}
        <path d="M55 155V56C55 31 76 16 102 16C128 16 149 31 149 56V155H55Z" fill="#F9FCFA" stroke="#B7D4C1" strokeWidth="2" />
        <path d="M168 155V56C168 31 189 16 215 16C241 16 262 31 262 56V155H168Z" fill="#F9FCFA" stroke="#B7D4C1" strokeWidth="2" />
        <path d="M281 155V56C281 31 302 16 328 16C354 16 375 31 375 56V155H281Z" fill="#F9FCFA" stroke="#B7D4C1" strokeWidth="2" />

        {/* Window mullions & soft sunlight */}
        <line x1="102" y1="16" x2="102" y2="155" stroke="#D5E7DB" strokeWidth="1.5" />
        <line x1="55" y1="84" x2="149" y2="84" stroke="#D5E7DB" strokeWidth="1.5" />
        <line x1="215" y1="16" x2="215" y2="155" stroke="#D5E7DB" strokeWidth="1.5" />
        <line x1="168" y1="84" x2="262" y2="84" stroke="#D5E7DB" strokeWidth="1.5" />
        <line x1="328" y1="16" x2="328" y2="155" stroke="#D5E7DB" strokeWidth="1.5" />
        <line x1="281" y1="84" x2="375" y2="84" stroke="#D5E7DB" strokeWidth="1.5" />

        {/* Hanging botanical foliage */}
        <path d="M18 0C36 28 60 40 82 34C64 56 36 58 14 42L18 0Z" fill="#237A43" opacity="0.85" />
        <path d="M36 0C55 18 82 25 104 16C84 36 56 36 32 20L36 0Z" fill="#469662" opacity="0.75" />
        <circle cx="388" cy="40" r="34" fill="#89BFA0" opacity="0.45" />
        <circle cx="404" cy="68" r="28" fill="#237A43" opacity="0.75" />

        {/* Warm pendant lights */}
        <line x1="125" y1="0" x2="125" y2="38" stroke="#685843" strokeWidth="1.5" />
        <path d="M107 52C107 42 115 36 125 36C135 36 143 42 143 52H107Z" fill="#C99A5B" />
        <polygon points="107,52 143,52 158,124 92,124" fill="url(#warmLamp)" />

        <line x1="248" y1="0" x2="248" y2="30" stroke="#685843" strokeWidth="1.5" />
        <path d="M232 43C232 34 239 29 248 29C257 29 264 34 264 43H232Z" fill="#C99A5B" />
        <polygon points="232,43 264,43 278,118 218,118" fill="url(#warmLamp)" />

        {/* Floor line */}
        <rect x="0" y="148" width="420" height="32" fill="#DDECE2" />

        {isHotel ? (
          /* Boutique Hotel Lobby Lounge Scene */
          <g>
            {/* Reception / lounge sofa */}
            <rect x="78" y="114" width="132" height="34" rx="10" fill="#237A43" />
            <rect x="86" y="102" width="116" height="18" rx="6" fill="#184D38" />
            <rect x="96" y="118" width="44" height="16" rx="4" fill="#3D945C" />
            <rect x="148" y="118" width="44" height="16" rx="4" fill="#3D945C" />
            {/* Coffee table with welcome tray */}
            <rect x="228" y="128" width="68" height="8" rx="3" fill="#B58352" />
            <rect x="236" y="136" width="6" height="16" fill="#8D633A" />
            <rect x="282" y="136" width="6" height="16" fill="#8D633A" />
            <rect x="248" y="121" width="28" height="7" rx="2" fill="#FFFFFF" />
            <circle cx="262" cy="117" r="4" fill="#DDECE2" stroke="#237A43" strokeWidth="1.5" />
            {/* Potted fiddle-leaf plant */}
            <rect x="330" y="124" width="26" height="26" rx="4" fill="#C28D5E" />
            <path d="M343 124V86" stroke="#184D38" strokeWidth="2.5" />
            <ellipse cx="333" cy="96" rx="11" ry="7" transform="rotate(-20 333 96)" fill="#237A43" />
            <ellipse cx="353" cy="92" rx="11" ry="7" transform="rotate(20 353 92)" fill="#439660" />
            <ellipse cx="343" cy="78" rx="9" ry="12" fill="#2E854E" />
          </g>
        ) : (
          /* Sunlit Restaurant Dining Room Scene */
          <g>
            {/* Left dining table with chairs */}
            <rect x="86" y="118" width="84" height="8" rx="3" fill="#C48F5A" />
            <rect x="125" y="126" width="6" height="26" fill="#7D5835" />
            <rect x="110" y="150" width="36" height="4" rx="2" fill="#7D5835" />
            {/* Table setting */}
            <rect x="102" y="114" width="16" height="4" rx="1" fill="#FFFFFF" />
            <rect x="138" y="114" width="16" height="4" rx="1" fill="#FFFFFF" />
            <path d="M126 118V105" stroke="#184D38" strokeWidth="1.5" />
            <circle cx="126" cy="103" r="5" fill="#469662" />
            {/* Chairs */}
            <path d="M68 104V152M68 130H88V152" stroke="#8C6239" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M188 104V152M188 130H168V152" stroke="#8C6239" strokeWidth="3.5" strokeLinecap="round" />

            {/* Right dining table */}
            <rect x="228" y="122" width="76" height="8" rx="3" fill="#C48F5A" />
            <rect x="263" y="130" width="6" height="22" fill="#7D5835" />
            <path d="M214 110V152M214 132H232V152" stroke="#8C6239" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M318 110V152M318 132H300V152" stroke="#8C6239" strokeWidth="3.2" strokeLinecap="round" />

            {/* Chalkboard menu stand */}
            <rect x="334" y="88" width="52" height="68" rx="5" fill="#184D38" stroke="#8C6239" strokeWidth="3" />
            <path d="M352 106V122M349 106V111C349 113 352 113 352 111V106M355 106V111C355 113 352 113 352 111" stroke="#DDECE2" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M368 106V122M368 106C371 107.5 371 113 368 114.5" stroke="#DDECE2" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="346" y1="133" x2="374" y2="133" stroke="#9DC8AC" strokeWidth="2" strokeLinecap="round" />
            <line x1="350" y1="141" x2="370" y2="141" stroke="#9DC8AC" strokeWidth="2" strokeLinecap="round" />
          </g>
        )}
      </svg>
    </div>
  );
};
