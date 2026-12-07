import React, { useMemo, useState } from 'react';
import { Bell, CheckCheck, ExternalLink, FileText, Layers, Menu, Search, ShieldCheck, X } from 'lucide-react';
import type {
  AppNotification,
  NavSection,
  ResearchBrief,
  SourceRecord,
} from '../types/verifica';

interface TopBarProps {
  onOpenMobileNav: () => void;
  activeBrief: ResearchBrief | null;
  savedBriefs: ResearchBrief[];
  notifications: AppNotification[];
  onMarkNotificationsRead: () => void;
  onNavigate: (nav: NavSection) => void;
  onSelectBrief: (brief: ResearchBrief) => void;
  onSelectSource: (source: SourceRecord) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  onOpenMobileNav,
  activeBrief,
  savedBriefs,
  notifications,
  onMarkNotificationsRead,
  onNavigate,
  onSelectBrief,
  onSelectSource,
}) => {
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return { briefs: [], sources: [], claims: [] };

    const allBriefs = [
      ...(activeBrief ? [activeBrief] : []),
      ...savedBriefs.filter((b) => b.id !== activeBrief?.id),
    ];

    const matchedBriefs = allBriefs
      .filter(
        (b) =>
          b.title.toLowerCase().includes(q) ||
          b.topic.toLowerCase().includes(q) ||
          b.category.toLowerCase().includes(q) ||
          b.geographicScope.toLowerCase().includes(q)
      )
      .slice(0, 4);

    const sourcesPool = activeBrief?.sources.filter((s) => s.retrievalStatus !== 'duplicate') || [];
    const matchedSources = sourcesPool
      .filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.publisher.toLowerCase().includes(q) ||
          s.domain.toLowerCase().includes(q)
      )
      .slice(0, 4);

    const claimsPool = activeBrief?.claims || [];
    const matchedClaims = claimsPool
      .filter((c) => c.text.toLowerCase().includes(q) || c.reasoning.toLowerCase().includes(q))
      .slice(0, 3);

    return { briefs: matchedBriefs, sources: matchedSources, claims: matchedClaims };
  }, [query, activeBrief, savedBriefs]);

  const hasResults =
    searchResults.briefs.length > 0 ||
    searchResults.sources.length > 0 ||
    searchResults.claims.length > 0;

  return (
    <header className="relative z-30 flex items-center justify-between gap-4 border-b border-[#DCE5F2]/80 bg-white/90 px-4 py-2 backdrop-blur-sm sm:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="inline-flex h-9 w-9 items-center justify-center rounded-[9px] border border-[#DCE5F2] bg-white text-[#0B234B] hover:bg-[#EAF2FF] lg:hidden"
        >
          <Menu className="h-4.5 w-4.5" />
        </button>

        <div className="hidden items-center gap-2 text-[12px] text-[#667085] sm:flex">
          <span className="font-medium text-[#0B234B]">BHASA Intelligence Suite</span>
          <span aria-hidden="true">·</span>
          <span>Evidence-First Market Briefs</span>
        </div>
      </div>

      {/* Right Global Controls */}
      <div className="flex flex-1 items-center justify-end gap-2.5 sm:flex-initial">
        {/* Global Search */}
        <div className="relative w-full max-w-[290px] sm:w-[270px]">
          <label htmlFor="global-search-input" className="sr-only">
            Search briefs, topics, or sources
          </label>
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#667085]" />
          <input
            id="global-search-input"
            type="text"
            value={query}
            onFocus={() => setSearchOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setSearchOpen(true);
            }}
            placeholder="Search briefs, topics, or sources..."
            className="h-8 w-full rounded-full border border-[#DCE5F2] bg-[#F5F7FC] pr-8 pl-8.5 text-[12.5px] text-[#101828] placeholder:text-[#667085] focus:border-[#175CD3] focus:bg-white focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSearchOpen(false);
              }}
              aria-label="Clear global search"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-0.5 text-[#667085] hover:text-[#101828]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {searchOpen && query.trim().length > 0 && (
            <div className="absolute right-0 left-0 mt-2 max-h-[360px] overflow-y-auto rounded-[12px] border border-[#DCE5F2] bg-white p-2 shadow-lg">
              {!hasResults ? (
                <p className="px-3 py-4 text-center text-[12.5px] text-[#667085]">
                  No matching briefs, sources, or claims found.
                </p>
              ) : (
                <div className="space-y-2">
                  {searchResults.briefs.length > 0 && (
                    <div>
                      <p className="px-2.5 py-1 text-[11px] font-semibold text-[#667085]">
                        Research Briefs
                      </p>
                      {searchResults.briefs.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            onSelectBrief(b);
                            onNavigate('workspace');
                            setSearchOpen(false);
                          }}
                          className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-[#EAF2FF]/70"
                        >
                          <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#175CD3]" />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-medium text-[#101828]">
                              {b.title}
                            </p>
                            <p className="truncate text-[11.5px] text-[#667085]">
                              {b.category} · {b.geographicScope}
                              {b.isDemo ? ' · Demo Fixture' : ''}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.sources.length > 0 && (
                    <div>
                      <p className="px-2.5 py-1 text-[11px] font-semibold text-[#667085]">
                        Sources
                      </p>
                      {searchResults.sources.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            onSelectSource(s);
                            setSearchOpen(false);
                          }}
                          className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-[#EAF2FF]/70"
                        >
                          <Layers className="mt-0.5 h-4 w-4 shrink-0 text-[#175CD3]" />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-medium text-[#101828]">
                              [{s.citationNumber}] {s.publisher} — {s.title}
                            </p>
                            <p className="truncate text-[11.5px] text-[#667085]">{s.domain}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.claims.length > 0 && (
                    <div>
                      <p className="px-2.5 py-1 text-[11px] font-semibold text-[#667085]">
                        Verified & Review Claims
                      </p>
                      {searchResults.claims.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            onNavigate('fact-checks');
                            setSearchOpen(false);
                          }}
                          className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-[#EAF2FF]/70"
                        >
                          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#175CD3]" />
                          <p className="line-clamp-2 text-[12.5px] text-[#101828]">{c.text}</p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Notifications Bell (Real events only) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((o) => !o);
              setProfileOpen(false);
            }}
            aria-label={`Notifications (${unreadCount} unread)`}
            className="relative inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE5F2] bg-white text-[#0B234B] transition-colors hover:bg-[#EAF2FF]"
          >
            <Bell className="h-3.5 w-3.5" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#D97706] px-1 text-[10px] font-semibold text-white">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-[310px] rounded-[12px] border border-[#DCE5F2] bg-white p-3 shadow-lg">
              <div className="flex items-center justify-between border-b border-[#DCE5F2] pb-2">
                <span className="text-[13px] font-semibold text-[#0B234B]">
                  Research Activity
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkNotificationsRead}
                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#175CD3] hover:underline"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark read
                  </button>
                )}
              </div>
              {notifications.length === 0 ? (
                <p className="py-5 text-center text-[12.5px] text-[#667085]">
                  No research or evaluation events recorded yet.
                </p>
              ) : (
                <ul className="mt-2 max-h-[260px] space-y-2 overflow-y-auto">
                  {notifications.map((n) => (
                    <li
                      key={n.id}
                      className={`rounded-lg border p-2.5 text-[12px] ${
                        n.read
                          ? 'border-[#DCE5F2]/70 bg-[#F5F7FC]/60'
                          : 'border-[#DCE5F2] bg-[#EAF2FF]/45'
                      }`}
                    >
                      <p className="font-semibold text-[#101828]">{n.title}</p>
                      <p className="mt-0.5 text-[#667085]">{n.message}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Workspace Profile Avatar */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((o) => !o);
              setNotifOpen(false);
            }}
            aria-label="Workspace profile menu"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#0B234B] text-[11.5px] font-semibold text-white ring-1 ring-[#DCE5F2] transition-colors hover:bg-[#175CD3]"
          >
            VA
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-[250px] rounded-[12px] border border-[#DCE5F2] bg-white p-3.5 shadow-lg">
              <p className="text-[13.5px] font-semibold text-[#0B234B]">Verifica Analyst</p>
              <p className="text-[12px] text-[#667085]">Market Intelligence Workspace</p>
              <div className="my-2.5 border-t border-[#DCE5F2]" />
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('settings');
                    setProfileOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[12.5px] text-[#101828] hover:bg-[#EAF2FF]"
                >
                  <span>Workspace Settings</span>
                  <ExternalLink className="h-3.5 w-3.5 text-[#667085]" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('help');
                    setProfileOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[12.5px] text-[#101828] hover:bg-[#EAF2FF]"
                >
                  <span>Methodology & Docs</span>
                  <ExternalLink className="h-3.5 w-3.5 text-[#667085]" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
