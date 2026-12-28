import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/AuthContext';
import { generateIdempotencyKey } from '../lib/idempotency';
import { APP_CONSTANTS } from '../lib/constants';
import { isLikelyNetworkError, isNavigatorOnline } from '../lib/network';

const WATCH_PROGRESS_EVENT = 'plusultra-watch-progress-updated';
export type WatchProgressSource = 'embed_estimated' | 'direct_exact';

export interface WatchProgress {
  tmdbId: string;
  type: 'movie' | 'tv';
  season?: number;
  episode?: number;
  time: number;       // Current playback time in seconds
  duration: number;   // Total duration in seconds
  lastUpdated: number; // Timestamp
  provider: string;   // Which provider was used
  title?: string;
  year?: number;
  progress?: number;

  // Metadata for UI (to avoid re-fetching)
  posterPath?: string;
  seasonCount?: number;
  voteAverage?: number;
  backdropUrl?: string; // New: For movie cards
  episodeImage?: string; // New: For TV cards
  genres?: string[]; // Genre names for stats tracking
  progressSource?: WatchProgressSource;
}

const isExactProgressSource = (source?: WatchProgressSource | null) =>
  source === 'direct_exact';

const mergeWatchProgress = (current: WatchProgress | undefined, incoming: WatchProgress): WatchProgress => {
  if (!current) return incoming;

  const sameEpisode =
    current.type === incoming.type &&
    (current.type === 'movie' || (
      (current.season || 1) === (incoming.season || 1) &&
      (current.episode || 1) === (incoming.episode || 1)
    ));

  if (!sameEpisode) {
    return { ...current, ...incoming };
  }

  const currentSource = current.progressSource || 'embed_estimated';
  const incomingSource = incoming.progressSource || 'embed_estimated';
  const currentIsExact = isExactProgressSource(currentSource);
  const incomingIsExact = isExactProgressSource(incomingSource);

  if (currentIsExact && !incomingIsExact) {
    const currentTime = current.time || 0;
    const incomingTime = incoming.time || 0;
    const incomingClearlyAhead = incomingTime > currentTime + 120;
    const incomingClearlyNewer = incoming.lastUpdated > current.lastUpdated + 15000;

    if (!incomingClearlyAhead && !incomingClearlyNewer) {
      return {
        ...current,
        duration: Math.max(current.duration || 0, incoming.duration || 0),
        lastUpdated: Math.max(current.lastUpdated || 0, incoming.lastUpdated || 0),
      };
    }
  }

  return { ...current, ...incoming };
};

