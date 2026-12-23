import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { BookmarkPlus, Download, X } from 'lucide-react';
import type { Movie } from '../../types';
import { TmdbService } from '../../services/tmdb';
import type { StudioShellProps } from '../studio/StudioShell';
import { imageAt, mediaKey, TubeCard } from './TubeCard';
import { TitleDiscussion } from './TitleDiscussion';
import { TrailerDialog } from './TrailerDialog';

interface DetailsProps {
  movie: Movie;
  app: StudioShellProps;
  onPlay?: (movie: Movie, season?: number, episode?: number) => void;
  onSelect: (movie: Movie) => void;
  onAddToPlaylist: (movie: Movie) => void;
}

type Season = Awaited<ReturnType<typeof TmdbService.getSeasonDetails>>;

export function TubeDetails({ movie, app, onPlay, onSelect, onAddToPlaylist }: DetailsProps) {
  const [title, setTitle] = useState(movie);
  const [showTrailer, setShowTrailer] = useState(false);
  const [related, setRelated] = useState<Movie[]>([]);
  const [chosen, choose] = useState<number>();
  const [episodes, setEpisodes] = useState<Season>();
  const type = movie.mediaType || 'movie';
  const tv = type === 'tv';
  const id = String(movie.id);
  const seasons = (title.seasons || []).filter(item => item.episode_count > 0);
  const resume = app.continueWatching.find(item => mediaKey(item) === mediaKey(movie)) || movie;
  const season = chosen ?? resume.season ?? 1;
  const start = season === (resume.season ?? 1) ? resume.episode ?? 1 : 1;
  const saved = app.offlineDownloads?.filter(entry => entry.status === 'completed') || [];
  useEffect(() => {
    let active = true;
    void TmdbService.getDetails(id, type).then(data => {
      if (active && data.title) setTitle(prev => ({ ...prev, ...data, imageUrl: data.imageUrl || prev.imageUrl, backdropUrl: data.backdropUrl || prev.backdropUrl }));
    }).catch(() => {});
    void TmdbService.getRecommendations(id, type).then(data => {
      if (active) setRelated(data.slice(0, 12));
    }).catch(() => {});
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

  const canExpand = Boolean(title.director || title.cast?.length || title.description?.length > 160);
  const isResume = resume.progress > 0 && (!tv || (season === (resume.season ?? 1) && start === resume.episode));
  const art = imageAt(title.backdropUrl || title.imageUrl, 'w1280');
  return <Dialog.Root open onOpenChange={open => { if (!open) app.closeDetail(); }}>
    <Dialog.Content className="tube-watch" aria-describedby={undefined}>
      <div className="tube-watch-bar tube-frost">
        <Dialog.Close className="tube-action" aria-label="Close title details"><X size={17} /> Close</Dialog.Close>
      </div>
      <div className="tube-stage">
        <section>
          <div className="tube-preview">
            {art && <img src={art} alt="" />}
          </div>
          <Dialog.Title>{title.title}</Dialog.Title>
          <div className="tube-meta">
            <span>{[title.year, tv ? 'Series' : 'Movie', typeof title.duration === 'string' && title.duration, ...(title.genre || [])].filter(Boolean).join(' · ')}</span>
            {onPlay && <button className="tube-action primary" onClick={() => onPlay(title, season, start)}>
              {isResume ? 'Resume' : 'Watch'}{tv && ' S' + season + ' E' + start}
            </button>}
            {title.trailerKey && title.trailerSite === 'YouTube' && <button onClick={() => setShowTrailer(true)}>Trailer</button>}
            <button onClick={() => onAddToPlaylist(title)}><BookmarkPlus size={19} />Save</button>
          </div>
          {!canExpand && title.description && <p className="tube-description">{title.description}</p>}
          {canExpand && <details className="tube-description">
            <summary>{title.description || title.tagline || 'About this title'}</summary>
            {title.director && <p>{tv ? 'Created' : 'Directed'} by {title.director}</p>}
            {title.cast?.length > 0 && <p>Starring {title.cast.slice(0, 8).join(', ')}</p>}
          </details>}
          {onPlay && saved.map(entry => <button className="tube-offline" key={entry.id} onClick={() => app.onPlayOffline(entry)}>
            <Download size={17} /> Play offline {tv && 'S' + entry.season + ' E' + entry.episode}
          </button>)}
          {tv && <section className="tube-episodes">
            <div className="tube-heading"><h2>Episodes</h2>
              <select aria-label="Season" value={season} onChange={event => choose(Number(event.target.value))}>
                {!seasons.some(item => item.season_number === season) && <option value={season}>Season {season}</option>}
                {seasons.map(item => <option key={item.id} value={item.season_number}>{item.name}</option>)}
              </select>
            </div>
            {episodes === undefined ? <p role="status">Loading episodes…</p> : episodes?.episodes.length ?
              episodes.episodes.map(ep => <button key={ep.id} disabled={!onPlay} aria-current={resume.season === season && resume.episode === ep.episode_number}
                onClick={() => onPlay?.(title, season, ep.episode_number)}>
                <div className="tube-art">
                  {(ep.still_path || title.backdropUrl) && <img loading="lazy" src={imageAt(ep.still_path || title.backdropUrl, 'w300')} alt="" />}
                  {ep.runtime > 0 && <span className="tube-stamp">{ep.runtime} min</span>}
                </div>
                <div className="tube-title"><strong>{ep.episode_number}. {ep.name}</strong><span>{ep.air_date}</span><p>{ep.overview}</p></div>
              </button>) : <p>Episode information unavailable.</p>}
          </section>}
          <TitleDiscussion id={movie.id} type={type} />
        </section>
        {related.length > 0 && <aside className="tube-related"><h2>Related titles</h2>
          {related.map(item => <TubeCard key={mediaKey(item)} movie={item} onSelect={onSelect} onPlay={onPlay} onAddToPlaylist={onAddToPlaylist} />)}
        </aside>}
      </div>
      {showTrailer && <TrailerDialog videoId={title.trailerKey} title={title.title + ' trailer'} onClose={() => setShowTrailer(false)} />}
    </Dialog.Content>
  </Dialog.Root>;
}
