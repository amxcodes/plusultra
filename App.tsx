import React, { useState, useEffect, useRef } from 'react';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { AnimePage } from './components/AnimePage';
import { Row } from './components/Row';
import { HeroMovie, Movie, NavItem, Notification, Playlist } from './types';
import { TmdbService, requests } from './services/tmdb';
import { DesktopWindowBar, hasCustomWindowBar } from './components/DesktopWindowBar';
import { useWatchHistory } from './components/useWatchHistory';
import { ErrorBoundary } from './components/ErrorBoundary';

import { CategoryRow } from './components/CategoryRow';
import { AsianDramaPage } from './components/AsianDramaPage';

import { Footer } from './components/Footer';
import { AuthProvider, useAuth } from './lib/AuthContext';
import { AuthPage } from './components/AuthPage';

import { SocialService } from './lib/social';
import { ToastProvider } from './lib/ToastContext';
import { ConfirmProvider } from './lib/ConfirmContext';
import { PlaylistRow } from './components/PlaylistRow';
import { AddToPlaylistModal } from './components/AddToPlaylistModal';
import { AnnouncementsPage } from './components/AnnouncementsPage';
import { ViewAllPage } from './components/ViewAllPage';
import { ActivityPage } from './components/ActivityPage';
import { PlaylistsPage } from './components/PlaylistsPage';
import { NewsFeed } from './components/NewsFeed';
import { MobileNavbar } from './components/MobileNavbar';
import { MobileMenu } from './components/MobileMenu';
import { MobileHome } from './components/MobileHome';

import { GuestAccessPage } from './components/GuestAccessPage';
import { GuestExpiredPage } from './components/GuestExpiredPage';
import { isGuestExpired } from './lib/guestAccess';
import { DownloadQuestPage, type OfflineDownloadGroup } from './components/DownloadQuestPage';
import { LatestTrailersByCountrySection } from './components/LatestTrailersByCountrySection';
import { LatestTrailersService, type CountryTrailerGroup } from './services/latestTrailers';
import type { OfflineDownloadEntry } from './types';
import { setActivityMode, type ActivityMode } from './lib/activityTracking';
import type { ActivityFeedTab } from './hooks/useActivityFeed';
import { getUiPreferences, subscribeToUiPreferences, UiPreferences } from './lib/uiPreferences';
import { similarTitles } from './services/similarTitles';
import { StudioShell } from './components/studio/StudioShell';
import { StudioThemeProvider } from './components/studio/system/StudioThemeProvider';

type ViewAllCategoryState = {
  title: string;
  fetchUrl?: string;
  movies?: Movie[];
  forcedMediaType?: 'movie' | 'tv';
};

const MovieDetail = React.lazy(() => import('./components/MovieDetail').then(module => ({ default: module.MovieDetail })));
const ProfilePage = React.lazy(() => import('./components/ProfilePage').then(module => ({ default: module.ProfilePage })));
const MobileProfilePage = React.lazy(() => import('./components/MobileProfilePage').then(module => ({ default: module.MobileProfilePage })));
const SettingsPage = React.lazy(() => import('./components/SettingsPage').then(module => ({ default: module.SettingsPage })));
const MobileSettingsPage = React.lazy(() => import('./components/MobileSettingsPage').then(module => ({ default: module.MobileSettingsPage })));
const SearchPage = React.lazy(() => import('./components/SearchPage').then(module => ({ default: module.SearchPage })));
const MobileSearchPage = React.lazy(() => import('./components/MobileSearchPage').then(module => ({ default: module.MobileSearchPage })));
const PlaylistPage = React.lazy(() => import('./components/PlaylistPage').then(module => ({ default: module.PlaylistPage })));
const MobileActivityPage = React.lazy(() => import('./components/MobileActivityPage').then(module => ({ default: module.MobileActivityPage })));
const MobileNewsPage = React.lazy(() => import('./components/MobileNewsPage').then(module => ({ default: module.MobileNewsPage })));
const MobileAnnouncementsPage = React.lazy(() => import('./components/MobileAnnouncementsPage').then(module => ({ default: module.MobileAnnouncementsPage })));
const MobileStatsDashboard = React.lazy(() => import('./components/MobileStatsDashboard').then(module => ({ default: module.MobileStatsDashboard })));
const MobileViewAllPage = React.lazy(() => import('./components/MobileViewAllPage').then(module => ({ default: module.MobileViewAllPage })));
const MobileAddToPlaylistModal = React.lazy(() => import('./components/MobileAddToPlaylistModal').then(module => ({ default: module.MobileAddToPlaylistModal })));
const ForYouPage = React.lazy(() => import('./components/ForYouPage').then(module => ({ default: module.ForYouPage })));
const MessagesPage = React.lazy(() => import('./components/MessagesPage').then(module => ({ default: module.MessagesPage })));
const CuratorLabPage = React.lazy(() => import('./components/CuratorLabPage').then(module => ({ default: module.CuratorLabPage })));
const RequestsPage = React.lazy(() => import('./components/RequestsPage').then(module => ({ default: module.RequestsPage })));
const StatsDashboard = React.lazy(() => import('./components/StatsDashboard').then(module => ({ default: module.StatsDashboard })));
const PlayerPage = React.lazy(() => import('./components/PlayerPage').then(module => ({ default: module.PlayerPage })));
const AdminDashboard = React.lazy(() => import('./components/AdminDashboard').then(module => ({ default: module.AdminDashboard })));
const MobileAdminDashboard = React.lazy(() => import('./components/MobileAdminDashboard').then(module => ({ default: module.MobileAdminDashboard })));

type PlayerState = {
  movie: Movie;
  season?: number;
  episode?: number;
};

type NavigationSnapshot = {
  activeTab: NavItem;
  isSearchOpen: boolean;
  isMobileMenuOpen: boolean;
  selectedMovie: Movie | null;
  selectedOfflineDownloads: OfflineDownloadEntry[] | null;
  offlinePlaybackUrl: string | null;
  selectedMessageConversationId?: string;
  selectedProfileId?: string;
  selectedPlaylistId?: string;
  playlistModalMovie: Movie | null;
  viewAllCategory: ViewAllCategoryState | null;
  playerState: PlayerState | null;
};

type AppHistoryState = {
  __streamNav: true;
  index: number;
  snapshot: NavigationSnapshot;
};

const isAppHistoryState = (state: unknown): state is AppHistoryState => {
  if (!state || typeof state !== 'object') return false;
  return '__streamNav' in state && (state as AppHistoryState).__streamNav === true;
};

