import React, { useEffect, useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { AnimatePresence, motion } from 'framer-motion';
import { HeroMovie, Movie, NavItem, Playlist, Profile } from '../../types';
import { requests } from '../../services/tmdb';
import { getUiPreferences, subscribeToUiPreferences, UiPreferences } from '../../lib/uiPreferences';
import { StudioThemeProvider } from './system/StudioThemeProvider';
import { StudioHeader, StudioBottomDock } from './layout/StudioHeader';
import { StudioHero } from './media/StudioHero';
import { StudioRow } from './media/StudioRow';
import { StudioMediaDrawer } from './media/StudioMediaDrawer';
import { StudioSearchOverlay } from './pages/StudioSearchOverlay';
import { StudioSettingsPage } from './pages/StudioSettingsPage';
import { StudioViewAllPage } from './pages/StudioViewAllPage';
import { StudioPlaylistDetailPage } from './pages/StudioPlaylistDetailPage';
import { StudioProfilePage } from './pages/StudioProfilePage';
import { StudioPageFrame } from './system/StudioPageFrame';
import { StudioPlaylistCard, StudioPlaylistsPage } from './pages/StudioPlaylistsPage';
import { ActivityPage } from '../ActivityPage';
import { MessagesPage } from '../MessagesPage';
import { AnnouncementsPage } from '../AnnouncementsPage';
import { StatsDashboard } from '../StatsDashboard';
import { StudioNewsPage } from './pages/StudioNewsPage';
import { StudioSportsPage } from './pages/StudioSportsPage';
import { StudioProviderRow } from './media/StudioProviderRow';
import { RequestsPage } from '../RequestsPage';
import { CuratorLabPage } from '../CuratorLabPage';
import { AnimePage } from '../AnimePage';
import { AsianDramaPage } from '../AsianDramaPage';
import { ForYouPage } from '../ForYouPage';
import type { OfflineDownloadGroup } from '../DownloadQuestPage';
import { StudioDownloadsPage } from './pages/StudioDownloadsPage';
import { StudioAddToPlaylistSheet } from './media/StudioAddToPlaylistSheet';
import { LatestTrailersByCountrySection } from '../LatestTrailersByCountrySection';
import type { ActivityFeedTab } from '../../hooks/useActivityFeed';
import type { CountryTrailerGroup } from '../../services/latestTrailers';
import type { OfflineDownloadEntry } from '../../types';
import { trackAnalyticsEvent } from '../../lib/analyticsEvents';
import { TubeFrame } from '../tube/TubeFrame';
import { feedTabs, TubeFeed } from '../tube/TubeFeed';
const StudioAdminDashboard = React.lazy(() => import('./pages/StudioAdminDashboard').then(module => ({ default: module.StudioAdminDashboard })));
const TubeDetails = React.lazy(() => import('../tube/TubeDetails').then(module => ({ default: module.TubeDetails })));

type ViewAllCategoryState = {
  title: string;
  fetchUrl?: string;
  movies?: Movie[];
  forcedMediaType?: 'movie' | 'tv';
};

export interface StudioShellProps {
  offlineDownloads?: OfflineDownloadEntry[] | null;
  onPlayOffline: (entry: OfflineDownloadEntry) => void;
  onPlaylistBack: () => void;
  activeTab: NavItem;
  setActiveTab: (tab: NavItem, params?: any) => void;
  isSearchOpen: boolean;
  closeSearch: () => void;
  openSearch: () => void;
  selectedMovie: Movie | null;
  closeDetail: () => void;
  selectedPlaylistId?: string;
  selectedProfileId?: string;
  selectedMessageConversationId?: string;
  selectedActivityTab: ActivityFeedTab;
  viewAllCategory: ViewAllCategoryState | null;
  closeViewAll: () => void;
  openViewAll: (category: ViewAllCategoryState) => void;
  playlistModalMovie: Movie | null;
  closePlaylistModal: () => void;
  openPlaylistModal: (movie: Movie) => void;
  heroMovie: HeroMovie | null;
  featuredMovies: Movie[];
  featuredPlaylists: Playlist[];
  communityTrending: Movie[];
  latestTrailerGroups: CountryTrailerGroup[];
  continueWatching: Movie[];
  canStream: boolean;
  profile?: Profile | null;
  messageUnreadCount: number;
  onMovieSelect: (movie: Movie) => void;
  onContinueWatchingSelect: (movie: Movie) => void;
  onPlay: (movie: Movie, season?: number, episode?: number) => void;
  onPlaylistSelect: (playlist: Playlist) => void;
  onNavigate: (page: string, params?: any) => void;
  onConversationChange: (conversationId?: string) => void;
  onOfflineGroupSelect: (group: OfflineDownloadGroup) => void;
  onSearchMovieSelect: (movie: Movie) => void;
}

const useStudioSmoothScroll = (preferences: UiPreferences, disabled: boolean) => {
  useEffect(() => {
    if (
      disabled
      || !preferences.smoothScroll
      || preferences.reduceMotion
      || !window.matchMedia('(pointer: fine)').matches
    ) return;

    let lenis: any;
    let frame = 0;
    let cancelled = false;

    import('lenis').then(({ default: Lenis }) => {
      if (cancelled) return;
      lenis = new Lenis({
        duration: 0.48,
        smoothWheel: true,
        wheelMultiplier: 1,
        prevent: (node: HTMLElement) => Boolean(node.closest('[data-studio-native-scroll="true"]')),
      });

      const raf = (time: number) => {
        if (!document.hidden) lenis?.raf(time);
        frame = window.requestAnimationFrame(raf);
      };

      frame = window.requestAnimationFrame(raf);
    });

    return () => {
      cancelled = true;
      if (frame) window.cancelAnimationFrame(frame);
      lenis?.destroy?.();
    };
  }, [disabled, preferences.reduceMotion, preferences.smoothScroll]);
};

export const StudioShell: React.FC<StudioShellProps> = (props) => {
  const [preferences, setPreferences] = useState<UiPreferences>(() => getUiPreferences());
  const drawerOpen = Boolean(props.selectedMovie);
  const [bottomFadeVisible, setBottomFadeVisible] = useState(!drawerOpen);
  const pageTransitionKey = [
    props.activeTab,
    props.selectedPlaylistId || '',
    props.selectedProfileId || '',
    props.viewAllCategory?.title || '',
  ].join(':');
  const tube = preferences.layoutMode === 'tube';
  useStudioSmoothScroll(preferences, tube || props.isSearchOpen || drawerOpen);

  useEffect(() => subscribeToUiPreferences(setPreferences), []);

  useEffect(() => {
    if (drawerOpen) {
      setBottomFadeVisible(false);
      return;
    }

    const timer = window.setTimeout(() => setBottomFadeVisible(true), 280);
    return () => window.clearTimeout(timer);
  }, [drawerOpen]);

  useEffect(() => {
    trackAnalyticsEvent({
      eventName: 'studio_page_viewed',
      eventCategory: 'navigation',
      payload: {
        activeTab: props.activeTab,
        selectedPlaylistId: props.selectedPlaylistId || null,
        selectedProfileId: props.selectedProfileId || null,
        viewAllTitle: props.viewAllCategory?.title || null,
        canStream: props.canStream,
      },
    });
  }, [pageTransitionKey, props.activeTab, props.canStream, props.selectedPlaylistId, props.selectedProfileId, props.viewAllCategory?.title]);

  const playTitle = (movie: Movie, season?: number, episode?: number) => {
    if (!props.canStream) return;
    trackAnalyticsEvent({
      eventName: 'play_requested',
      eventCategory: 'content',
      tmdbId: movie.id,
      mediaType: movie.mediaType === 'tv' ? 'tv' : 'movie',
      season: movie.mediaType === 'tv' ? (season ?? movie.season ?? 1) : undefined,
      episode: movie.mediaType === 'tv' ? (episode || movie.episode || 1) : undefined,
      payload: {
        title: movie.title,
        source: tube ? 'tube_theme' : 'studio_theme',
      },
      flush: true,
    });

    if (movie.mediaType === 'tv') {
      props.onPlay(movie, season ?? movie.season ?? 1, episode || movie.episode || 1);
      return;
    }

    props.onPlay(movie);
  };
  const studioPlay = props.canStream ? playTitle : undefined;
  const selectMovie = (movie: Movie) => {
    trackAnalyticsEvent({
      eventName: 'content_opened',
      eventCategory: 'content',
      tmdbId: movie.id,
      mediaType: movie.mediaType === 'tv' ? 'tv' : 'movie',
      payload: {
        title: movie.title,
        source: tube ? 'tube_theme' : 'studio_theme',
      },
    });
    props.onMovieSelect(movie);
  };
  const addToPlaylist = (movie: Movie) => {
    trackAnalyticsEvent({
      eventName: 'playlist_save_intent',
      eventCategory: 'playlist',
      tmdbId: movie.id,
      mediaType: movie.mediaType === 'tv' ? 'tv' : 'movie',
      payload: {
        title: movie.title,
        source: tube ? 'tube_theme' : 'studio_theme',
      },
    });
    props.openPlaylistModal(movie);
  };

  const homeRows = useMemo(() => [
    { title: 'Trending Now', fetchUrl: requests.fetchTrending },
    { title: 'Top Rated', fetchUrl: requests.fetchTopRated },
    { title: 'Action Blockbusters', fetchUrl: requests.fetchActionMovies },
    { title: 'Comedy Hits', fetchUrl: requests.fetchComedyMovies },
  ], []);

  const renderHome = () => (
    <>
      <StudioHero
        movie={props.heroMovie}
        onPlay={studioPlay}
        onInfo={selectMovie}
        onAddToPlaylist={addToPlaylist}
      />
      <div className="relative z-10 -mt-16 pb-20">
        {props.continueWatching.length > 0 && props.canStream && (
          <StudioRow
            title="Continue Watching"
            movies={props.continueWatching}
            variant="landscape"
            onMovieSelect={props.onContinueWatchingSelect}
            onPlay={props.onContinueWatchingSelect}
            onAddToPlaylist={addToPlaylist}
            onViewAll={() => props.openViewAll({ title: 'Continue Watching', movies: props.continueWatching })}
          />
        )}
        {props.canStream && (
          <>
            <StudioProviderRow mediaType="movie" onMovieSelect={selectMovie} onPlay={playTitle} onAddToPlaylist={addToPlaylist} />
            <StudioProviderRow mediaType="tv" onMovieSelect={selectMovie} onPlay={playTitle} onAddToPlaylist={addToPlaylist} />
          </>
        )}
        {props.featuredMovies.length > 0 && (
          <StudioRow
            title="Featured Movies"
            movies={props.featuredMovies}
            onMovieSelect={selectMovie}
            onPlay={studioPlay}
            onAddToPlaylist={addToPlaylist}
            onViewAll={() => props.openViewAll({ title: 'Featured Movies', movies: props.featuredMovies })}
          />
        )}
        {props.featuredPlaylists.length > 0 && (
          <div className="mx-auto max-w-[1500px] px-4 py-5 md:px-8">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-semibold tracking-tight text-white md:text-2xl">Featured Playlists</h2>
            </div>
            <div className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {props.featuredPlaylists.slice(0, 6).map(playlist => (
                <StudioPlaylistCard key={playlist.id} playlist={playlist} onClick={() => props.onPlaylistSelect(playlist)} />
              ))}
            </div>
          </div>
        )}
        {props.communityTrending.length > 0 && (
          <StudioRow
            title="Trending With Users"
            movies={props.communityTrending}
            onMovieSelect={selectMovie}
            onPlay={studioPlay}
            onAddToPlaylist={addToPlaylist}
            onViewAll={() => props.openViewAll({ title: 'Trending With Users', movies: props.communityTrending })}
          />
        )}
        <LatestTrailersByCountrySection groups={props.latestTrailerGroups} />
        {homeRows.map(row => (
          <StudioRow
            key={row.title}
            title={row.title}
            fetchUrl={row.fetchUrl}
            onMovieSelect={selectMovie}
            onPlay={studioPlay}
            onAddToPlaylist={addToPlaylist}
            onViewAll={() => props.openViewAll({ title: row.title, fetchUrl: row.fetchUrl })}
          />
        ))}
      </div>
    </>
  );

  const renderActivePage = () => {
    if (props.selectedPlaylistId && !(tube && props.viewAllCategory)) {
      return (
        <StudioPageFrame>
          <StudioPlaylistDetailPage
            playlistId={props.selectedPlaylistId}
            onMovieSelect={selectMovie}
            onBack={tube ? props.onPlaylistBack : () => props.setActiveTab(NavItem.DASHBOARD)}
            onPlay={studioPlay}
            onAddToPlaylist={addToPlaylist}
          />
        </StudioPageFrame>
      );
    }

    if (props.viewAllCategory) {
      return (
        <StudioPageFrame>
          <StudioViewAllPage
            title={props.viewAllCategory.title}
            fetchUrl={props.viewAllCategory.fetchUrl}
            initialMovies={props.viewAllCategory.movies}
            forcedMediaType={props.viewAllCategory.forcedMediaType}
            onBack={props.closeViewAll}
            onMovieSelect={!tube && props.viewAllCategory.title === 'Continue Watching' ? props.onContinueWatchingSelect : selectMovie}
            onPlay={props.canStream ? (props.viewAllCategory.title === 'Continue Watching' ? props.onContinueWatchingSelect : playTitle) : undefined}
            onAddToPlaylist={addToPlaylist}
          />
        </StudioPageFrame>
      );
    }

    if (tube && feedTabs.includes(props.activeTab)) {
      return <TubeFeed app={props} actions={{ onSelect: selectMovie, onPlay: studioPlay, onAddToPlaylist: addToPlaylist }} />;
    }

    switch (props.activeTab) {
      case NavItem.DASHBOARD:
        return renderHome();
      case NavItem.MOVIES:
        return (
          <StudioPageFrame title="Movies" subtitle="Browse">
            <StudioRow title="Now Playing" fetchUrl={requests.fetchNowPlaying} forcedMediaType="movie" onMovieSelect={selectMovie} onPlay={studioPlay} onAddToPlaylist={addToPlaylist} />
            <StudioRow title="Top Rated Movies" fetchUrl={requests.fetchTopRated} forcedMediaType="movie" onMovieSelect={selectMovie} onPlay={studioPlay} onAddToPlaylist={addToPlaylist} />
            <StudioRow title="Action" fetchUrl={requests.fetchActionMovies} forcedMediaType="movie" onMovieSelect={selectMovie} onPlay={studioPlay} onAddToPlaylist={addToPlaylist} />
          </StudioPageFrame>
        );
      case NavItem.SERIES:
        return (
          <StudioPageFrame title="Series" subtitle="Browse">
            <StudioRow title="Popular Series" fetchUrl={requests.fetchTvPopular} forcedMediaType="tv" onMovieSelect={selectMovie} onPlay={studioPlay} onAddToPlaylist={addToPlaylist} />
            <StudioRow title="Airing Today" fetchUrl={requests.fetchAiringToday} forcedMediaType="tv" onMovieSelect={selectMovie} onPlay={studioPlay} onAddToPlaylist={addToPlaylist} />
            <StudioRow title="On The Air" fetchUrl={requests.fetchOnTheAir} forcedMediaType="tv" onMovieSelect={selectMovie} onPlay={studioPlay} onAddToPlaylist={addToPlaylist} />
          </StudioPageFrame>
        );
      case NavItem.SETTINGS:
        return <StudioSettingsPage />;
      case NavItem.PLAYLISTS:
        return <StudioPageFrame><StudioPlaylistsPage onPlaylistSelect={props.onPlaylistSelect} /></StudioPageFrame>;
      case NavItem.PROFILE:
        return <StudioPageFrame><StudioProfilePage userId={props.selectedProfileId} onPlaylistSelect={props.onPlaylistSelect} onMovieSelect={props.onMovieSelect} /></StudioPageFrame>;
      case NavItem.ADMIN:
        return <React.Suspense fallback={<StudioPageFrame title="Admin"><p role="status">Loading…</p></StudioPageFrame>}><StudioAdminDashboard onNavigate={props.onNavigate} /></React.Suspense>;
      case NavItem.ACTIVITY:
        return <StudioPageFrame className="studio-classic-bridge"><ActivityPage onNavigate={props.onNavigate} initialTab={props.selectedActivityTab} /></StudioPageFrame>;
      case NavItem.MESSAGES:
        return <StudioPageFrame className="studio-messages-bridge max-w-none px-0 md:px-4"><MessagesPage tube={tube} onMovieSelect={props.onMovieSelect} initialConversationId={props.selectedMessageConversationId} onConversationChange={props.onConversationChange} /></StudioPageFrame>;
      case NavItem.ANNOUNCEMENTS:
        return <StudioPageFrame className="studio-classic-bridge"><AnnouncementsPage /></StudioPageFrame>;
      case NavItem.STATS:
        return <StudioPageFrame className="studio-classic-bridge">{props.canStream ? <StatsDashboard /> : null}</StudioPageFrame>;
      case NavItem.NEWS:
        return <StudioNewsPage onMovieSelect={props.onMovieSelect} />;
      case NavItem.SPORTS:
        return props.canStream ? <StudioSportsPage canStream={props.canStream} /> : renderHome();
      case NavItem.REQUESTS:
        return <StudioPageFrame className="studio-classic-bridge">{props.canStream ? <RequestsPage /> : null}</StudioPageFrame>;
      case NavItem.CURATOR:
        return <StudioPageFrame className="studio-classic-bridge"><CuratorLabPage onAddToPlaylist={addToPlaylist} onMovieSelect={props.onMovieSelect} onPlaylistSelect={props.onPlaylistSelect} /></StudioPageFrame>;
      case NavItem.ANIME:
        return <StudioPageFrame className="studio-classic-bridge"><AnimePage onMovieSelect={props.onMovieSelect} onViewAll={props.openViewAll} /></StudioPageFrame>;
      case NavItem.ASIAN_DRAMA:
        return <StudioPageFrame className="studio-classic-bridge"><AsianDramaPage onMovieSelect={props.onMovieSelect} onViewAll={props.openViewAll} /></StudioPageFrame>;
      case NavItem.FOR_YOU:
        return <StudioPageFrame className="studio-classic-bridge"><ForYouPage onMovieSelect={props.onMovieSelect} /></StudioPageFrame>;
      case NavItem.DOWNLOAD_QUEST:
        return <StudioDownloadsPage onSelectGroup={props.onOfflineGroupSelect} />;
      default:
        return renderHome();
    }
  };

  if (tube) {
    return (
      <StudioThemeProvider>
        <TubeFrame app={props}>
          <div key={pageTransitionKey} className="tube-page">{renderActivePage()}</div>
        </TubeFrame>
        {props.selectedMovie && (
          <React.Suspense fallback={<div role="status" className="tube-watch tube-empty">Opening title…</div>}>
            <TubeDetails key={`${props.selectedMovie.mediaType}-${props.selectedMovie.id}`} app={props}
              movie={props.selectedMovie} onPlay={studioPlay} onSelect={selectMovie} onAddToPlaylist={addToPlaylist} />
          </React.Suspense>
        )}
        {props.playlistModalMovie && (
          <Dialog.Root open onOpenChange={open => { if (!open) props.closePlaylistModal(); }}>
            <Dialog.Content className="tube-save" aria-describedby={undefined}>
              <Dialog.Title className="sr-only">Save to playlist</Dialog.Title>
              <StudioAddToPlaylistSheet movie={props.playlistModalMovie} onClose={props.closePlaylistModal} />
            </Dialog.Content>
          </Dialog.Root>
        )}
      </StudioThemeProvider>
    );
  }

  return (
    <StudioThemeProvider>
      <div className="min-h-screen overflow-x-hidden bg-black pb-20 selection:bg-white selection:text-black md:pb-0">
        <StudioHeader
          activeTab={props.activeTab}
          setActiveTab={props.setActiveTab}
          onSearchClick={props.openSearch}
          messageUnreadCount={props.messageUnreadCount}
          profile={props.profile}
          canStream={props.canStream}
        />
        <StudioBottomDock activeTab={props.activeTab} setActiveTab={props.setActiveTab} messageUnreadCount={props.messageUnreadCount} />

        <main className={drawerOpen ? 'studio-shell-main studio-shell-main--drawer-open' : 'studio-shell-main'}>
          <AnimatePresence mode="sync" initial={false}>
            <motion.div
              key={pageTransitionKey}
              initial={preferences.reduceMotion ? false : { opacity: 0.96 }}
              animate={{ opacity: 1 }}
              exit={preferences.reduceMotion ? { opacity: 0 } : { opacity: 0.96 }}
              transition={{ duration: preferences.reduceMotion ? 0 : 0.08, ease: 'linear' }}
            >
              {renderActivePage()}
            </motion.div>
          </AnimatePresence>
        </main>

        <StudioMediaDrawer
          movie={props.selectedMovie}
          open={drawerOpen}
          onOpenChange={(open) => {
            if (!open) props.closeDetail();
          }}
          onPlay={studioPlay}
          onAddToPlaylist={addToPlaylist}
          onMovieSelect={selectMovie}
        />

        {props.isSearchOpen && (
          <StudioSearchOverlay onClose={props.closeSearch} onMovieSelect={props.onSearchMovieSelect} onNavigate={props.onNavigate} />
        )}

        {props.playlistModalMovie && (
          <StudioAddToPlaylistSheet movie={props.playlistModalMovie} onClose={props.closePlaylistModal} />
        )}

        <div
          className={`pointer-events-none fixed inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black to-transparent transition-opacity duration-300 ease-out ${
            bottomFadeVisible ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </div>
    </StudioThemeProvider>
  );
};
