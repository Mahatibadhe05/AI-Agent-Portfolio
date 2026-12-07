import { Landmark, Menu, PanelRightClose, PanelRightOpen } from 'lucide-react';
import type { NavPage } from '../types';
import { QueryaMark } from './QueryaLogo';

interface HeaderProps {
  activePage: NavPage;
  onOpenMobileMenu: () => void;
  rightPanelOpen: boolean;
  onToggleRightPanel: () => void;
}

const PAGE_TITLES: Record<NavPage, string> = {
  chat: 'Campus Assistant',
  'knowledge-base': 'Knowledge Base',
  evaluations: 'AI Evaluations',
  conversations: 'Conversations',
  feedback: 'Feedback',
  about: 'About Project',
};

export function Header({
  activePage,
  onOpenMobileMenu,
  rightPanelOpen,
  onToggleRightPanel,
}: HeaderProps) {
  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#E7E3EF] bg-white/85 px-4 backdrop-blur-xs sm:px-6 dark:border-[#242033] dark:bg-[#13111C]/90">
      {/* Left: Mobile Menu + Current Page Title */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#524E66] transition-colors hover:bg-[#F5F3FA] hover:text-[#171526] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C3AED] lg:hidden dark:text-[#BDB8D1] dark:hover:bg-[#1E1A2D]"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex min-w-0 items-center gap-2.5">
          <span className="lg:hidden">
            <QueryaMark size={24} />
          </span>
          <h1 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[#171526] sm:text-base dark:text-[#F5F3FA]">
            {PAGE_TITLES[activePage]}
          </h1>
        </div>
      </div>

      {/* Right: Contextual Sidebar Toggle + KJSIT Badge + Minimal Avatar */}
      <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={onToggleRightPanel}
          aria-expanded={rightPanelOpen}
          aria-label={rightPanelOpen ? 'Close contextual sidebar' : 'Open contextual sidebar'}
          title={rightPanelOpen ? 'Close contextual sidebar' : 'Open contextual sidebar'}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E7E3EF] bg-white text-[#6B7280] transition-colors hover:border-[#7C3AED]/40 hover:text-[#7C3AED] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C3AED] dark:border-[#2A263A] dark:bg-[#191625] dark:text-[#9CA3AF] dark:hover:text-[#C4B5FD]"
        >
          {rightPanelOpen ? (
            <PanelRightClose className="h-4 w-4" />
          ) : (
            <PanelRightOpen className="h-4 w-4" />
          )}
        </button>

        <div
          title="K J Somaiya Institute of Technology"
          className="inline-flex items-center gap-2 rounded-full border border-[#E7E3EF] bg-[#FAF9FC] px-3.5 py-1.5 text-xs font-semibold text-[#171526] whitespace-nowrap dark:border-[#2A263A] dark:bg-[#191625] dark:text-[#E9E6F5]"
        >
          <Landmark className="h-3.5 w-3.5 text-[#7C3AED] dark:text-[#A78BFA]" />
          <span>KJSIT</span>
        </div>

        <div
          aria-hidden="true"
          className="hidden h-5 w-px bg-[#E7E3EF] sm:block dark:bg-[#2A263A]"
        />

        <div
          aria-label="KJSIT Student"
          title="KJSIT Student"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#7C3AED] text-sm font-semibold text-white select-none dark:bg-[#8B5CF6]"
        >
          S
        </div>
      </div>
    </header>
  );
}