const getGuestTokenFromPath = () => {
  if (typeof window === 'undefined') return null;
  const match = window.location.pathname.match(/^\/guest\/([^/?#]+)/);
  return match ? decodeURIComponent(match[1]) : null;
};

function StreamApp() {
  const { user, loading, profile, signOut } = useAuth();
  const canStream = profile?.can_stream || profile?.role === 'admin';
  const guestToken = getGuestTokenFromPath();
  const [guestExpiryNow, setGuestExpiryNow] = useState(() => Date.now());
  const guestExpired = isGuestExpired(profile, guestExpiryNow);
  const [messageUnreadCount, setMessageUnreadCount] = useState(0);
  const [uiPreferences, setUiPreferences] = useState<UiPreferences>(() => getUiPreferences());

  useEffect(() => subscribeToUiPreferences(setUiPreferences), []);

  useEffect(() => {
    if (profile?.account_kind !== 'guest' || !profile.guest_expires_at) return;

    const expiresAt = new Date(profile.guest_expires_at).getTime();
    if (!Number.isFinite(expiresAt)) return;
    if (expiresAt <= Date.now()) {
      setGuestExpiryNow(Date.now());
      return;
    }

    const timeout = window.setTimeout(() => {
      setGuestExpiryNow(Date.now());
    }, expiresAt - Date.now() + 50);

    return () => window.clearTimeout(timeout);
  }, [profile?.account_kind, profile?.guest_expires_at]);

  const [activeTab, setActiveTab] = useState<NavItem>(NavItem.DASHBOARD);

  useEffect(() => {
    if (!user?.id) {
      setMessageUnreadCount(0);
      return;
    }

    let isMounted = true;

    const refreshUnreadMessages = async () => {
      const count = await SocialService.getUnreadDirectMessageCount(user.id);
      if (isMounted) {
        setMessageUnreadCount(count);
      }
    };

    void refreshUnreadMessages();
    const unsubscribeInbox = SocialService.subscribeToInbox(user.id, () => {
      void refreshUnreadMessages();
    });
    const unsubscribeUnreadCount = SocialService.subscribeToUnreadDirectMessageCount(user.id, () => {
      void refreshUnreadMessages();
    });

    return () => {
      isMounted = false;
      unsubscribeInbox();
      unsubscribeUnreadCount();
    };
  }, [user?.id]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeTab]);

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);
  const [selectedOfflineDownloads, setSelectedOfflineDownloads] = useState<OfflineDownloadEntry[] | null>(null);
  const [offlinePlaybackUrl, setOfflinePlaybackUrl] = useState<string | null>(null);
  const [selectedMessageConversationId, setSelectedMessageConversationId] = useState<string | undefined>(undefined);
  const [selectedProfileId, setSelectedProfileId] = useState<string | undefined>(undefined);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | undefined>(undefined);
  const [selectedActivityTab, setSelectedActivityTab] = useState<ActivityFeedTab>('notifications');
  const [playlistModalMovie, setPlaylistModalMovie] = useState<Movie | null>(null);
  const [viewAllCategory, setViewAllCategory] = useState<ViewAllCategoryState | null>(null);
  const activeTabRef = useRef(activeTab);
  const selectedConversationRef = useRef<string | undefined>(selectedMessageConversationId);
  const handledDirectNotificationIdsRef = useRef(new Set<string>());

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    selectedConversationRef.current = selectedMessageConversationId;
  }, [selectedMessageConversationId]);

  useEffect(() => {
    if (!user?.id) return;

    const unsubscribe = SocialService.subscribeToDirectMessageNotifications(user.id, async (notification: Notification) => {
      if (handledDirectNotificationIdsRef.current.has(notification.id)) {
        return;
      }

      handledDirectNotificationIdsRef.current.add(notification.id);
      if (handledDirectNotificationIdsRef.current.size > 100) {
        const oldestId = handledDirectNotificationIdsRef.current.values().next().value;
        if (oldestId) {
          handledDirectNotificationIdsRef.current.delete(oldestId);
        }
      }

      const conversationId = notification.data?.conversation_id as string | undefined;
      const isThreadVisible = (
        activeTabRef.current === NavItem.MESSAGES &&
        selectedConversationRef.current === conversationId &&
        !document.hidden
      );

      if (isThreadVisible) {
        return;
      }

      const actorName = notification.data?.actor_username || notification.title || 'New message';
      const body = notification.message || 'You received a new message.';

      await SocialService.showDesktopNotification(actorName, body).catch(() => ({ ok: false }));
      await SocialService.showBrowserNotification(actorName, {
        body,
        tag: conversationId || notification.id,
        onClick: () => {
          setSelectedMessageConversationId(conversationId);
          setActiveTab(NavItem.MESSAGES);
        },
      }).catch(() => null);
    });

    return () => unsubscribe();
  }, [user?.id]);

  // Data State
  const [heroMovie, setHeroMovie] = useState<HeroMovie | null>(null);
  const [featuredMovies, setFeaturedMovies] = useState<Movie[]>([]);
  const [featuredPlaylists, setFeaturedPlaylists] = useState<Playlist[]>([]);
  const [communityTrending, setCommunityTrending] = useState<Movie[]>([]);
  const [latestTrailerGroups, setLatestTrailerGroups] = useState<CountryTrailerGroup[]>([]);
  const { getContinueWatching, history } = useWatchHistory();
  const [matches, setMatches] = useState<Movie[]>([]);
  const recent = Object.values(history).filter(item => item.time >= 10)
    .sort((a, b) => b.lastUpdated - a.lastUpdated);
  const watchedKeys = recent.map(item => item.type + '-' + item.tmdbId).join(',');
  const includeMatches = canStream && uiPreferences.layoutMode !== 'classic';
  useEffect(() => {
    let live = true;
    setMatches([]);
    if (!includeMatches || !watchedKeys) return;
    const seen = new Set(watchedKeys.split(','));
    const seeds = recent.slice(0, 2);
    void Promise.all(seeds.map(item => similarTitles({
      id: Number(item.tmdbId), title: item.title || '', mediaType: item.type,
    }, seen))).then(groups => {
      if (live) setMatches(Array.from({ length: 5 }, (_, i) => groups.map(group => group[i])).flat().filter(Boolean));
    });
    return () => { live = false; };
  }, [watchedKeys, includeMatches, user?.id]);
  const [continueWatching, setContinueWatching] = useState<Movie[]>([]);

  // Load Hero and Initial Data
  useEffect(() => {
    if (loading) return;

    const loadData = async () => {
      // 1. Hero Data - Load basic info immediately, details in background
      const trending = uiPreferences.layoutMode === 'tube' ? [] : await TmdbService.getTrending();
      if (trending.length > 0) {
        const random = trending[Math.floor(Math.random() * trending.length)];

        // Set basic hero immediately (unblocks render)
        setHeroMovie({
          ...random,
          tagline: "",
          genre: random.genre || [],
          duration: "",
          director: "",
          cast: []
        } as HeroMovie);

        // Fetch detailed info in background (non-blocking)
        TmdbService.getDetails(random.id.toString(), random.mediaType || 'movie')
          .then(details => {
            setHeroMovie(prev => prev ? {
              ...prev,
              ...details,
              tagline: details.tagline || "",
              genre: details.genre || prev.genre || [],
              duration: details.duration || "",
              director: details.director || "",
              cast: details.cast || []
            } as HeroMovie : null);
          })
          .catch(err => console.error("Failed to load hero details:", err));
      }

      // 2. Featured Content (runs in parallel with hero basic data)
      try {
        const [fMovies, fPlaylists, trendingWithUsers] = await Promise.all([
          SocialService.getFeaturedMovies(),
          SocialService.getFeaturedPlaylists(),
          user?.id ? SocialService.getCommunityTrendingTitles(12) : Promise.resolve([]),
        ]);

        // Map featured movies metadata to Movie objects
        setFeaturedMovies((fMovies as any[]).map((m: any) => ({
          ...m.metadata,
          // Ensure ID is number as Component expects
          id: parseInt(m.tmdb_id),
          mediaType: m.media_type
        })));
        setFeaturedPlaylists(fPlaylists as Playlist[]);
        setCommunityTrending(trendingWithUsers as Movie[]);
      } catch (e) {
        console.error("Failed to load featured content", e);
      }
    };
    loadData();
  }, [loading, user?.id, uiPreferences.layoutMode]);

  useEffect(() => {
    if (loading) return;

    let cancelled = false;

    LatestTrailersService.getLatestTrailersByCountries()
      .then(groups => {
        if (!cancelled) {
          setLatestTrailerGroups(groups);
        }
      })
      .catch(err => {
        if (!cancelled) {
          console.error("Failed to load latest trailers by country", err);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [loading]);

  // Hydrate Continue Watching from History
  useEffect(() => {
    if (activeTab === NavItem.DASHBOARD || uiPreferences.layoutMode !== 'classic') {
      const items = getContinueWatching();
      const mappedItems = items.map(item => {
        // Calculate progress with fallback for unknown durations
        let progress = 0;
        if (item.duration > 0) {
          // Known duration: use exact calculation
          progress = item.time / item.duration;
        } else if (item.time > 0) {
          // Unknown duration: estimate based on typical lengths
          // Movies ~90min, TV episodes ~45min
          const estimatedDuration = item.type === 'movie' ? 90 * 60 : 45 * 60;
          progress = Math.min(item.time / estimatedDuration, 0.95); // Cap at 95%
        }

        // Determine best image
        // prioritizing 16:9 images for continue watching cards
        const image = item.episodeImage || item.backdropUrl || item.posterPath || "";

        // Ensure imageUrl is fully qualified if it's a relative path (though usually they are full URLs or TMDB paths)
        // Note: Our history saves them as full strings usually, but if relying on TMDB paths:
        const finalImage = image.startsWith('/') ? `https://image.tmdb.org/t/p/w500${image}` : image;

        return {
          ...item,
          id: parseInt(item.tmdbId),
          title: item.title || "Untitled",
          imageUrl: finalImage, // Critical fix for thumbnails
          year: item.year, // Don't fallback to current year for historical content
          match: item.voteAverage || 0,
          mediaType: item.type,
          progress, // For ContinueWatchingCard
          timeLeft: item.duration > 0 ? item.duration - item.time : 0
        } as unknown as Movie;
      });
      setContinueWatching(mappedItems);
    }
  }, [getContinueWatching, activeTab, uiPreferences.layoutMode]);

  // Player State
  const [playerState, setPlayerState] = useState<PlayerState | null>(null);
  // A live stream belongs to this session. History can restore a page, never a stopped stream.
  const [stream, setStream] = useState<(PlayerState & { offlineUrl?: string }) | null>(null);
  const modern = uiPreferences.layoutMode !== 'classic';
  useEffect(() => {
    if (!stream) return;
    if (!modern || !user || !canStream || guestExpired || (selectedMovie &&
        (selectedMovie.id !== stream.movie.id || (selectedMovie.mediaType || 'movie') !== (stream.movie.mediaType || 'movie')))) {
      setStream(null);
    }
  }, [modern, user, canStream, guestExpired, selectedMovie, stream]);
  const historyIndexRef = useRef(0);
  const isRestoringHistoryRef = useRef(false);
  const basePathRef = useRef(
    typeof window !== 'undefined' && window.location.pathname.startsWith('/playlist/')
      ? '/'
      : (typeof window !== 'undefined' && window.location.pathname) || '/'
  );

  useEffect(() => {
    let nextMode: ActivityMode = 'browse';

    if (stream || playerState || offlinePlaybackUrl) {
      nextMode = 'watch';
    } else if (selectedMovie) {
      nextMode = 'detail';
    } else if (isSearchOpen) {
      nextMode = 'search';
    } else if (selectedPlaylistId) {
      nextMode = 'playlist';
    } else {
      switch (activeTab) {
        case NavItem.MESSAGES:
          nextMode = 'chat';
          break;
        case NavItem.ADMIN:
          nextMode = 'admin';
          break;
        case NavItem.DOWNLOAD_QUEST:
          nextMode = 'download';
          break;
        case NavItem.REQUESTS:
          nextMode = 'requests';
          break;
        case NavItem.STATS:
          nextMode = 'stats';
          break;
        case NavItem.SETTINGS:
          nextMode = 'settings';
          break;
        case NavItem.PLAYLISTS:
          nextMode = 'library';
          break;
        case NavItem.ACTIVITY:
        case NavItem.ANNOUNCEMENTS:
        case NavItem.NEWS:
        case NavItem.PROFILE:
        case NavItem.CURATOR:
          nextMode = 'social';
          break;
        default:
          nextMode = 'browse';
          break;
      }
    }

    setActivityMode(nextMode);
  }, [
    activeTab,
    isSearchOpen,
    selectedMovie,
    playerState,
    stream,
    offlinePlaybackUrl,
    selectedPlaylistId,
  ]);

  const buildSnapshot = (overrides: Partial<NavigationSnapshot> = {}): NavigationSnapshot => ({
    activeTab,
    isSearchOpen,
    isMobileMenuOpen,
    selectedMovie,
    selectedOfflineDownloads,
    offlinePlaybackUrl,
    selectedMessageConversationId,
    selectedProfileId,
    selectedPlaylistId,
    playlistModalMovie,
    viewAllCategory,
    playerState,
    ...overrides,
  });

  const returnScroll = useRef(0);
  const browseIndex = useRef<number | null>(null);
  const viewingTitle = useRef(false);
  const applySnapshot = (snapshot: NavigationSnapshot) => {
    setActiveTab(Object.values(NavItem).includes(snapshot.activeTab) ? snapshot.activeTab : NavItem.DASHBOARD);
    setIsSearchOpen(snapshot.isSearchOpen);
    setIsMobileMenuOpen(snapshot.isMobileMenuOpen);
    if (snapshot.selectedMovie && !viewingTitle.current) returnScroll.current = window.scrollY;
    viewingTitle.current = Boolean(snapshot.selectedMovie);
    setSelectedMovie(snapshot.selectedMovie);
    setSelectedOfflineDownloads(snapshot.selectedOfflineDownloads);
    setOfflinePlaybackUrl(snapshot.offlinePlaybackUrl);
    setSelectedMessageConversationId(snapshot.selectedMessageConversationId);
    setSelectedProfileId(snapshot.selectedProfileId);
    setSelectedPlaylistId(snapshot.selectedPlaylistId);
    setPlaylistModalMovie(snapshot.playlistModalMovie);
    setViewAllCategory(snapshot.viewAllCategory);
    setPlayerState(snapshot.playerState);
  };

  const getSnapshotUrl = (snapshot: NavigationSnapshot) => (
    snapshot.selectedPlaylistId ? `/playlist/${snapshot.selectedPlaylistId}` : basePathRef.current
  );

  const snapshotsMatch = (left: NavigationSnapshot, right: NavigationSnapshot) => (
    left.activeTab === right.activeTab &&
    left.isSearchOpen === right.isSearchOpen &&
    left.isMobileMenuOpen === right.isMobileMenuOpen &&
    left.selectedMovie === right.selectedMovie &&
    left.selectedOfflineDownloads === right.selectedOfflineDownloads &&
    left.offlinePlaybackUrl === right.offlinePlaybackUrl &&
    left.selectedMessageConversationId === right.selectedMessageConversationId &&
    left.selectedProfileId === right.selectedProfileId &&
    left.selectedPlaylistId === right.selectedPlaylistId &&
    left.playlistModalMovie === right.playlistModalMovie &&
    left.viewAllCategory === right.viewAllCategory &&
    left.playerState === right.playerState
  );

  const commitSnapshot = (snapshot: NavigationSnapshot, mode: 'push' | 'replace' = 'push', options?: { scrollToTop?: boolean }) => {
    const currentSnapshot = buildSnapshot();
    if (mode === 'push' && snapshotsMatch(snapshot, currentSnapshot)) {
      return;
    }

    const nextIndex = mode === 'push' ? historyIndexRef.current + 1 : historyIndexRef.current;
    if (!currentSnapshot.selectedMovie && snapshot.selectedMovie) {
      browseIndex.current = mode === 'push' ? historyIndexRef.current : null;
    }
    historyIndexRef.current = nextIndex;

    const historyState: AppHistoryState = {
      __streamNav: true,
      index: nextIndex,
      snapshot,
    };

    if (mode === 'push') {
      window.history.pushState(historyState, '', getSnapshotUrl(snapshot));
    } else {
      window.history.replaceState(historyState, '', getSnapshotUrl(snapshot));
    }

    applySnapshot(snapshot);

    if (options?.scrollToTop ?? true) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const navigateBack = (fallbackSnapshot: NavigationSnapshot, options?: { scrollToTop?: boolean }) => {
    if (isAppHistoryState(window.history.state) && historyIndexRef.current > 0) {
      window.history.back();
      return;
    }

    commitSnapshot(fallbackSnapshot, 'replace', options);
  };

  const openSearch = () => {
    commitSnapshot(buildSnapshot({
      isSearchOpen: true,
      isMobileMenuOpen: false,
      selectedMovie: null,
    }), 'push', { scrollToTop: false });
  };

  const closeSearch = () => {
    navigateBack(buildSnapshot({ isSearchOpen: false }), { scrollToTop: false });
  };

  const openMobileMenu = () => {
    commitSnapshot(buildSnapshot({ isMobileMenuOpen: true }), 'push', { scrollToTop: false });
  };

  const closeMobileMenu = () => {
    navigateBack(buildSnapshot({ isMobileMenuOpen: false }), { scrollToTop: false });
  };

  const openViewAll = (category: ViewAllCategoryState) => {
    commitSnapshot(buildSnapshot({
      viewAllCategory: category,
      selectedMovie: null,
      isSearchOpen: false,
      isMobileMenuOpen: false,
    }));
  };

  const closeViewAll = () => {
    navigateBack(buildSnapshot({ viewAllCategory: null }));
  };

  const openPlaylistModal = (movie: Movie) => {
    commitSnapshot(buildSnapshot({ playlistModalMovie: movie }), 'push', { scrollToTop: false });
  };

  const closePlaylistModal = () => {
    navigateBack(buildSnapshot({ playlistModalMovie: null }), { scrollToTop: false });
  };

  // Revoke access immediately across shared desktop/mobile routes.
  useEffect(() => {
    if (canStream) return;

    if (playerState) {
      console.log('[Security] Streaming permission revoked - clearing player');
      commitSnapshot(buildSnapshot({ playerState: null }), 'replace', { scrollToTop: false });
      return;
    }

    if (activeTab === NavItem.STATS || activeTab === NavItem.REQUESTS) {
      console.log('[Security] Streaming permission revoked - redirecting to dashboard');
      commitSnapshot(buildSnapshot({
        activeTab: NavItem.DASHBOARD,
        isMobileMenuOpen: false,
      }), 'replace');
    }
  }, [activeTab, canStream, playerState]);

  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      if (!isAppHistoryState(event.state)) return;

      if (!viewingTitle.current && event.state.snapshot.selectedMovie) {
        browseIndex.current = event.state.index > historyIndexRef.current ? historyIndexRef.current : null;
      }
      historyIndexRef.current = event.state.index;
      isRestoringHistoryRef.current = true;
      const returning = viewingTitle.current && !event.state.snapshot.selectedMovie;
      applySnapshot(event.state.snapshot);
      if (returning) requestAnimationFrame(() => window.scrollTo(0, returnScroll.current));
      else if (!event.state.snapshot.selectedMovie) window.scrollTo(0, 0);
    };

    if (isAppHistoryState(window.history.state)) {
      historyIndexRef.current = window.history.state.index;
      applySnapshot(window.history.state.snapshot);
    } else {
      const initialSnapshot = buildSnapshot();
      window.history.replaceState({
        __streamNav: true,
        index: 0,
        snapshot: initialSnapshot,
      } satisfies AppHistoryState, '', getSnapshotUrl(initialSnapshot));
    }

    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  useEffect(() => {
    const snapshot = buildSnapshot();
    window.history.replaceState({
      __streamNav: true,
      index: historyIndexRef.current,
      snapshot,
    } satisfies AppHistoryState, '', getSnapshotUrl(snapshot));

    if (isRestoringHistoryRef.current) {
      isRestoringHistoryRef.current = false;
    }
  }, [
    activeTab,
    isSearchOpen,
    isMobileMenuOpen,
    selectedMovie,
    selectedOfflineDownloads,
    offlinePlaybackUrl,
    selectedMessageConversationId,
    selectedProfileId,
    selectedPlaylistId,
    playlistModalMovie,
    viewAllCategory,
    playerState,
  ]);

  // Reset to Dashboard on logout so next login starts at Home
  useEffect(() => {
    if (!user) {
      setActiveTab(NavItem.DASHBOARD);
      setSelectedMovie(null);
      setSelectedOfflineDownloads(null);
      setOfflinePlaybackUrl(null);
      setSelectedMessageConversationId(undefined);
      setPlayerState(null);
      setIsSearchOpen(false);
      setSelectedPlaylistId(undefined);
      setPlaylistModalMovie(null);
      setViewAllCategory(null);
    }
  }, [user]);

  // Playlist Deep Linking
  useEffect(() => {
    const path = window.location.pathname;
    const match = path.match(/\/playlist\/([a-zA-Z0-9-]+)/);
    if (match && match[1]) {
      setSelectedPlaylistId(match[1]);
    }
  }, []);

  const handleMovieSelect = (movie: Movie) => {
    commitSnapshot(buildSnapshot({
      selectedMovie: movie,
      selectedOfflineDownloads: null,
      offlinePlaybackUrl: null,
      selectedMessageConversationId: undefined,
      isMobileMenuOpen: false,
    }), 'push', { scrollToTop: false });
  };

  const handleSearchMovieSelect = (movie: Movie) => {
    commitSnapshot(buildSnapshot({
      isSearchOpen: false,
      selectedMovie: movie,
      selectedOfflineDownloads: null,
      offlinePlaybackUrl: null,
      selectedMessageConversationId: undefined,
      isMobileMenuOpen: false,
    }), 'replace', { scrollToTop: false });
  };

  const handlePlay = (movie: Movie, season?: number, episode?: number) => {
    if (!canStream) return;

    if (modern) {
      setStream({ movie, season, episode });
      if (selectedMovie?.id !== movie.id || selectedMovie?.mediaType !== movie.mediaType) handleMovieSelect(movie);
      return;
    }
    commitSnapshot(buildSnapshot({
      playerState: { movie, season, episode },
      offlinePlaybackUrl: null,
      selectedMessageConversationId: undefined,
      isMobileMenuOpen: false,
    }), 'push', { scrollToTop: false });
  };

  const handlePlayerEpisodeChange = (season: number, episode: number) => {
    if (modern && stream) {
      setStream({ ...stream, season, episode });
      return;
    }
    if (!playerState) return;

    commitSnapshot(buildSnapshot({
      playerState: {
        movie: playerState.movie,
        season,
        episode,
      },
      isMobileMenuOpen: false,
    }), 'replace', { scrollToTop: false });
  };

  const handleContinueWatchingSelect = (movie: Movie) => {
    const season = typeof movie.season === 'number' ? movie.season : undefined;
    const episode = typeof movie.episode === 'number' ? movie.episode : undefined;

    handlePlay(movie, season, episode);
  };

  const handlePlaylistSelect = (playlist: Playlist) => {
    commitSnapshot(buildSnapshot({
      selectedPlaylistId: playlist.id,
      selectedMovie: null,
      isSearchOpen: false,
      isMobileMenuOpen: false,
    }));
  };

  const handleCloseDetail = () => {
    navigateBack(buildSnapshot({
      selectedMovie: null,
      selectedOfflineDownloads: null,
      offlinePlaybackUrl: null,
    }), { scrollToTop: false });
  };

  const handleOfflineGroupSelect = (group: OfflineDownloadGroup) => {
    commitSnapshot(buildSnapshot({
      selectedMovie: group.movie,
      selectedOfflineDownloads: group.entries,
      offlinePlaybackUrl: null,
      selectedMessageConversationId: undefined,
      isMobileMenuOpen: false,
    }), 'push', { scrollToTop: false });
  };

  const handlePlayOffline = async (download: OfflineDownloadEntry) => {
    if (!canStream) return;
    if (!window.desktop) return;

    const playback = await window.desktop.getOfflinePlaybackUrl(download.id);
    if (!playback.ok || !playback.url) {
      return;
    }

    if (modern) {
      const movie = { ...download, id: download.tmdbId, match: 100 };
      setStream({ movie, season: download.season, episode: download.episode, offlineUrl: playback.url });
      if (!selectedMovie) handleMovieSelect(movie);
      return;
    }
    commitSnapshot(buildSnapshot({
      selectedMovie: {
        id: download.tmdbId,
        tmdbId: download.tmdbId,
        title: download.title,
        imageUrl: download.imageUrl,
        backdropUrl: download.backdropUrl,
        description: download.description,
        genre: download.genre,
        year: download.year,
        match: 100,
        mediaType: download.mediaType,
      },
      selectedOfflineDownloads,
      offlinePlaybackUrl: playback.url,
      selectedMessageConversationId: undefined,
      playerState: {
        movie: {
          id: download.tmdbId,
          tmdbId: download.tmdbId,
          title: download.title,
          imageUrl: download.imageUrl,
          backdropUrl: download.backdropUrl,
          description: download.description,
          genre: download.genre,
          year: download.year,
          match: 100,
          mediaType: download.mediaType,
        },
        season: download.season,
        episode: download.episode,
      },
      isMobileMenuOpen: false,
    }), 'push', { scrollToTop: false });
  };

  const handleTabChange = (tab: NavItem, params?: any) => {
    commitSnapshot(buildSnapshot({
      activeTab: tab,
      selectedOfflineDownloads: null,
      offlinePlaybackUrl: null,
      selectedMessageConversationId: tab === NavItem.MESSAGES ? params?.conversationId : undefined,
      selectedProfileId: tab === NavItem.PROFILE ? params?.id : undefined,
      selectedPlaylistId: undefined,
      viewAllCategory: null,
      selectedMovie: null,
      playerState: null,
      playlistModalMovie: null,
      isSearchOpen: false,
      isMobileMenuOpen: false,
    }));
  };

  const handleNavigate = (page: string, params?: any) => {
    if (page === 'profile') {
      commitSnapshot(buildSnapshot({
        activeTab: NavItem.PROFILE,
        selectedOfflineDownloads: null,
        offlinePlaybackUrl: null,
        selectedMessageConversationId: undefined,
        selectedProfileId: params?.id,
        selectedPlaylistId: undefined,
        viewAllCategory: null,
        selectedMovie: null,
        playerState: null,
        isSearchOpen: false,
        isMobileMenuOpen: false,
      }));
    } else if (page === 'playlist') {
      commitSnapshot(buildSnapshot({
        selectedOfflineDownloads: null,
        offlinePlaybackUrl: null,
        selectedMessageConversationId: undefined,
        selectedPlaylistId: params?.id,
        selectedMovie: null,
        isSearchOpen: false,
        isMobileMenuOpen: false,
      }));
    } else if (page === 'messages') {
      commitSnapshot(buildSnapshot({
        activeTab: NavItem.MESSAGES,
        selectedOfflineDownloads: null,
        offlinePlaybackUrl: null,
        selectedMessageConversationId: params?.conversationId,
        selectedPlaylistId: undefined,
        selectedMovie: null,
        playerState: null,
        isSearchOpen: false,
        isMobileMenuOpen: false,
      }));
    } else if (page === 'activity') {
      setSelectedActivityTab(params?.tab || 'notifications');
      commitSnapshot(buildSnapshot({
        activeTab: NavItem.ACTIVITY,
        selectedOfflineDownloads: null,
        offlinePlaybackUrl: null,
        selectedMessageConversationId: undefined,
        selectedPlaylistId: undefined,
        selectedMovie: null,
        playerState: null,
        isSearchOpen: false,
        isMobileMenuOpen: false,
      }));
    }
  };

  const tube = uiPreferences.layoutMode === 'tube';
  if (guestToken || loading || !user || guestExpired) {
    const page = guestToken ? <GuestAccessPage token={guestToken} />
      : loading ? <div className="min-h-screen bg-[#0f1014] flex items-center justify-center text-white" role="status">Loading…</div>
      : !user ? <AuthPage /> : <GuestExpiredPage profile={profile} onSignOut={signOut} />;
    return tube ? <StudioThemeProvider><div className="tube-access">
      {page}
    </div></StudioThemeProvider> : page;
  }

  // Render Player Page if active AND user has streaming permission
  if (playerState && canStream) {
    const playerPage = (
      <React.Suspense fallback={<div className="fixed inset-0 bg-black" role="status" aria-label="Loading player" />}>
      <PlayerPage
        reduceMotion={uiPreferences.reduceMotion}
        movie={playerState.movie}
        season={playerState.season}
        episode={playerState.episode}
        offlinePlaybackUrl={offlinePlaybackUrl}
        onPlayEpisode={handlePlayerEpisodeChange}
        onBack={() => {
          navigateBack(buildSnapshot({
            playerState: null,
            offlinePlaybackUrl: null,
          }), { scrollToTop: false });
        }}
      />
      </React.Suspense>
    );

    if (tube || uiPreferences.layoutMode === 'studio') {
      return <StudioThemeProvider>{playerPage}</StudioThemeProvider>;
    }

    return playerPage;
  }

  if (tube || uiPreferences.layoutMode === 'studio') {
    return (
      <StudioShell
        matches={matches}
        stream={canStream ? stream : null}
        onEpisodeChange={handlePlayerEpisodeChange}
        onStop={() => setStream(null)}
        onMinimize={() => {
          if (browseIndex.current !== null && historyIndexRef.current > browseIndex.current) {
            window.history.go(browseIndex.current - historyIndexRef.current);
            return;
          }
          commitSnapshot(buildSnapshot({
            selectedMovie: null, selectedOfflineDownloads: null, offlinePlaybackUrl: null,
          }), 'replace', { scrollToTop: false });
          requestAnimationFrame(() => window.scrollTo(0, returnScroll.current));
        }}
        offlineDownloads={selectedOfflineDownloads}
        onPlayOffline={handlePlayOffline}
        onPlaylistBack={() => navigateBack(buildSnapshot({ selectedPlaylistId: undefined }))}
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        isSearchOpen={isSearchOpen}
        closeSearch={closeSearch}
        openSearch={openSearch}
        selectedMovie={selectedMovie}
        closeDetail={handleCloseDetail}
        selectedPlaylistId={selectedPlaylistId}
        selectedProfileId={selectedProfileId}
        selectedMessageConversationId={selectedMessageConversationId}
        selectedActivityTab={selectedActivityTab}
        viewAllCategory={viewAllCategory}
        closeViewAll={closeViewAll}
        openViewAll={openViewAll}
        playlistModalMovie={playlistModalMovie}
        closePlaylistModal={closePlaylistModal}
        openPlaylistModal={openPlaylistModal}
        heroMovie={heroMovie}
        featuredMovies={featuredMovies}
        featuredPlaylists={featuredPlaylists}
        communityTrending={communityTrending}
        latestTrailerGroups={latestTrailerGroups}
        continueWatching={continueWatching}
        canStream={canStream}
        profile={profile}
        messageUnreadCount={messageUnreadCount}
        onMovieSelect={handleMovieSelect}
        onSearchMovieSelect={handleSearchMovieSelect}
        onContinueWatchingSelect={handleContinueWatchingSelect}
        onPlay={handlePlay}
        onPlaylistSelect={handlePlaylistSelect}
        onNavigate={handleNavigate}
        onConversationChange={(conversationId) => {
          setSelectedMessageConversationId(conversationId || undefined);
        }}
        onOfflineGroupSelect={handleOfflineGroupSelect}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#0f1014] text-white selection:bg-white/30 selection:text-white font-sans overflow-x-hidden pb-16 md:pb-0">
      <div className="hidden md:block">
        <Navbar
          activeTab={activeTab}
          setActiveTab={handleTabChange}
          onSearchClick={openSearch}
          messageUnreadCount={messageUnreadCount}
        />
      </div>

      <div className="md:hidden">
        <MobileNavbar
          activeTab={activeTab}
          setActiveTab={handleTabChange}
          onSearchClick={openSearch}
          onMenuClick={openMobileMenu}
          messageUnreadCount={messageUnreadCount}
        />
        <MobileMenu
          isOpen={isMobileMenuOpen}
          onClose={closeMobileMenu}
          activeTab={activeTab}
          setActiveTab={handleTabChange}
          messageUnreadCount={messageUnreadCount}
        />
      </div>

      <React.Suspense fallback={<div role="status" aria-label="Loading page" className="mx-6 mt-24 h-56 animate-pulse rounded-2xl bg-white/5" />}>
      {selectedMovie && (
        <MovieDetail
          movie={selectedMovie}
          onClose={handleCloseDetail}
          onPlay={handlePlay}
          onPlayOffline={handlePlayOffline}
          offlineDownloads={selectedOfflineDownloads}
          similarMovies={[]}
          onMovieSelect={handleMovieSelect}
        />
      )}

      {/* Rest of the app... */}
      <div className={`transition-opacity duration-300 ${selectedMovie ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
        {isSearchOpen ? (
          <div className="fixed inset-0 z-50 bg-[#0f1014] animate-in fade-in duration-500 overflow-y-auto custom-scrollbar">
            <div className="hidden md:block">
              <SearchPage
                onMovieSelect={handleMovieSelect}
                onNavigate={handleNavigate}
              />
            </div>
            <div className="md:hidden">
              <MobileSearchPage
                onMovieSelect={handleMovieSelect}
                onNavigate={handleNavigate}
                onClose={closeSearch}
              />
            </div>
          </div>
        ) : (
          <div>
            {activeTab === NavItem.DASHBOARD && !selectedPlaylistId && !viewAllCategory && (
              <div className="hidden md:block">
                <Hero
                  movie={heroMovie || {
                    id: 0,
                    title: "Loading...",
                    year: 2024,
                    match: 0,
                    imageUrl: "",
                    backdropUrl: "",
                    description: ""
                  }}
                  onPlay={(m) => handlePlay(m as Movie)}
                  onAddToPlaylist={(m) => openPlaylistModal(m as Movie)}
                />
              </div>
            )}

            {/* Desktop: pl-10 (Strict Original) | Mobile: px-0 (MobileHome handles padding) */}
            <div className={`${activeTab === NavItem.DASHBOARD && !viewAllCategory && !selectedPlaylistId ? '-mt-32' : (activeTab === NavItem.NEWS ? '' : activeTab === NavItem.MESSAGES ? 'pt-0 md:pt-4 md:h-[calc(100dvh-1rem)] md:overflow-hidden' : 'pt-0 md:pt-20')} relative z-20 px-0 md:pl-10 md:pr-0 space-y-2`}>

              {/* MOBILE HOME VIEW (Handles Dashboard, Movies, Series) */}
              {!viewAllCategory && !selectedPlaylistId && [NavItem.DASHBOARD, NavItem.MOVIES, NavItem.SERIES].includes(activeTab) && (
                <div className="md:hidden">
                  <MobileHome
                    heroMovie={heroMovie}
                    featuredMovies={featuredMovies}
                    featuredPlaylists={featuredPlaylists}
                    communityTrending={communityTrending}
                    latestTrailerGroups={latestTrailerGroups}
                    continueWatching={continueWatching}
                    activeTab={activeTab}
                    viewAllCategory={viewAllCategory}
                    onPlay={(m) => handlePlay(m)}
                    onContinueWatchingSelect={handleContinueWatchingSelect}
                    onMovieSelect={handleMovieSelect}
                    onPlaylistSelect={handlePlaylistSelect}
                    onAddToPlaylist={(m) => openPlaylistModal(m)}
                    onViewAll={openViewAll}
                  />
                </div>
              )}

              {/* VIEW ALL PAGE (Desktop & Mobile) */}
              {viewAllCategory && (
                <>
                  <div className="hidden md:block px-4 md:px-0">
                    <ViewAllPage
                      title={viewAllCategory.title}
                      fetchUrl={viewAllCategory.fetchUrl}
                      initialMovies={viewAllCategory.movies}
                      forcedMediaType={viewAllCategory.forcedMediaType}
                      onBack={closeViewAll}
                      onMovieSelect={viewAllCategory.title === 'Continue Watching' ? handleContinueWatchingSelect : handleMovieSelect}
                    />
                  </div>
                  <div className="md:hidden fixed inset-0 z-50 bg-[#0f1014] overflow-y-auto w-full">
                    <MobileViewAllPage
                      title={viewAllCategory.title}
                      fetchUrl={viewAllCategory.fetchUrl}
                      initialMovies={viewAllCategory.movies}
                      forcedMediaType={viewAllCategory.forcedMediaType}
                      onBack={closeViewAll}
                      onMovieSelect={viewAllCategory.title === 'Continue Watching' ? handleContinueWatchingSelect : handleMovieSelect}
                    />
                  </div>
                </>
              )}

              {activeTab === NavItem.DOWNLOAD_QUEST && window.desktop?.isDesktop && !viewAllCategory && !selectedPlaylistId && (
                <DownloadQuestPage onSelectGroup={handleOfflineGroupSelect} />
              )}

              {activeTab === NavItem.MESSAGES && !viewAllCategory && !selectedPlaylistId && (
                <MessagesPage
                  onMovieSelect={handleMovieSelect}
                  initialConversationId={selectedMessageConversationId}
                  onConversationChange={(conversationId) => {
                    setSelectedMessageConversationId(conversationId || undefined);
                  }}
                />
              )}

              {/* DASHBOARD VIEW (Desktop) */}
              {activeTab === NavItem.DASHBOARD && !viewAllCategory && (
                <div className="hidden md:block">
                  {continueWatching.length > 0 && canStream && (
                    <Row
                      title="Continue Watching"
                      movies={continueWatching}
                      onMovieSelect={handleContinueWatchingSelect}
                      variant="continue-watching"
                      onViewAll={() => openViewAll({ title: "Continue Watching", movies: continueWatching })}
                    />
                  )}

                  {/* Featured Movies */}
                  {featuredMovies.length > 0 && (
                    <Row
                      title="Featured Movies"
                      movies={featuredMovies}
                      onMovieSelect={handleMovieSelect}
                      onViewAll={() => openViewAll({ title: "Featured Movies", movies: featuredMovies })}
                    />
                  )}

                  {/* Featured Playlists */}
                  {featuredPlaylists.length > 0 && (
                    <PlaylistRow
                      title="Featured Playlists"
                      playlists={featuredPlaylists}
                      onPlaylistSelect={handlePlaylistSelect}
                    />
                  )}

                  {communityTrending.length > 0 && (
                    <Row
                      title="Trending With Users"
                      movies={communityTrending}
                      onMovieSelect={handleMovieSelect}
                      onViewAll={() => openViewAll({ title: "Trending With Users", movies: communityTrending })}
                    />
                  )}

                  <LatestTrailersByCountrySection
                    groups={latestTrailerGroups}
                  />

                  <Row title="Trending Now" fetchUrl={requests.fetchTrending} onMovieSelect={handleMovieSelect} isLarge onViewAll={() => openViewAll({ title: "Trending Now", fetchUrl: requests.fetchTrending })} />
                  <Row title="Top Rated" fetchUrl={requests.fetchTopRated} onMovieSelect={handleMovieSelect} onViewAll={() => openViewAll({ title: "Top Rated", fetchUrl: requests.fetchTopRated })} />
                  <Row title="Action Blockbusters" fetchUrl={requests.fetchActionMovies} onMovieSelect={handleMovieSelect} onViewAll={() => openViewAll({ title: "Action Blockbusters", fetchUrl: requests.fetchActionMovies })} />
                  <Row title="Comedy Hits" fetchUrl={requests.fetchComedyMovies} onMovieSelect={handleMovieSelect} onViewAll={() => openViewAll({ title: "Comedy Hits", fetchUrl: requests.fetchComedyMovies })} />
                  <Row title="Scary Movies" fetchUrl={requests.fetchHorrorMovies} onMovieSelect={handleMovieSelect} onViewAll={() => openViewAll({ title: "Scary Movies", fetchUrl: requests.fetchHorrorMovies })} />
                  <Row title="Romance" fetchUrl={requests.fetchRomanceMovies} onMovieSelect={handleMovieSelect} onViewAll={() => openViewAll({ title: "Romance", fetchUrl: requests.fetchRomanceMovies })} />
                  <Row title="Documentaries" fetchUrl={requests.fetchDocumentaries} onMovieSelect={handleMovieSelect} onViewAll={() => openViewAll({ title: "Documentaries", fetchUrl: requests.fetchDocumentaries })} />
                </div>
              )}

              {/* MOVIES ONLY VIEW */}
              {/* MOVIES ONLY VIEW (Desktop) */}
              {activeTab === NavItem.MOVIES && !viewAllCategory && (
                <div className="hidden md:block">
                  <Row title="Trending Movies" fetchUrl={requests.fetchTrending} forcedMediaType='movie' onMovieSelect={handleMovieSelect} isLarge onViewAll={() => openViewAll({ title: "Trending Movies", fetchUrl: requests.fetchTrending, forcedMediaType: 'movie' })} />
                  <Row title="Romance" fetchUrl={requests.fetchRomanceMovies} forcedMediaType='movie' onMovieSelect={handleMovieSelect} onViewAll={() => openViewAll({ title: "Romance", fetchUrl: requests.fetchRomanceMovies, forcedMediaType: 'movie' })} />
                </div>
              )}

              {/* TV SERIES ONLY VIEW */}
              {/* TV SERIES ONLY VIEW (Desktop) */}
              {activeTab === NavItem.SERIES && !viewAllCategory && (
                <div className="hidden md:block">
                  <Row title="Trending TV" fetchUrl={requests.fetchNetflixOriginals} forcedMediaType='tv' onMovieSelect={handleMovieSelect} isLarge onViewAll={() => openViewAll({ title: "Trending TV", fetchUrl: requests.fetchNetflixOriginals, forcedMediaType: 'tv' })} />
                  <Row title="Top Rated TV" fetchUrl={requests.fetchTopRated} forcedMediaType='tv' onMovieSelect={handleMovieSelect} onViewAll={() => openViewAll({ title: "Top Rated TV", fetchUrl: requests.fetchTopRated, forcedMediaType: 'tv' })} />
                  <Row title="Action & Adventure" fetchUrl={requests.fetchActionMovies} forcedMediaType='tv' onMovieSelect={handleMovieSelect} onViewAll={() => openViewAll({ title: "Action & Adventure", fetchUrl: requests.fetchActionMovies, forcedMediaType: 'tv' })} />
                  <Row title="Comedy Series" fetchUrl={requests.fetchComedyMovies} forcedMediaType='tv' onMovieSelect={handleMovieSelect} onViewAll={() => openViewAll({ title: "Comedy Series", fetchUrl: requests.fetchComedyMovies, forcedMediaType: 'tv' })} />
                  <Row title="Documentary Series" fetchUrl={requests.fetchDocumentaries} forcedMediaType='tv' onMovieSelect={handleMovieSelect} onViewAll={() => openViewAll({ title: "Documentary Series", fetchUrl: requests.fetchDocumentaries, forcedMediaType: 'tv' })} />
                </div>
              )}

              {/* ANIME VIEW */}
              {activeTab === NavItem.ANIME && !viewAllCategory && (
                <AnimePage
                  onMovieSelect={handleMovieSelect}
                  onViewAll={openViewAll}
                />
              )}

              {/* ASIAN DRAMA VIEW */}
              {activeTab === NavItem.ASIAN_DRAMA && !viewAllCategory && (
                <AsianDramaPage
                  onMovieSelect={handleMovieSelect}
                  onViewAll={openViewAll}
                />
              )}

              {/* FOR YOU VIEW */}
              {activeTab === NavItem.FOR_YOU && (
                <ForYouPage onMovieSelect={handleMovieSelect} />
              )}

              {/* CURATOR LAB VIEW */}
              {activeTab === NavItem.CURATOR && (
                <CuratorLabPage
                  onAddToPlaylist={openPlaylistModal}
                  onMovieSelect={handleMovieSelect}
                  onPlaylistSelect={handlePlaylistSelect}
                />
              )}

              {/* SETTINGS VIEW */}
              {activeTab === NavItem.SETTINGS && (
                <>
                  <div className="hidden md:block">
                    <SettingsPage />
                  </div>
                  <div className="md:hidden">
                    <MobileSettingsPage />
                  </div>
                </>
              )}

              {/* ADMIN DASHBOARD VIEW */}
              {activeTab === NavItem.ADMIN && (
                <React.Suspense fallback={<div role="status" aria-label="Loading admin tools" className="h-48 animate-pulse bg-white/5" />}>
                  <div className="hidden md:block">
                    <AdminDashboard onNavigate={handleNavigate} />
                  </div>
                  <div className="md:hidden">
                    <MobileAdminDashboard onNavigate={handleNavigate} />
                  </div>
                </React.Suspense>
              )}

              {/* PROFILE VIEW */}
              {activeTab === NavItem.PROFILE && !selectedPlaylistId && (
                <>
                  <div className="hidden md:block">
                    <ProfilePage
                      userId={selectedProfileId}
                      onNavigate={handleNavigate}
                      onMovieSelect={handleMovieSelect}
                    />
                  </div>
                  <div className="md:hidden">
                    <MobileProfilePage
                      userId={selectedProfileId}
                      onNavigate={handleNavigate}
                      onMovieSelect={handleMovieSelect}
                    />
                  </div>
                </>
              )}

              {/* ANNOUNCEMENTS VIEW */}
              {activeTab === NavItem.ANNOUNCEMENTS && (
                <>
                  <div className="hidden md:block">
                    <AnnouncementsPage />
                  </div>
                  <div className="md:hidden">
                    <MobileAnnouncementsPage />
                  </div>
                </>
              )}

              {/* ACTIVITY VIEW */}
              {activeTab === NavItem.ACTIVITY && (
                <>
                  <div className="hidden md:block">
                    <ActivityPage onNavigate={handleNavigate} initialTab={selectedActivityTab} />
                  </div>
                  <div className="md:hidden">
                    <MobileActivityPage onNavigate={handleNavigate} initialTab={selectedActivityTab} />
                  </div>
                </>
              )}

              {/* PLAYLISTS VIEW */}
              {activeTab === NavItem.PLAYLISTS && !selectedPlaylistId && (
                <PlaylistsPage
                  onBack={() => navigateBack(buildSnapshot({ activeTab: NavItem.DASHBOARD }))}
                  onPlaylistSelect={handlePlaylistSelect}
                />
              )}

              {/* STATS VIEW */}
              {activeTab === NavItem.STATS && canStream && (
                <>
                  <div className="hidden md:block">
                    <StatsDashboard />
                  </div>
                  <div className="md:hidden">
                    <MobileStatsDashboard />
                  </div>
                </>
              )}

              {/* NEWS FEED VIEW */}
              {activeTab === NavItem.NEWS && !viewAllCategory && (
                <>
                  <div className="hidden md:block">
                    <NewsFeed onMovieSelect={handleMovieSelect} />
                  </div>
                  <div className="md:hidden">
                    <MobileNewsPage onMovieSelect={handleMovieSelect} />
                  </div>
                </>
              )}

              {/* REQUESTS VIEW */}
              {activeTab === NavItem.REQUESTS && canStream && !viewAllCategory && (
                <RequestsPage />
              )}

              {/* Add To Playlist Modal (Global generic overlay) */}
              {playlistModalMovie && (
                <>
                  <div className="hidden md:flex fixed inset-0 z-[60] items-center justify-center">
                    <AddToPlaylistModal
                      movie={playlistModalMovie}
                      onClose={closePlaylistModal}
                    />
                  </div>
                  <div className="md:hidden">
                    <MobileAddToPlaylistModal
                      movie={playlistModalMovie}
                      onClose={closePlaylistModal}
                    />
                  </div>
                </>
              )}

              {/* PLAYLIST VIEW (Overrides others if active) */}
              {selectedPlaylistId && (
                <div className="absolute inset-0 bg-[#0f1014] z-30 min-h-screen">
                  <PlaylistPage
                    playlistId={selectedPlaylistId}
                    onMovieSelect={handleMovieSelect}
                    onBack={() => navigateBack(buildSnapshot({ selectedPlaylistId: undefined }))}
                  />
                </div>
              )}

              <Footer />
            </div>
          </div>
        )}
      </div>
      </React.Suspense>
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <ConfirmProvider>
          <ErrorBoundary>
            <div className={hasCustomWindowBar ? 'has-desktop-window-bar' : undefined}>
              <DesktopWindowBar />
              <StreamApp />
            </div>
          </ErrorBoundary>
        </ConfirmProvider>
      </ToastProvider>
    </AuthProvider>
  );
}

export default App;
