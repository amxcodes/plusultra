import React, { useEffect, useState } from 'react';
import type { StudioShellProps } from '../StudioShell';
import { TubeCard, mediaKey } from '../../tube/TubeCard';
import { Movie, Playlist, Profile, NavItem } from '../../../types';
import { useAuth } from '../../../lib/AuthContext';
import { SocialService } from '../../../lib/social';
import { StudioSkeleton } from '../system/StudioSkeleton';
import { StudioPlaylistCard } from './StudioPlaylistsPage';

interface StudioProfilePageProps {
  app: StudioShellProps;
  userId?: string;
  onPlaylistSelect: (playlist: Playlist) => void;
  onMovieSelect?: (movie: Movie) => void;
}

type ProfileStats = {
  historyCount: number;
  playlistsCount: number;
  likedPlaylistsCount: number;
  totalPlaylistViews: number;
};

export const StudioProfilePage: React.FC<StudioProfilePageProps> = ({ app, userId, onPlaylistSelect }) => {
  const { user } = useAuth();
  const targetUserId = userId || user?.id;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [followStats, setFollowStats] = useState({ followers: 0, following: 0 });
  const [isFollowing, setIsFollowing] = useState(false);
  const [loading, setLoading] = useState(true);

  const isOwnProfile = Boolean(user?.id && targetUserId === user.id);

  useEffect(() => {
    if (!targetUserId) return;
    let cancelled = false;
    setLoading(true);

    Promise.all([
      SocialService.getProfile(targetUserId),
      SocialService.getPlaylists(targetUserId),
      SocialService.getUserStats(targetUserId),
      SocialService.getFollowStats(targetUserId),
      user?.id && user.id !== targetUserId ? SocialService.isFollowing(user.id, targetUserId) : Promise.resolve(false),
    ])
      .then(([nextProfile, nextPlaylists, nextStats, nextFollowStats, nextIsFollowing]) => {
        if (cancelled) return;
        setProfile(nextProfile);
        setPlaylists(nextPlaylists || []);
        setStats(nextStats);
        setFollowStats(nextFollowStats || { followers: 0, following: 0 });
        setIsFollowing(Boolean(nextIsFollowing));
      })
      .catch(error => {
        console.error('Failed to load Studio profile', error);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [targetUserId, user?.id]);

  const toggleFollow = async () => {
    if (!user?.id || !targetUserId || isOwnProfile) return;
    const next = !isFollowing;
    setIsFollowing(next);
    setFollowStats(current => ({ ...current, followers: Math.max(current.followers + (next ? 1 : -1), 0) }));
    try {
      if (next) await SocialService.followUser(user.id, targetUserId);
      else await SocialService.unfollowUser(user.id, targetUserId);
    } catch (error) {
      console.error('Failed to update follow state', error);
      setIsFollowing(!next);
      setFollowStats(current => ({ ...current, followers: Math.max(current.followers + (next ? -1 : 1), 0) }));
    }
  };

  if (loading) {
    return (
      <div className="space-y-8 pb-20">
        <StudioSkeleton className="h-56 rounded-[32px]" />
        <div className="grid grid-cols-2 gap-5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {Array.from({ length: 8 }).map((_, index) => <StudioSkeleton key={index} className="aspect-[4/5]" />)}
        </div>
      </div>
    );
  }

  if (!profile) {
    return <div className="rounded-[28px] border border-white/8 bg-white/[0.035] p-10 text-center text-white/45">Profile not found.</div>;
  }

  return (
    <div className="glass-feed pb-20">
      <section className="tube-profile-banner mb-8">
        <div>
          {profile.avatar_url ? <img src={profile.avatar_url} alt="" /> : <div className="tube-avatar" aria-hidden="true">{(profile.username || 'U')[0].toUpperCase()}</div>}
          <div className="min-w-0"><h1>{profile.username}</h1><small>{followStats.followers} followers · {followStats.following} following</small></div>
          {isOwnProfile && <button className="tube-action" onClick={() => app.setActiveTab(NavItem.SETTINGS)}>Settings</button>}
          {!isOwnProfile && <button className="tube-action" aria-pressed={isFollowing} onClick={toggleFollow}>{isFollowing ? 'Following' : 'Follow'}</button>}
        </div>
        <dl>
          <div><dt>Playlists</dt><dd>{playlists.length}</dd></div>
          <div><dt>Playlist views</dt><dd>{stats?.totalPlaylistViews || 0}</dd></div>
          <div><dt>Titles watched</dt><dd>{stats?.historyCount || 0}</dd></div>
          <div><dt>Liked playlists</dt><dd>{stats?.likedPlaylistsCount || 0}</dd></div>
        </dl>
      </section>

      {isOwnProfile && app.canStream && app.continueWatching.length > 0 &&
        <section className="mb-8">
          <div className="tube-heading"><h2>Continue watching</h2>
            <button className="tube-action" onClick={() => app.openViewAll({ title: 'Continue Watching', movies: app.continueWatching })}>View history</button>
          </div>
          <div className="tube-grid">{app.continueWatching.slice(0, 4).map(movie =>
            <TubeCard key={mediaKey(movie)} movie={movie} onSelect={app.onMovieSelect} onPlay={app.onContinueWatchingSelect} onAddToPlaylist={app.openPlaylistModal} />)}
          </div>
        </section>}
      <section>
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-2xl font-black text-white">{isOwnProfile ? 'Your playlists' : 'Playlists'}</h2>
          {isOwnProfile ? <button className="tube-action" onClick={() => app.setActiveTab(NavItem.PLAYLISTS)}>Manage playlists</button> : <div className="text-sm font-semibold text-white/50">{playlists.length}</div>}
        </div>
        {playlists.length > 0 ? (
          <div className="grid grid-cols-2 gap-x-5 gap-y-9 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {playlists.map(playlist => (
              <StudioPlaylistCard key={playlist.id} playlist={playlist} onClick={() => onPlaylistSelect(playlist)} />
            ))}
          </div>
        ) : (
          <div className="rounded-[28px] border border-white/8 bg-white/[0.035] p-10 text-center text-white/45">No playlists yet.</div>
        )}
      </section>
    </div>
  );
};