export const useWatchHistory = () => {
  const { user } = useAuth();
  const [history, setHistory] = useState<Record<string, WatchProgress>>({});
  const [isLoading, setIsLoading] = useState(true);

  // Ref to track current user for debounced callbacks (prevents stale closure)
  const userRef = useRef(user);
  const historyVersion = useRef(0);

  // Load history from Supabase (Profile JSONB - Netflix-style)
  useEffect(() => {
    let active = true;
    const version = historyVersion.current;
    setHistory({});
    setIsLoading(Boolean(user));
    if (!user) {
      setIsLoading(false);
      return;
    }

    const loadHistory = async () => {
      if (!isNavigatorOnline()) {
        setIsLoading(false);
        return;
      }

      try {
        // Single row fetch - extremely fast!
        const { data, error } = await supabase
          .rpc('get_private_watch_history', {
            p_user_id: user.id
          });

        if (!active || version !== historyVersion.current) return;
        if (error) {
          if (!isLikelyNetworkError(error)) {
            console.error('Failed to load watch history:', error);
          }
          return;
        }

        // The watch_history column IS already a proper object
        if (data) {
          setHistory(data as Record<string, WatchProgress>);
        }
      } catch (e) {
        if (!isLikelyNetworkError(e)) {
          console.error('Error loading history:', e);
        }
      } finally {
        if (active) setIsLoading(false);
      }

      if (!active || version !== historyVersion.current) return;
      // Sync any pending localStorage backup FOR THIS USER
      const pendingKey = `amx_pending_watch_history_${user.id}`;
      const pending = localStorage.getItem(pendingKey);
      if (pending) {
        try {
          const pendingData: WatchProgress = JSON.parse(pending);
          console.log('[Sync] Found pending backup, syncing...');
          const success = await syncToSupabase(pendingData);
          if (success) {
            console.log('[Sync] Successfully synced pending backup');
            localStorage.removeItem(pendingKey);
          }
        } catch (err) {
          console.error('[Sync] Failed to parse pending backup:', err);
          localStorage.removeItem(pendingKey);
        }
      }

      // Cleanup: Remove old non-user-specific key (migration cleanup)
      localStorage.removeItem('amx_pending_watch_history');

      // Cleanup: Remove other users' pending data
      Object.keys(localStorage).forEach(key => {
        if (key.startsWith('amx_pending_watch_history_') && key !== pendingKey) {
          localStorage.removeItem(key);
        }
      });
    };

    loadHistory();
    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleProgressEvent = (event: Event) => {
      const customEvent = event as CustomEvent<{ userId?: string; data?: WatchProgress }>;
      const payload = customEvent.detail;
      if (!payload?.userId || !payload?.data) return;
      if (!user?.id || payload.userId !== user.id) return;

      setHistory((prev) => ({
        ...prev,
        [payload.data!.tmdbId]: mergeWatchProgress(prev[payload.data!.tmdbId], payload.data!),
      }));
    };

    const clear = () => {
      historyVersion.current++;
      setHistory({});
      latestDataRef.current = null;
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      if (user?.id) localStorage.removeItem('amx_pending_watch_history_' + user.id);
    };
    window.addEventListener('plusultra-watch-history-cleared', clear);
    window.addEventListener(WATCH_PROGRESS_EVENT, handleProgressEvent as EventListener);
    return () => {
      window.removeEventListener('plusultra-watch-history-cleared', clear);
      window.removeEventListener(WATCH_PROGRESS_EVENT, handleProgressEvent as EventListener);
    };
  }, [user?.id]);

  // Debounce ref to track pending saves
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Keep track of latest data for the timeout callback
  const latestDataRef = useRef<WatchProgress | null>(null);

  // Keep userRef updated
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  // Sync to Supabase with retry logic (quieter logging)
  const syncToSupabase = async (data: WatchProgress, idempotencyKey?: string, retries = 2): Promise<boolean> => {
    const version = historyVersion.current;
    const currentUser = userRef.current;
    if (!currentUser) return false;

    // Generate key if not provided
    const key = idempotencyKey || generateIdempotencyKey('watch_history', currentUser.id, data.tmdbId.toString());

    let lastError: any = null;

    for (let attempt = 0; attempt < retries; attempt++) {
      if (version !== historyVersion.current || currentUser.id !== userRef.current?.id) return false;
      try {
        if (!isNavigatorOnline()) {
          break;
        }

        // Use v2 function to avoid schema cache issues with v1
        const { error } = await supabase.rpc('update_watch_history_v2', {
          p_user_id: currentUser.id,
          p_tmdb_id: data.tmdbId.toString(),
          p_data: data,
          p_idempotency_key: key
        });

        if (!error) {
          // Only log on first successful save after failures
          if (attempt > 0) {
            console.log(`[Sync] ✓ Recovered - saved ${data.title}`);
          }
          const pendingKey = `amx_pending_watch_history_${user.id}`;
          localStorage.removeItem(pendingKey);
          return true;
        }

        lastError = error;
      } catch (err) {
        lastError = err;
      }

      // Exponential backoff before retry
      if (attempt < retries - 1 && isNavigatorOnline()) {
        await new Promise(resolve => setTimeout(resolve, 500 * Math.pow(2, attempt)));
      }
    }

    if (version !== historyVersion.current || currentUser.id !== userRef.current?.id) return false;
    // Only log once after all retries failed
    if (lastError?.message?.includes('AbortError') || isLikelyNetworkError(lastError) || !isNavigatorOnline()) {
      // Silent fail for abort errors (common during navigation)
      const pendingKey = `amx_pending_watch_history_${currentUser.id}`;
      localStorage.setItem(pendingKey, JSON.stringify(data));
    } else {
      console.warn('[Sync] Failed to save progress, using local backup.');
      const pendingKey = `amx_pending_watch_history_${currentUser.id}`;
      localStorage.setItem(pendingKey, JSON.stringify(data));
    }
    return false;
  };

  const updateProgress = async (data: WatchProgress) => {
    const mergedData = mergeWatchProgress(history[data.tmdbId], data);

    // 1. Immediate Local Update (Fast/Optimistic)
    setHistory((prev) => ({
      ...prev,
      [mergedData.tmdbId]: mergeWatchProgress(prev[mergedData.tmdbId], mergedData)
    }));

    if (typeof window !== 'undefined' && user?.id) {
      window.dispatchEvent(new CustomEvent(WATCH_PROGRESS_EVENT, {
        detail: {
          userId: user.id,
          data: mergedData,
        },
      }));
    }

    // Update ref for the debounced caller
    latestDataRef.current = mergedData;

    if (!user) return;

    // 2. Debounced Remote Update (Netflix-style efficient sync)
    // Clear existing timeout to reset the timer
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    // Set new timeout (5 seconds debounce - reduced from 10s)
    saveTimeoutRef.current = setTimeout(async () => {
      const currentData = latestDataRef.current;
      if (!currentData) return;
      // Generate idempotency key for this debounced batch
      const key = generateIdempotencyKey('watch_history', user.id, currentData.tmdbId.toString());
      await syncToSupabase(currentData, key);
    }, APP_CONSTANTS.DEBOUNCE_DELAY); // 5 second debounce window
  };

  // Cleanup on unmount - save to localStorage only (prevents infinite loop)
  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
      // Save to localStorage during unmount - no async, no state updates!
      const currentData = latestDataRef.current;
      if (currentData && user?.id) {
        try {
          const pendingKey = `amx_pending_watch_history_${user.id}`;
          localStorage.setItem(pendingKey, JSON.stringify(currentData));
        } catch (err) {
          // Ignore errors during unmount
        }
      }
      latestDataRef.current = null;
    };
  }, [user?.id]);

  const getProgress = (tmdbId: string) => {
    return history[tmdbId];
  };

  const getContinueWatching = useCallback((): WatchProgress[] => {
    const minTimeThreshold = 10; // Must have watched at least 10 seconds
    const maxAgeMs = 30 * 24 * 60 * 60 * 1000; // 30 days max age
    const now = Date.now();
    const items = Object.values(history) as WatchProgress[];

    return items
      .filter(item => {
        // Must have watched at least threshold seconds
        if (item.time < minTimeThreshold) return false;

        // Don't show items older than 30 days
        if (now - item.lastUpdated > maxAgeMs) return false;

        // If we have duration data, filter out completed items (>95%)
        if (item.duration > 0) {
          const progress = item.time / item.duration;
          if (progress >= 0.95) return false;
        }

        // Include item (duration unknown = assume not completed)
        return true;
      })
      .sort((a, b) => b.lastUpdated - a.lastUpdated);
  }, [history]);

  // Force flush pending progress immediately (for logout scenarios)
  const flushNow = useCallback(async () => {
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = null;
    }
    const currentData = latestDataRef.current;
    if (currentData && userRef.current) {
      await syncToSupabase(currentData);
    }
  }, []);

  return { history, updateProgress, getProgress, getContinueWatching, isLoading, flushNow };
};
