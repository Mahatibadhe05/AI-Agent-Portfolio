import {
  BarChart3,
  History,
  Info,
  Layers,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Star,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { NavPage, ThemeMode } from '../types';
import { QueryaLogo } from './QueryaLogo';
import { ThemeToggle } from './ThemeToggle';

interface SidebarProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  onNewChat: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  theme: ThemeMode;
  onThemeChange: (theme: ThemeMode) => void;
}

interface NavItemConfig {
  id: NavPage;
  label: string;
  icon: LucideIcon;
}

const PRIMARY_NAV: NavItemConfig[] = [
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'knowledge-base', label: 'Knowledge Base', icon: Layers },
  { id: 'evaluations', label: 'Evaluations', icon: BarChart3 },
  { id: 'conversations', label: 'Conversations', icon: History },
  { id: 'feedback', label: 'Feedback', icon: Star },
];

const SECONDARY_NAV: NavItemConfig[] = [
  { id: 'about', label: 'About Project', icon: Info },
];

export function Sidebar({
  activePage,
  onNavigate,
  onNewChat,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  theme,
  onThemeChange,
}: SidebarProps) {
  const handleNavClick = (page: NavPage) => {
    onNavigate(page);
    onCloseMobile();
  };

  const handleNewChatClick = () => {
    onNewChat();
    onCloseMobile();
  };

  const renderNavItem = (item: NavItemConfig, isCollapsed: boolean) => {
    const Icon = item.icon;
    const isActive = activePage === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleNavClick(item.id)}
        aria-current={isActive ? 'page' : undefined}
        title={isCollapsed ? item.label : undefined}
        className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#7C3AED] ${
          isCollapsed ? 'justify-center px-2' : ''
        } ${
          isActive
            ? 'bg-[#EDE9FE] text-[#7C3AED] dark:bg-[#261D3E] dark:text-[#C4B5FD]'
            : 'text-[#322E46] hover:bg-[#EDE9FE]/55 hover:text-[#171526] dark:text-[#BDB8D1] dark:hover:bg-[#1E1A2D] dark:hover:text-[#F5F3FA]'
        }`}
      >
        <Icon
          className={`h-[18px] w-[18px] shrink-0 transition-colors ${
            isActive
              ? 'text-[#7C3AED] dark:text-[#C4B5FD]'
              : 'text-[#5E5A75] group-hover:text-[#171526] dark:text-[#8E89A6] dark:group-hover:text-[#F5F3FA]'
          }`}
        />
        {!isCollapsed && <span className="truncate whitespace-nowrap">{item.label}</span>}
      </button>
    );
  };

  const renderContent = (isCollapsed: boolean, isMobileDrawer = false) => (
    <div className="flex h-full flex-col bg-[#F5F3FA] dark:bg-[#12101B]">
      {/* Brand Header */}
      <div
        className={`flex h-16 shrink-0 items-center border-b border-[#E7E3EF]/80 px-4 dark:border-[#242033] ${
          isCollapsed ? 'justify-center px-2' : 'justify-between'
        }`}
      >
        <button
          type="button"
          onClick={() => handleNavClick('chat')}
          aria-label="Go to Querya home"
          className="flex items-center rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C3AED]"
        >
          <QueryaLogo collapsed={isCollapsed} showSubtitle={!isCollapsed} />
        </button>

        {isMobileDrawer && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[#6B7280] transition-colors hover:bg-[#EDE9FE] hover:text-[#171526] dark:hover:bg-[#231F33] dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* New Chat Button */}
      <div className={`px-3 pt-4 pb-2 ${isCollapsed ? 'px-2' : ''}`}>
        <button
          type="button"
          onClick={handleNewChatClick}
          title={isCollapsed ? 'New Chat' : undefined}
          aria-label="New Chat"
          className={`flex w-full items-center justify-center gap-2 rounded-xl border border-[#7C3AED]/20 bg-white px-3 py-2.5 text-sm font-medium text-[#7C3AED] shadow-2xs transition-all hover:border-[#7C3AED]/40 hover:bg-[#EDE9FE]/50 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C3AED] dark:border-[#7C3AED]/30 dark:bg-[#1A1629] dark:text-[#C4B5FD] dark:hover:bg-[#241D3A] ${
            isCollapsed ? 'px-0' : ''
          }`}
        >
          <Plus className="h-4 w-4 shrink-0" />
          {!isCollapsed && <span className="whitespace-nowrap">New Chat</span>}
        </button>
      </div>

      {/* Navigation Links */}
      <nav
        aria-label="Primary navigation"
        className="flex-1 overflow-y-auto px-3 py-2"
      >
        <div className="space-y-1">
          {PRIMARY_NAV.map((item) => renderNavItem(item, isCollapsed))}
        </div>

        <div className="my-4 border-t border-[#E7E3EF] dark:border-[#242033]" />

        <div className="space-y-1">
          {SECONDARY_NAV.map((item) => renderNavItem(item, isCollapsed))}
        </div>
      </nav>

      {/* Footer: Theme Toggle & Collapse */}
      <div
        className={`shrink-0 border-t border-[#E7E3EF]/80 p-3 dark:border-[#242033] ${
          isCollapsed
            ? 'flex flex-col items-center gap-2'
            : 'flex items-center justify-between gap-2'
        }`}
      >
        <ThemeToggle theme={theme} onChange={onThemeChange} compact={isCollapsed} />

        {!isMobileDrawer && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[#6B7280] transition-colors hover:bg-[#EDE9FE]/70 hover:text-[#171526] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#7C3AED] dark:text-[#9CA3AF] dark:hover:bg-[#211C31] dark:hover:text-[#F5F3FA]"
          >
            {isCollapsed ? (
              <PanelLeftOpen className="h-[18px] w-[18px]" />
            ) : (
              <PanelLeftClose className="h-[18px] w-[18px]" />
            )}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-[#E7E3EF] transition-[width] duration-200 ease-out lg:block dark:border-[#242033] ${
          collapsed ? 'w-[72px]' : 'w-[244px]'
        }`}
      >
        {renderContent(collapsed, false)}
      </aside>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-[#171526]/40 backdrop-blur-[2px] dark:bg-black/60"
            />
            <motion.aside
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 h-full w-[264px] max-w-[82vw] border-r border-[#E7E3EF] shadow-xl dark:border-[#242033]"
            >
              {renderContent(false, true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
