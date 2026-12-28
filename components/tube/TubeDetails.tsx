import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { similarTitles } from '../../services/similarTitles';
import { EpisodeBrowser, CastRow } from './WatchSections';
import { PlayerPage } from '../PlayerPage';
import { ShareMovieModal } from '../ShareMovieModal';
import { ChevronLeft, BookmarkPlus, Download, Expand, GripHorizontal, Minimize2, Send, X } from 'lucide-react';
import type { Movie } from '../../types';
import { TmdbService } from '../../services/tmdb';
import type { StudioShellProps } from '../studio/StudioShell';
import { imageAt, mediaKey, TubeCard } from './TubeCard';
import { TitleDiscussion } from './TitleDiscussion';
import { TrailerDialog } from './TrailerDialog';

interface DetailsProps {
  movie: Movie;
  playing: boolean;
  app: StudioShellProps;
  onPlay?: (movie: Movie, season?: number, episode?: number) => void;
  onSelect: (movie: Movie) => void;
  onAddToPlaylist: (movie: Movie) => void;
}

type Season = Awaited<ReturnType<typeof TmdbService.getSeasonDetails>>;

export function TubeDetails({ movie, app, playing, onPlay, onSelect, onAddToPlaylist }: DetailsProps) {
  const stream = playing ? app.stream : null;
  const mini = playing && !app.selectedMovie;
  const [left, setLeft] = useState(false);
  const [top, setTop] = useState(false);
  const [sharing, setSharing] = useState(false);
  const stage = React.useRef<HTMLDivElement>(null);
  const drag = React.useRef<{ x: number; y: number }>(null);
  React.useLayoutEffect(() => {
    if (!mini) window.scrollTo(0, 0);
  }, [mini, playing, stream?.season, stream?.episode]);

  useEffect(() => {
    const shortcuts = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey ||
          (event.target as Element)?.closest?.('input, textarea, select, [contenteditable]') ||
          document.fullscreenElement || document.querySelector('dialog[open],[role=dialog],[role=menu],.tube-results,#episode-picker-panel,.player-toolbar .animate-in')) return;
      if (sharing && event.key === 'Escape') { setSharing(false); return; }
      if (!playing || sharing) return;
      if (event.key.toLowerCase() === 'i') {
        if (mini) app.onMovieSelect(movie);
        else app.onMinimize();
      }
      if (mini && event.key === 'Escape') app.onStop();
    };
    document.addEventListener('keydown', shortcuts);
    return () => document.removeEventListener('keydown', shortcuts);
  }, [playing, sharing, mini, app, movie]);
  const [title, setTitle] = useState(movie);
  const [artReady, setArtReady] = useState(false);
  const [showTrailer, setShowTrailer] = useState(false);
  const [relatedLimit, setRelatedLimit] = useState(8);
  const [related, setRelated] = useState<Movie[]>();
  const [chosen, choose] = useState<number>();
  const [episodes, setEpisodes] = useState<Season>();
  const type = movie.mediaType || 'movie';
  const tv = type === 'tv';
  const id = String(movie.id);
  const seasons = (title.seasons || []).filter(item => item.episode_count > 0);
  const resume = app.continueWatching.find(item => mediaKey(item) === mediaKey(movie)) || movie;
  const season = chosen ?? stream?.season ?? resume.season ?? 1;
  useEffect(() => { choose(undefined); }, [stream?.season, stream?.episode]);
  const start = season === (resume.season ?? 1) ? resume.episode ?? 1 : 1;
  const saved = app.offlineDownloads?.filter(entry => entry.status === 'completed') || [];
  useEffect(() => {
    let active = true;
    void TmdbService.getDetails(id, type).then(data => {
      if (active && data.title) setTitle(prev => ({ ...prev, ...data, mediaType: type, id: movie.id, imageUrl: data.imageUrl || prev.imageUrl, backdropUrl: data.backdropUrl || prev.backdropUrl }));
    }).catch(() => {});
    void similarTitles(movie).then(data => {
      if (active) setRelated(data);
    }).catch(() => { if (active) setRelated([]); });
    return () => { active = false; };
  }, [id, type]);

  useEffect(() => {
    if (!tv) return;
    let active = true;
    setEpisodes(undefined);
    void TmdbService.getSeasonDetails(id, season).then(data => {
      if (active) setEpisodes(data);
    }).catch(() => { if (active) setEpisodes(null); });
    return () => { active = false; };
  }, [id, tv, season]);

  const canExpand = Boolean(title.director || title.description?.length > 160);
  const isResume = resume.progress > 0 && (!tv || (season === (resume.season ?? 1) && start === resume.episode));
  const art = imageAt(title.backdropUrl || title.imageUrl, 'w1280');
  return <div className="watch-page" data-mini={mini} data-left={left} data-top={top}>
      <div className="tube-stage">
        <section>
          <div className="watch-screen" ref={stage}>
            {stream ? <PlayerPage inline movie={stream.movie} season={stream.season} episode={stream.episode}
              offlinePlaybackUrl={stream.offlineUrl} onPlayEpisode={app.onEpisodeChange} onBack={app.onStop} />
              : <div className="tube-preview" aria-busy={!!art && !artReady}>{art && <img key={art} src={art} alt="" onLoad={() => setArtReady(true)} onError={event => { event.currentTarget.hidden = true; setArtReady(true); }} />}</div>}
            {mini && <div className="mini-handle">
              <button className="tube-icon" aria-label="Expand player" title="Expand (I)" onClick={() => app.onMovieSelect(movie)}><Expand size={17} /></button>
              <div onPointerDown={event => {
                event.currentTarget.setPointerCapture(event.pointerId);
                drag.current = { x: event.clientX, y: event.clientY };
              }} onPointerMove={event => {
                if (drag.current) stage.current.style.translate = (event.clientX - drag.current.x) + 'px ' + (event.clientY - drag.current.y) + 'px';
              }} onLostPointerCapture={event => {
                if (!drag.current) return;
                const bounds = stage.current.getBoundingClientRect();
                setLeft(bounds.left + bounds.width / 2 < innerWidth / 2);
                setTop(bounds.top + bounds.height / 2 < innerHeight / 2);
                stage.current.style.translate = '';
                drag.current = null;
              }}><GripHorizontal size={17} /><strong>{title.title}{tv && ' · S' + stream.season + ' E' + stream.episode}</strong></div>
              <button className="tube-icon" aria-label="Stop playback" title="Stop playback (Esc)" onClick={app.onStop}><X size={18} /></button>
            </div>}
          </div>
          <h1><button className="tube-icon" aria-label="Return to browsing" title="Return to browsing" onClick={playing ? app.onMinimize : app.closeDetail}><ChevronLeft size={21} /></button>{title.title}{stream && tv && <small> · S{stream.season} E{stream.episode}</small>}</h1>
          <div className="tube-meta">
            <span>{[title.year, tv ? 'Series' : 'Movie', typeof title.duration === 'string' && title.duration, ...(title.genre || [])].filter(Boolean).join(' · ')}</span>
            {stream && <button title="Miniplayer (I)" onClick={app.onMinimize}><Minimize2 size={18} />Miniplayer</button>}
            {stream && <button aria-label="Stop playback" onClick={app.onStop}>Stop</button>}
            {!playing && onPlay && <button className="tube-action primary" onClick={() => onPlay(title, season, start)}>
              {isResume ? 'Resume' : 'Watch'}{tv && ' S' + season + ' E' + start}
            </button>}
            {!playing && title.trailerKey && title.trailerSite === 'YouTube' && <button onClick={() => setShowTrailer(true)}>Trailer</button>}
            <button onClick={() => setSharing(true)}><Send size={17} />Share</button>
            <button onClick={() => onAddToPlaylist(title)}><BookmarkPlus size={19} />Save</button>
          </div>
          {!canExpand && title.description && <p className="tube-description">{title.description}</p>}
          {canExpand && <details className="tube-description">
            <summary>{title.description || title.tagline || 'About this title'}</summary>
            {title.director && <p>{tv ? 'Created' : 'Directed'} by {title.director}</p>}
          </details>}
          {onPlay && saved.map(entry => <button className="tube-offline" key={entry.id} onClick={() => app.onPlayOffline(entry)}>
            <Download size={17} /> Play offline {tv && 'S' + entry.season + ' E' + entry.episode}
          </button>)}
          {tv && <EpisodeBrowser title={title} seasons={seasons} season={season} choose={choose} data={episodes}
            active={stream || resume} playing={playing} onPlay={onPlay} />}
          <CastRow title={title} />
          <TitleDiscussion id={movie.id} type={type} />
        </section>
        {!related && <aside className="watch-loading" role="status" aria-label="Loading recommendations">
          {Array.from({ length: 6 }, (_, index) => <div key={index}><i /><span><i /><i /></span></div>)}
        </aside>}
        {related?.length > 0 && <aside className="tube-related"><h2>More like this</h2>
          {related.slice(0, relatedLimit).map(item => <TubeCard key={mediaKey(item)} movie={item} onSelect={onSelect} onPlay={onPlay} onAddToPlaylist={onAddToPlaylist} />)}
          {related.length > relatedLimit && <button className="tube-action" onClick={() => setRelatedLimit(value => value + 8)}>More matches</button>}
        </aside>}
      </div>
      {!mini && sharing && <Dialog.Root open onOpenChange={setSharing}>
        <Dialog.Content className="tube-save" aria-describedby={undefined}>
          <Dialog.Title className="sr-only">Share title</Dialog.Title>
          <ShareMovieModal movie={title} onClose={() => setSharing(false)} />
        </Dialog.Content>
      </Dialog.Root>}
      {!mini && showTrailer && <TrailerDialog videoId={title.trailerKey} title={title.title + ' trailer'} onClose={() => setShowTrailer(false)} />}
  </div>;
}
