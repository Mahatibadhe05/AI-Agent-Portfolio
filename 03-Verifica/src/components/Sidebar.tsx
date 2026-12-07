import React from 'react';
import {
  BarChart3,
  FileText,
  HelpCircle,
  Home,
  Layers,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { NavSection } from '../types/verifica';

interface SidebarProps {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  liveBriefsCount: number;
}

const PRIMARY_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'workspace', label: 'Research Workspace', icon: Home },
  { id: 'briefs', label: 'Research Briefs', icon: FileText },
  { id: 'sources', label: 'Source Library', icon: Layers },
  { id: 'fact-checks', label: 'Fact-Checks', icon: ShieldCheck },
  { id: 'evaluations', label: 'Evaluations', icon: BarChart3 },
];

const SECONDARY_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'help', label: 'Help & Docs', icon: HelpCircle },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeNav,
  onSelectNav,
  mobileOpen,
  onCloseMobile,
  liveBriefsCount,
}) => {
  const handleSelect = (id: NavSection) => {
    onSelectNav(id);
    onCloseMobile();
  };

  const navContent = (
    <div className="relative flex h-full w-[214px] flex-col justify-between overflow-hidden bg-[#0B234B] text-white select-none">
      {/* Top Brand Header */}
      <div className="relative z-10 px-4 pt-5 pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {/* Custom geometric blue V logo */}
            <svg
              width="26"
              height="24"
              viewBox="0 0 36 32"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0"
            >
              <path
                d="M3 4L14.8 28.5C15.5 29.9 17.5 29.9 18.2 28.5L22.5 19.5L15.2 4H3Z"
                fill="#3B82F6"
              />
              <path
                d="M21 4L16.2 14.2L19.8 21.8L32.5 4H21Z"
                fill="#93C5FD"
              />
            </svg>
            <span className="font-serif-display text-[22px] font-bold tracking-tight text-white">
              Verifica
            </span>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-blue-200 hover:bg-white/10 hover:text-white lg:hidden"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>
        <p className="mt-2 text-[11.5px] leading-snug text-blue-100/75">
          Research smarter.
          <br />
          Verify every claim.
        </p>

        {/* Primary Navigation */}
        <nav aria-label="Primary navigation" className="mt-5 space-y-0.5">
          {PRIMARY_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`group flex w-full items-center justify-between rounded-[8px] px-2.5 py-2 text-left text-[13px] font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#2563EB]/35 text-white ring-1 ring-[#60A5FA]/35'
                    : 'text-blue-100/80 hover:bg-white/8 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`h-[16px] w-[16px] shrink-0 ${
                      isActive ? 'text-blue-200' : 'text-blue-200/70 group-hover:text-white'
                    }`}
                  />
                  <span>{item.label}</span>
                </span>
                {item.id === 'briefs' && liveBriefsCount > 0 && (
                  <span className="font-mono-tabular text-[11px] text-blue-200/90">
                    {liveBriefsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="my-4 border-t border-white/12" />

        {/* Secondary Navigation */}
        <nav aria-label="Utility navigation" className="space-y-0.5">
          {SECONDARY_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`group flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-[13px] font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#2563EB]/35 text-white ring-1 ring-[#60A5FA]/35'
                    : 'text-blue-100/80 hover:bg-white/8 hover:text-white'
                }`}
              >
                <Icon
                  className={`h-[16px] w-[16px] shrink-0 ${
                    isActive ? 'text-blue-200' : 'text-blue-200/70 group-hover:text-white'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Subtle Translucent Blue Wave Graphic near the Bottom */}
      <div className="pointer-events-none relative h-24 w-full shrink-0" aria-hidden="true">
        <svg
          viewBox="0 0 260 130"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="absolute inset-x-0 bottom-0 h-full w-full"
          preserveAspectRatio="none"
        >
          <path
            d="M0 78C45 55 95 45 150 62C205 79 235 45 260 28V130H0V78Z"
            fill="url(#wave1)"
            fillOpacity="0.45"
          />
          <path
            d="M0 95C52 115 110 72 175 82C220 89 242 74 260 64V130H0V95Z"
            fill="url(#wave2)"
            fillOpacity="0.5"
          />
          <path
            d="M0 64C64 94 125 56 188 74C225 84 246 92 260 88"
            stroke="#60A5FA"
            strokeOpacity="0.35"
            strokeWidth="1.4"
          />
          <defs>
            <linearGradient id="wave1" x1="0" y1="30" x2="260" y2="130" gradientUnits="userSpaceOnUse">
              <stop stopColor="#2563EB" />
              <stop offset="1" stopColor="#0B234B" />
            </linearGradient>
            <linearGradient id="wave2" x1="20" y1="70" x2="240" y2="130" gradientUnits="userSpaceOnUse">
              <stop stopColor="#60A5FA" />
              <stop offset="1" stopColor="#175CD3" />
            </linearGradient>
          </defs>
        </svg>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block lg:w-[214px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        {navContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0B234B]/45 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full shadow-2xl">{navContent}</div>
        </div>
      )}
    </>
  );
};
