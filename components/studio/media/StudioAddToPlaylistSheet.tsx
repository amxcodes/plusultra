import React, { useEffect, useRef, useState } from 'react';
import { Check, Globe, LayoutGrid, Lock, Plus, Search, X } from 'lucide-react';
import { Movie, Playlist } from '../../../types';
import { useAuth } from '../../../lib/AuthContext';
import { SocialService } from '../../../lib/social';
import { StudioButton } from '../system/StudioButton';

interface StudioAddToPlaylistSheetProps {
  movie: Movie;
  onClose: () => void;
}

export const StudioAddToPlaylistSheet: React.FC<StudioAddToPlaylistSheetProps> = ({ movie, onClose }) => {
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState('');
  const { user } = useAuth();
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const filteredPlaylists = playlists.filter(playlist => (
    playlist.name.toLowerCase().includes(searchQuery.toLowerCase())
  ));

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    setLoading(true);
    setError('');
    SocialService.getPlaylists(user.id, { id: movie.id, mediaType: movie.mediaType })
      .then(data => {
        if (cancelled) return;
        setPlaylists(data);
        setAddedIds(new Set(data.filter(list => list.containsTitle).map(list => list.id)));
      })
      .catch(error => {
        if (!cancelled) setError('Could not load playlists. Reopen Save to try again.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id, movie.id, movie.mediaType]);

  useEffect(() => {
    if (isCreating) inputRef.current?.focus();
  }, [isCreating]);

  const handleCreate = async () => {
    if (!user || busy || !newName.trim()) return;
    setBusy('create');
    setError('');

    try {
      const newList = await SocialService.createPlaylist(user.id, newName, '', isPublic);
      if (!newList) throw new Error('Playlist unavailable');
      setPlaylists(prev => [{ ...newList, items_count: 0, items: [] }, ...prev]);
      setNewName('');
      setIsCreating(false);
    } catch (error) {
      setError('Could not create this playlist. Please try again.');
    } finally {
      setBusy(undefined);
    }
  };

  const handleTogglePlaylist = async (playlistId: string) => {
    if (busy) return;
    const isAdded = addedIds.has(playlistId);
    setBusy(playlistId);
    setError('');
    try {
      if (isAdded) await SocialService.removeFromPlaylist(playlistId, String(movie.id), movie.mediaType || 'movie');
      else await SocialService.addToPlaylist(playlistId, movie);
      setAddedIds(prev => {
        const next = new Set(prev);
        if (isAdded) next.delete(playlistId);
        else next.add(playlistId);
        return next;
      });
      setPlaylists(prev => prev.map(playlist => playlist.id === playlistId
        ? { ...playlist, items_count: Math.max((playlist.items_count || 0) + (isAdded ? -1 : 1), 0) }
        : playlist));
    } catch {
      setError('Could not update this playlist. Please try again.');
    } finally {
      setBusy(undefined);
    }
  };

  if (!user) return null;

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/72 p-3 backdrop-blur-md md:items-center" onClick={onClose}>
      <div
        className="studio-glass flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-[28px] border-white/14 bg-[#0b0b0d]/95 shadow-[0_28px_90px_rgba(0,0,0,0.72)]"
        onClick={event => event.stopPropagation()}
      >
        <header className="tube-save-header">
          {(movie.posterUrl || movie.imageUrl) && <img src={movie.posterUrl || movie.imageUrl} alt="" />}
          <div><h2>Save to playlist</h2><p>{movie.title}</p></div>
          <button className="tube-icon" aria-label="Close save dialog" onClick={onClose}><X size={20} /></button>
        </header>
        {error && <p role="alert" className="px-4 pt-4 text-sm text-red-300">{error}</p>}

        {(playlists.length > 5 || searchQuery) && (
          <div className="px-4 pt-4">
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-white/38" size={16} />
              <input
                value={searchQuery}
                onChange={event => setSearchQuery(event.target.value)}
                placeholder="Search playlists..."
                className="h-11 w-full rounded-full border border-white/10 bg-black/28 pl-11 pr-10 text-sm text-white outline-none transition-colors placeholder:text-white/32 focus:border-white/24"
              />
              {searchQuery && (
                <button type="button" onClick={() => setSearchQuery('')} className="absolute right-4 top-1/2 -translate-y-1/2 text-white/38 hover:text-white">
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
        )}

        <div className="studio-scrollbar min-h-[220px] flex-1 space-y-2 overflow-y-auto p-4">
          {loading ? (
            <div className="watch-loading save-loading" role="status" aria-label="Loading playlists"><i /><i /><i /></div>
          ) : filteredPlaylists.length > 0 ? (
            filteredPlaylists.map(playlist => {
              const isAdded = addedIds.has(playlist.id);
              const cover = playlist.items?.[0]?.metadata?.poster_path;

              return (
                <button
                  key={playlist.id}
                  type="button"
                  aria-pressed={isAdded} disabled={!!busy} aria-busy={busy === playlist.id}
                  onClick={() => handleTogglePlaylist(playlist.id)}
                  className={`flex w-full items-center gap-3 rounded-[20px] border p-3 text-left transition-colors ${
                    isAdded ? 'border-[color:var(--studio-accent)] bg-[var(--studio-accent-soft)]' : 'border-white/7 bg-white/[0.035] hover:border-white/18 hover:bg-white/[0.09]'
                  }`}
                >
                  <div className={`flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl ${isAdded ? 'bg-white text-black' : 'bg-white/[0.07] text-white/34'}`}>
                    {isAdded ? <Check size={24} strokeWidth={3} /> : cover ? <img src={cover} alt="" className="h-full w-full object-cover" /> : <LayoutGrid size={20} />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-1 text-sm font-bold text-white">{playlist.name}</div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-white/42">
                      <span className="flex items-center gap-1">{playlist.is_public ? <Globe size={11} /> : <Lock size={11} />}{playlist.is_public ? 'Public' : 'Private'}</span>
                      <span className="h-1 w-1 rounded-full bg-white/24" />
                      <span>{playlist.items_count || 0} items</span>
                    </div>
                  </div>
                </button>
              );
            })
          ) : (
            <div className="flex h-44 flex-col items-center justify-center gap-2 text-white/42">
              <LayoutGrid size={34} />
              <div className="text-sm">{searchQuery ? 'No playlists found' : 'No playlists yet'}</div>
            </div>
          )}
        </div>

        <div className="shrink-0 border-t border-white/8 bg-black/22 p-4">
          {isCreating ? (
            <div className="rounded-[24px] border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.07),rgba(255,255,255,0.025))] p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-bold text-white">Create new shelf</div>
                  <div className="mt-0.5 text-xs text-white/38">{isPublic ? 'Public solo playlist' : 'Private solo playlist'}</div>
                </div>
                <button type="button" className="rounded-full p-2 text-white/42 hover:bg-white/8 hover:text-white" onClick={() => setIsCreating(false)} aria-label="Cancel">
                  <X size={16} />
                </button>
              </div>
              <div className="mt-3 flex gap-2">
                <input
                  ref={inputRef}
                  value={newName}
                  onChange={event => setNewName(event.target.value)}
                  onKeyDown={event => {
                    if (event.key === 'Enter') handleCreate();
                  }}
                  placeholder="Playlist name"
                  className="h-12 min-w-0 flex-1 rounded-full border border-white/10 bg-black/36 px-4 text-sm font-semibold text-white outline-none placeholder:text-white/32 focus:border-white/24"
                />
                <StudioButton type="button" size="icon" variant="subtle" onClick={() => setIsPublic(prev => !prev)} aria-label={isPublic ? 'Public playlist' : 'Private playlist'}>
                  {isPublic ? <Globe size={17} /> : <Lock size={17} />}
                </StudioButton>
              </div>
              <StudioButton type="button" variant="glass" className="mt-3 w-full" disabled={!newName.trim() || !!busy} onClick={handleCreate}>
                Create playlist
              </StudioButton>
            </div>
          ) : (
            <StudioButton type="button" variant="glass" className="w-full" disabled={loading || !!busy} onClick={() => setIsCreating(true)}>
              <Plus size={17} />
              Create new playlist
            </StudioButton>
          )}
        </div>
      </div>
    </div>
  );
};
