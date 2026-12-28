import React, { useEffect, useRef, useState } from 'react';
import { Bell, ChartColumn, ChevronRight, CircleUserRound, Clapperboard, Compass, Download, Globe2, History, Home, ListVideo, Menu, MessagesSquare, MessageSquarePlus, Newspaper, PanelsTopLeft, Search, Settings, Shield, Sparkles, Trophy, Tv, WandSparkles, X, type LucideIcon } from 'lucide-react';
import { NavItem as Tab } from '../../types';
import { Wordmark, hasCustomWindowBar } from '../DesktopWindowBar';
import { DesktopUpdate } from './DesktopUpdate';
import { getDisplayName } from '../../lib/displayName';
import { SocialService } from '../../lib/social';
import type { StudioShellProps } from '../studio/StudioShell';
import { StudioSearchPage } from '../studio/pages/StudioSearchPage';
import { StudioDropdownRoot, StudioDropdownTrigger, StudioDropdownContent, StudioDropdownItem } from '../studio/system/StudioControls';

type Link = [Tab, LucideIcon, string?];
const groups: [string, Link[]][] = [
  ['', [[Tab.DASHBOARD, Home, 'Home'], [Tab.FOR_YOU, Sparkles], [Tab.PLAYLISTS, ListVideo]]],
  ['Explore', [[Tab.MOVIES, Clapperboard], [Tab.SERIES, Tv], [Tab.ANIME, PanelsTopLeft], [Tab.ASIAN_DRAMA, Globe2], [Tab.SPORTS, Trophy], [Tab.NEWS, Newspaper, 'New releases']]],
  ['You', [[Tab.PROFILE, CircleUserRound, 'Your profile'], [Tab.DOWNLOAD_QUEST, Download, 'Downloads'], [Tab.STATS, ChartColumn], [Tab.CURATOR, WandSparkles]]],
  ['Community', [[Tab.MESSAGES, MessagesSquare], [Tab.ACTIVITY, Bell], [Tab.REQUESTS, MessageSquarePlus], [Tab.ANNOUNCEMENTS, Compass]]],
  ['', [[Tab.SETTINGS, Settings], [Tab.ADMIN, Shield]]],
];
const dock: Link[] = [[Tab.DASHBOARD, Home, 'Home'], [Tab.MOVIES, Clapperboard], [Tab.SERIES, Tv], [Tab.PLAYLISTS, ListVideo], [Tab.PROFILE, CircleUserRound, 'You']];

