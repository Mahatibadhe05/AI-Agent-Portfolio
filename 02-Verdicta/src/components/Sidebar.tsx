import React from 'react';
import {
  BarChart2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Home,
  Layers,
  MessageSquareText,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { PageId } from '../types/review';
import { BrandLogo } from './BrandLogo';
import { HospitalityStorefrontIllustration } from './HospitalityVisuals';

interface SidebarProps {
  activePage: PageId;
  onSelectPage: (page: PageId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  pendingCount: number;
}

const NAV_ITEMS: Array<{ id: PageId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: Home },
  { id: 'import', label: 'Import Reviews', icon: Upload },
  { id: 'analysis', label: 'AI Analysis', icon: Sparkles },
  { id: 'themes', label: 'Themes', icon: Layers },
  { id: 'studio', label: 'Response Studio', icon: MessageSquareText },
  { id: 'queue', label: 'Approval Queue', icon: ClipboardCheck },
  { id: 'evaluation', label: 'Evaluation', icon: BarChart2 },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onSelectPage,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  pendingCount,
}) => {
  const handleNav = (id: PageId) => {
    onSelectPage(id);
    onCloseMobile();
  };

  const sidebarBody = (isMobileDrawer: boolean) => {
    const isCollapsed = !isMobileDrawer && collapsed;
    return (
      <div className="flex flex-col h-full bg-white border-r border-[#E2ECE5] select-none overflow-hidden">
        {/* Brand Header */}
        <div
          className={`flex items-center justify-between px-4 pt-4 pb-3 shrink-0 ${
            isCollapsed ? 'px-3 justify-center' : ''
          }`}
        >
          <BrandLogo collapsed={isCollapsed} />
          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="p-2 rounded-lg text-[#52695E] hover:bg-[#F4F8F5] hover:text-[#184D38] transition-colors focus-visible:outline-2 focus-visible:outline-[#237A43]"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:inline-flex p-1.5 rounded-lg text-[#667D72] hover:bg-[#F4F8F5] hover:text-[#184D38] transition-colors focus-visible:outline-2 focus-visible:outline-[#237A43]"
            >
              {isCollapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        {/* Navigation Links - compact so all 7 items stay visible on 720px+ laptops */}
        <nav aria-label="Main navigation" className="flex-1 min-h-0 px-3 space-y-1 overflow-y-auto verdicta-scroll">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                title={isCollapsed ? item.label : undefined}
                aria-current={isActive ? 'page' : undefined}
                aria-label={
                  item.id === 'queue'
                    ? `Approval Queue (${pendingCount} pending)`
                    : item.label
                }
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-[13.5px] font-semibold transition-all duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#237A43] ${
                  isCollapsed ? 'justify-center px-2.5' : ''
                } ${
                  isActive
                    ? 'bg-gradient-to-r from-[#237A43] to-[#1A6337] text-white shadow-sm'
                    : 'text-[#31443B] hover:bg-[#EFF6F1] hover:text-[#184D38]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-[17px] h-[17px] shrink-0 ${
                      isActive ? 'text-white' : 'text-[#526E5F]'
                    }`}
                  />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </span>

                {!isCollapsed && item.id === 'queue' && pendingCount > 0 && (
                  <span
                    className={`font-mono-tabular text-[12px] font-semibold ${
                      isActive ? 'text-white/90' : 'text-[#237A43]'
                    }`}
                  >
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Organic Hospitality Illustration (compact, non-overlapping) */}
        {!isCollapsed && (
          <div className="relative mt-auto pt-3 px-3.5 pb-3.5 shrink-0 overflow-hidden">
            <div
              className="absolute inset-x-0 bottom-0 h-28 bg-[#ECF4EE] rounded-tr-[44px] pointer-events-none"
              aria-hidden="true"
            />
            <div className="relative z-10 flex flex-col items-center">
              <HospitalityStorefrontIllustration />
              <div className="mt-1.5 w-full rounded-xl bg-[#E1EFE5] border border-[#CFE3D5] px-2.5 py-1.5 text-center">
                <p className="text-[12px] font-semibold text-[#184D38] leading-snug">
                  For Hotels or Restaurants
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[76px]' : 'w-[260px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarBody(false)}</div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#184D38]/30 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-[268px] max-w-[85vw] h-full shadow-xl">
            {sidebarBody(true)}
          </div>
        </div>
      )}
    </>
  );
};
