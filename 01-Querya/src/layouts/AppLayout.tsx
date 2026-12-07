import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type {
  Conversation,
  EvaluationSummary,
  KnowledgeDocument,
  NavPage,
  ThemeMode,
} from '../types';
import { Sidebar } from '../components/Sidebar';
import { Header } from '../components/Header';
import { RightPanel } from '../components/RightPanel';

interface AppLayoutProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  onNewChat: () => void;
  theme: ThemeMode;
  onThemeChange: (theme: ThemeMode) => void;
  documents: KnowledgeDocument[];
  evaluationSummary: EvaluationSummary;
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (conversationId: string) => void;
  onRenameConversation: (conversationId: string, newTitle: string) => void;
  onRequestDeleteConversation: (conversation: Conversation) => void;
  children: ReactNode;
}

export function AppLayout({
  activePage,
  onNavigate,
  onNewChat,
  theme,
  onThemeChange,
  documents,
  evaluationSummary,
  conversations,
  activeConversationId,
  onSelectConversation,
  onRenameConversation,
  onRequestDeleteConversation,
  children,
}: AppLayoutProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isXlViewport, setIsXlViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : true
  );
  const [desktopRightPanelOpen, setDesktopRightPanelOpen] = useState(true);
  const [drawerRightPanelOpen, setDrawerRightPanelOpen] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1280px)');
    const handleChange = (e: MediaQueryListEvent) => {
      setIsXlViewport(e.matches);
      if (e.matches) {
        setDrawerRightPanelOpen(false);
      }
    };
    setIsXlViewport(mq.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const isRightPanelOpen = isXlViewport
    ? desktopRightPanelOpen
    : drawerRightPanelOpen;

  const handleToggleRightPanel = () => {
    if (isXlViewport) {
      setDesktopRightPanelOpen((open) => !open);
    } else {
      setDrawerRightPanelOpen((open) => !open);
    }
  };

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[#FAF9FC] text-[#171526] dark:bg-[#0E0D14] dark:text-[#F3F1FA]">
      {/* Left Navigation Sidebar */}
      <Sidebar
        activePage={activePage}
        onNavigate={onNavigate}
        onNewChat={onNewChat}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        theme={theme}
        onThemeChange={onThemeChange}
      />

      {/* Center + Right Container */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Header
          activePage={activePage}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          rightPanelOpen={isRightPanelOpen}
          onToggleRightPanel={handleToggleRightPanel}
        />

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-[#FAF9FC] dark:bg-[#0E0D14]">
            {children}
          </main>

          <RightPanel
            documents={documents}
            evaluationSummary={evaluationSummary}
            conversations={conversations}
            activeConversationId={activeConversationId}
            onNavigate={onNavigate}
            onSelectConversation={onSelectConversation}
            onRenameConversation={onRenameConversation}
            onRequestDeleteConversation={onRequestDeleteConversation}
            desktopOpen={desktopRightPanelOpen}
            drawerOpen={drawerRightPanelOpen}
            onCloseDrawer={() => setDrawerRightPanelOpen(false)}
          />
        </div>
      </div>
    </div>
  );
}