export function TubeFrame({ app, children }: { app: StudioShellProps; children: React.ReactNode }) {
  const [compact, setCompact] = useState(() => {
    try { return localStorage.getItem('tubeCompact') === 'true'; } catch { return false; }
  });
  const [watchExpanded, setWatchExpanded] = useState(false);
  const narrowRail = app.selectedMovie ? !watchExpanded : compact;
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState(0);
  const searchBox = useRef<HTMLDivElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 1180px)').matches);
  const drawer = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [unread, setUnread] = useState(0);
  const profileId = app.profile?.id;
  const readingActivity = app.activeTab === Tab.ACTIVITY;
  useEffect(() => {
    let live = true;
    if (!profileId || readingActivity) setUnread(0);
    else void SocialService.getNotifications(profileId).then(items => {
      if (live) setUnread(items.filter(item => !item.is_read && item.type !== 'direct_message').length);
    }).catch(() => { if (live) setUnread(0); });
    return () => { live = false; };
  }, [profileId, readingActivity]);
  const name = getDisplayName(app.profile?.username);
  const [search, setSearch] = useState(false);
  const openSearch = () => setSearch(true);
  const closeSearch = () => setSearch(false);
  const current = app.selectedMovie || app.selectedPlaylistId || app.viewAllCategory ? null : app.activeTab;
  const page = app.viewAllCategory ? 'Collection' : app.selectedPlaylistId ? 'Playlist' : app.activeTab;
  const go = (tab: Tab) => {
    closeSearch();
    setQuery('');
    drawer.current?.close();
    if (tab === current && !app.selectedProfileId) window.scrollTo(0, 0);
    app.setActiveTab(tab);
  };
  useEffect(() => {
    if (search) input.current?.focus();
    else {
      setSubmitted(0);
      input.current?.blur();
    }
  }, [search]);
  useEffect(() => {
    const shortcuts = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || drawer.current?.open ||
          app.playlistModalMovie || document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]')) return;
      if (event.key === 'Escape' && search) closeSearch();
      if (event.key === '/' && !(event.target as HTMLElement).closest('input,textarea,select,[contenteditable]')) {
        event.preventDefault();
        if (!search) openSearch();
        input.current?.focus();
      }
    };
    document.addEventListener('keydown', shortcuts);
    return () => document.removeEventListener('keydown', shortcuts);
  }, [search, app.selectedMovie, app.playlistModalMovie]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1180px)');
    const resize = () => {
      setWide(desktop.matches);
      if (desktop.matches) drawer.current?.close();
    };
    desktop.addEventListener('change', resize);
    return () => desktop.removeEventListener('change', resize);
  }, []);

  useEffect(() => {
    if (!search || app.playlistModalMovie) return;
    const dismiss = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || searchBox.current?.contains(event.target)) return;
      if (event.target.closest('[aria-label="Open search"]')) return;
      closeSearch();
    };
    document.addEventListener('click', dismiss);
    return () => document.removeEventListener('click', dismiss);
  }, [search, app.selectedMovie, app.playlistModalMovie]);

  const link = ([tab, Icon, label = tab]: Link) => {
    if ((tab === Tab.ADMIN && app.profile?.role !== 'admin') ||
        (tab === Tab.DOWNLOAD_QUEST && !window.desktop?.isDesktop) ||
        ([Tab.STATS, Tab.SPORTS, Tab.REQUESTS].includes(tab) && !app.canStream)) return null;
    return <button key={tab} aria-label={label} title={label} aria-current={current === tab ? 'page' : undefined} onClick={() => go(tab)}>
      <Icon size={21} strokeWidth={current === tab ? 2.4 : 1.7} /><span>{label}</span>
      {tab === Tab.MESSAGES && app.messageUnreadCount > 0 && <b>{app.messageUnreadCount}</b>}
    </button>;
  };
  const links = <nav className="tube-links" aria-label="Browse">
    {groups.map(([title, items], index) => <section key={index}>
      {title && <h2>{title}</h2>}
      {title === 'You' && app.canStream && <button aria-label="Continue watching" title="Continue watching" onClick={() => {
        closeSearch();
        drawer.current?.close();
        app.openViewAll({ title: 'Continue Watching', movies: app.continueWatching });
      }}><History size={21} /><span>Continue watching</span></button>}
      {items.map(link)}
    </section>)}
  </nav>;
  return <div className="tube-frame" data-compact={narrowRail} data-search={search}>
    <header className="tube-bar tube-frost">
      <div className="tube-start">
        <button className="tube-icon" aria-label="Navigation menu" aria-expanded={wide ? !narrowRail : drawerOpen}
          onClick={() => {
            if (wide && app.selectedMovie) setWatchExpanded(!watchExpanded);
            else if (wide) {
              try { localStorage.setItem('tubeCompact', String(!compact)); } catch { /* Storage unavailable */ }
              setCompact(!compact);
            }
            else { drawer.current?.showModal(); setDrawerOpen(true); }
          }}>
          <Menu size={23} />
        </button>
        {!hasCustomWindowBar && <Wordmark />}
      </div>
      <div className="tube-find" ref={searchBox} onKeyDown={event => {
        if (!search || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
        const items = Array.from(searchBox.current.querySelectorAll<HTMLButtonElement>('.tube-search-result, .tube-suggestions button'));
        if (!items.length) return;
        event.preventDefault();
        const index = items.indexOf(document.activeElement as HTMLButtonElement);
        const next = event.key === 'ArrowDown' ? index + 1 : index < 0 ? items.length - 1 : index - 1;
        (items[next] || input.current)?.focus();
      }}>
        <form role="search" onSubmit={event => {
          event.preventDefault();
          if (!search) openSearch();
          setSubmitted(value => value + 1);
          input.current?.focus();
        }}>
          <input ref={input} placeholder="Search movies and series" autoComplete="off" aria-keyshortcuts="/" aria-label="Search movies and series" value={query}
            onFocus={() => { if (!search) openSearch(); }}
            onChange={event => { setQuery(event.target.value); if (!search) openSearch(); }} />
          {query && <button type="button" className="tube-icon" aria-label="Clear search" onClick={() => { setQuery(''); input.current?.focus(); }}><X size={20} /></button>}
          <button aria-label="Search" className="tube-submit"><Search size={21} /></button>
        </form>
        {search && <button className="tube-icon tube-dismiss-search" type="button" aria-label="Close search" onClick={closeSearch}><X size={21} /></button>}
        {search && <div className="tube-results">
          <StudioSearchPage onClose={closeSearch} onMovieSelect={movie => { closeSearch(); app.onMovieSelect(movie); }}
            inline={{ query, setQuery, submitted }} />
        </div>}
      </div>
      <div className="tube-actions">
        <button className="tube-icon tube-mobile-search" aria-label="Open search" onClick={openSearch}><Search size={22} /></button>
        <DesktopUpdate />
        <button className="tube-icon" aria-label={`Messages, ${app.messageUnreadCount} unread`} onClick={() => go(Tab.MESSAGES)}><MessagesSquare size={21} />{app.messageUnreadCount > 0 && <b>{Math.min(99, app.messageUnreadCount)}</b>}</button>
        <button className="tube-icon" aria-label={`Activity, ${unread} unread`} onClick={() => go(Tab.ACTIVITY)}><Bell size={22} />{unread > 0 && <b>{Math.min(99, unread)}</b>}</button>
        <StudioDropdownRoot>
          <StudioDropdownTrigger asChild><button className="tube-avatar" aria-label="Account menu">
            {app.profile?.avatar_url ? <img src={app.profile.avatar_url} alt="" /> : name[0].toUpperCase()}
          </button></StudioDropdownTrigger>
          <StudioDropdownContent className="tube-menu" collisionPadding={12}>
            <StudioDropdownItem onSelect={() => go(Tab.PROFILE)}><CircleUserRound size={19} /><span className="truncate">{name}</span><ChevronRight className="ml-auto" size={16} /></StudioDropdownItem>
            <StudioDropdownItem onSelect={() => go(Tab.PLAYLISTS)}><ListVideo size={19} />Playlists</StudioDropdownItem>
            <StudioDropdownItem onSelect={() => go(Tab.SETTINGS)}><Settings size={19} />Settings</StudioDropdownItem>
          </StudioDropdownContent>
        </StudioDropdownRoot>
      </div>
    </header>
    <aside className="tube-sidebar">{links}</aside>
    <dialog ref={drawer} onClose={() => setDrawerOpen(false)} className="tube-drawer tube-frost" aria-label="Navigation" onClick={event => {
      if (event.target === drawer.current && event.clientX > drawer.current.getBoundingClientRect().right) drawer.current.close();
    }}>
      <div className="tube-start"><button className="tube-icon" aria-label="Close menu" onClick={() => drawer.current?.close()}><X size={22} /></button><Wordmark /></div>
      {links}
    </dialog>
    <nav className="tube-dock tube-frost" aria-label="Main">{dock.map(link)}</nav>
    <main className="tube-content" data-page={app.selectedMovie ? 'Watch' : page}>{children}</main>
  </div>;
}
