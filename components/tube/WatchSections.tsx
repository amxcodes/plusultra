import { useEffect, useRef, useState } from 'react';
import { ArrowDownUp, ChevronLeft, ChevronRight, Grid2X2, List, UserRound } from 'lucide-react';
import type { Movie } from '../../types';
import type { TmdbService } from '../../services/tmdb';
import { imageAt } from './TubeCard';

export function CastRow({ title }: { title: Movie }) {
  const track = useRef<HTMLDivElement>(null);
  const actors: Movie['castProfiles'] = title.castProfiles?.length ? title.castProfiles : (title.cast || []).map(name => ({ name }));
  if (!actors.length) return null;
  const scroll = (direction: number) => track.current.scrollBy({ left: direction * track.current.clientWidth * .85 });
  return <section className="watch-people">
    <div className="tube-heading">
      <h2>Cast</h2>
      <button className="tube-icon" aria-label="Previous cast members" onClick={() => scroll(-1)}><ChevronLeft size={19} /></button>
      <button className="tube-icon" aria-label="Next cast members" onClick={() => scroll(1)}><ChevronRight size={19} /></button>
    </div>
    <div className="portrait-track" ref={track}>
      {actors.map((actor, index) => <article key={actor.name + actor.character + index}>
        <div><UserRound size={34} />
          {actor.profileUrl && <img loading="lazy" decoding="async" src={actor.profileUrl} alt="" onError={event => { event.currentTarget.hidden = true; }} />}
        </div>
        <strong>{actor.name}</strong>
        {actor.character && <small>{actor.character}</small>}
      </article>)}
    </div>
  </section>;
}

type EpisodeProps = {
  title: Movie;
  seasons: Movie['seasons'];
  season: number;
  choose: (value: number) => void;
  data?: Awaited<ReturnType<typeof TmdbService.getSeasonDetails>>;
  active: { season?: number; episode?: number };
  playing: boolean;
  onPlay?: (movie: Movie, season: number, episode: number) => void;
};

export function EpisodeBrowser({ title, seasons, season, choose, data, active, playing, onPlay }: EpisodeProps) {
  const [grid, setGrid] = useState(true);
  const [reverse, setReverse] = useState(false);
  const [page, setPage] = useState(0);
  const episodes = data?.episodes || [];
  const ordered = reverse ? [...episodes].reverse() : episodes;
  const current = (active.season ?? 1) === season ? active.episode : undefined;
  const size = 6;
  const last = Math.max(0, Math.ceil(episodes.length / size) - 1);
  const start = Math.min(last, page) * size;
  useEffect(() => {
    const index = ordered.findIndex(item => item.episode_number === current);
    setPage(Math.max(0, Math.floor(index / size)));
  }, [data, current, reverse, season]);

  return <section className="watch-episodes">
    <div className="tube-heading">
      <h2>Episodes {episodes.length > 0 && <small>{episodes.length}</small>}</h2>
      <select aria-label="Season" value={season} onChange={event => choose(Number(event.target.value))}>
        {!seasons.some(item => item.season_number === season) && <option value={season}>Season {season}</option>}
        {seasons.map(item => <option key={item.id} value={item.season_number}>{item.name || 'Season ' + item.season_number}</option>)}
      </select>
      <button className="tube-icon" aria-label="Newest first" title="Newest first" aria-pressed={reverse} onClick={() => setReverse(!reverse)}><ArrowDownUp size={17} /></button>
      <button className="tube-icon" aria-label={grid ? 'Episode list view' : 'Episode grid view'} onClick={() => setGrid(!grid)}>
        {grid ? <List size={19} /> : <Grid2X2 size={17} />}
      </button>
    </div>
    {data === undefined ? <div role="status" className="episode-cards watch-loading" data-grid="true" aria-label="Loading episodes"><i /><i /><i /></div> : !episodes.length ? <p>Episode information unavailable.</p> :
      <div className="episode-cards" data-grid={grid}>
        {ordered.slice(start, start + size).map(ep => {
          const selected = current === ep.episode_number;
          const still = ep.still_path || title.backdropUrl || title.imageUrl;
          return <button key={ep.id} disabled={!onPlay} aria-current={selected}
            onClick={() => { onPlay?.(title, season, ep.episode_number); window.scrollTo(0, 0); }}>
            <div className="tube-art">
              {still && <img loading="lazy" decoding="async" src={imageAt(still, 'w500')} alt="" />}
              {selected && <b>{playing ? 'Playing' : 'Resume'}</b>}
              {ep.runtime > 0 && <span className="tube-stamp">{ep.runtime} min</span>}
            </div>
            <div className="tube-title">
              <strong>{ep.episode_number}. {ep.name}</strong>
              {ep.air_date && <span>{ep.air_date.length === 10 ? new Date(ep.air_date + 'T00:00:00').toLocaleDateString(undefined, { dateStyle: 'medium' }) : ep.air_date}</span>}
              {ep.overview && <p>{ep.overview}</p>}
            </div>
          </button>;
        })}
      </div>}
    {last > 0 && <div className="episode-pages">
      <button className="tube-icon" aria-label="Previous episodes" disabled={!page} onClick={() => setPage(page - 1)}><ChevronLeft size={19} /></button>
      <select aria-label="Episode range" value={page} onChange={event => setPage(Number(event.target.value))}>
        {Array.from({length: last + 1}, (_, i) => <option key={i} value={i}>Episodes {ordered[i * size].episode_number} – {ordered[Math.min((i+1)*size, episodes.length)-1].episode_number}</option>)}
      </select>
      <button className="tube-icon" aria-label="Next episodes" disabled={page >= last} onClick={() => setPage(page + 1)}><ChevronRight size={19} /></button>
    </div>}
  </section>;
}
