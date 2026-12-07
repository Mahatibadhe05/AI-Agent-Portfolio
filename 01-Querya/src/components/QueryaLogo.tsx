import { useId } from 'react';
import { motion } from 'motion/react';

interface QueryaMarkProps {
  size?: number;
  className?: string;
  animateSparkle?: boolean;
}

/**
 * Standalone Querya brand symbol:
 * Flowing gradient violet ribbon question mark with a four-point AI sparkle
 * replacing the bottom dot. Transparent background, no vertical divider.
 */
export function QueryaMark({
  size = 32,
  className = '',
  animateSparkle = false,
}: QueryaMarkProps) {
  const uid = useId().replace(/:/g, '');
  const ribbonTopId = `q-top-${uid}`;
  const ribbonFoldId = `q-fold-${uid}`;
  const ribbonTailId = `q-tail-${uid}`;
  const sparkleId = `q-sparkle-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 78"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={ribbonTopId} x1="6" y1="8" x2="56" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#B86BFF" />
          <stop offset="48%" stopColor="#8B5CF6" />
          <stop offset="100%" stopColor="#5B21B6" />
        </linearGradient>
        <linearGradient id={ribbonFoldId} x1="8" y1="22" x2="34" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#5B21B6" />
          <stop offset="100%" stopColor="#3B0764" />
        </linearGradient>
        <linearGradient id={ribbonTailId} x1="56" y1="22" x2="22" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A855F7" />
          <stop offset="55%" stopColor="#7C3AED" />
          <stop offset="100%" stopColor="#4F46E5" />
        </linearGradient>
        <linearGradient id={sparkleId} x1="20" y1="54" x2="40" y2="75" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C084FC" />
          <stop offset="52%" stopColor="#7C3AED" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>

      {/* Inner curved shadow fold of the top-left ribbon hook */}
      <path
        d="M9.5 27.5 C12.5 20.5, 25.5 18.2, 34 21.8 C27 21.6, 22.8 26.2, 21.6 31.2 C20.4 35.6, 13.5 36.2, 10.2 32.5 C8.6 30.8, 8.7 29.2, 9.5 27.5 Z"
        fill={`url(#${ribbonFoldId})`}
      />

      {/* Flowing upper question-mark arch */}
      <path
        d="M9.6 28.4 C7.4 16.4, 17.8 5.2, 33.4 5.2 C47.6 5.2, 57.5 13.4, 57.5 24.4 C57.5 29.8, 54.6 34.4, 49.4 37.9 C51.6 31.5, 49.4 23.6, 41.2 20.6 C31.4 17.0, 16.5 19.6, 9.6 28.4 Z"
        fill={`url(#${ribbonTopId})`}
      />

      {/* Sweeping lower ribbon stem curving gently above the sparkle */}
      <path
        d="M57.1 21.8 C58.9 32.2, 52.8 40.4, 41.8 45.6 C37.2 47.8, 35.6 50.6, 34.4 53.2 C33.5 55.2, 30.9 55.5, 29.6 53.6 C28.5 52.0, 27.3 51.6, 26.2 53.3 C25.0 55.2, 22.4 54.4, 22.6 51.5 C23.2 43.2, 28.2 38.6, 37.6 33.8 C44.6 30.2, 51.4 26.8, 54.6 20.6 C55.6 18.8, 56.8 19.8, 57.1 21.8 Z"
        fill={`url(#${ribbonTailId})`}
      />

      {/* Four-point AI sparkle replacing the question-mark dot */}
      {animateSparkle ? (
        <motion.path
          d="M29 53.5 C29.8 61.2, 31.8 63.2, 39.5 64 C31.8 64.8, 29.8 66.8, 29 74.5 C28.2 66.8, 26.2 64.8, 18.5 64 C26.2 63.2, 28.2 61.2, 29 53.5 Z"
          fill={`url(#${sparkleId})`}
          style={{ transformOrigin: '29px 64px' }}
          animate={{ scale: [0.86, 1.12, 0.86], opacity: [0.78, 1, 0.78] }}
          transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
        />
      ) : (
        <path
          d="M29 53.5 C29.8 61.2, 31.8 63.2, 39.5 64 C31.8 64.8, 29.8 66.8, 29 74.5 C28.2 66.8, 26.2 64.8, 18.5 64 C26.2 63.2, 28.2 61.2, 29 53.5 Z"
          fill={`url(#${sparkleId})`}
        />
      )}
    </svg>
  );
}

interface QueryaLogoProps {
  collapsed?: boolean;
  showSubtitle?: boolean;
  className?: string;
}

/**
 * Full Querya brand lockup for expanded sidebar (and standalone symbol when collapsed).
 */
export function QueryaLogo({
  collapsed = false,
  showSubtitle = true,
  className = '',
}: QueryaLogoProps) {
  if (collapsed) {
    return (
      <div className={`flex items-center justify-center ${className}`}>
        <QueryaMark size={30} />
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <QueryaMark size={32} className="shrink-0" />
      <div className="min-w-0 leading-none">
        <div className="text-[19px] font-bold tracking-[-0.025em] text-[#171526] dark:text-[#F5F3FA]">
          Querya
        </div>
        {showSubtitle && (
          <div className="mt-1 text-[11.5px] font-medium text-[#6B7280] dark:text-[#9CA3AF]">
            AI Campus Assistant
          </div>
        )}
      </div>
    </div>
  );
}

export function QueryaSparkleLoader({
  label = 'Searching campus documents...',
}: {
  label?: string;
}) {
  return (
    <div className="flex items-center gap-3" role="status" aria-live="polite">
      <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EDE9FE] dark:bg-[#231B38]">
        <QueryaMark size={20} animateSparkle />
      </div>
      <div className="flex flex-col gap-0.5">
        <span className="text-sm font-medium text-[#171526] dark:text-[#F3F1FA]">
          {label}
        </span>
        <span className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
          Checking connected knowledge base
        </span>
      </div>
    </div>
  );
}
