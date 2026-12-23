import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Compass, History, ListVideo, RefreshCw } from 'lucide-react';
import { Movie, NavItem as Tab } from '../../types';
import { requests as api, TmdbService } from '../../services/tmdb';
import { studioProviders } from '../studio/system/StudioProviderBrand';
import { StudioPlaylistCard } from '../studio/pages/StudioPlaylistsPage';
import type { StudioShellProps } from '../studio/StudioShell';
import { useWatchHistory } from '../useWatchHistory';
import { mediaKey, TubeCard, type TubeCardProps } from './TubeCard';

type Topic = { label: string; url?: string; items?: Movie[]; seed?: string; type?: 'tv' | 'movie'; trailers?: boolean };
const genre = (label: string, url: string, type?: Topic['type']): Topic => ({ label, url, type });
const movies = [genre('Now playing', api.fetchNowPlaying), genre('Top rated', api.fetchTopRated),
  genre('Action', api.fetchActionMovies), genre('Comedy', api.fetchComedyMovies), genre('Horror', api.fetchHorrorMovies),
  genre('Romance', api.fetchRomanceMovies), genre('Documentaries', api.fetchDocumentaries), genre('Coming soon', api.fetchUpcoming)];
const shows = [genre('Popular', api.fetchTvPopular), genre('Airing today', api.fetchAiringToday), genre('On the air', api.fetchOnTheAir)];
const anime = [genre('Trending', api.fetchAnimeTrending), genre('Films', api.fetchAnimeMovies), genre('Action', api.fetchAnimeAction.replace('16,28', '16,10759')), genre('Drama', api.fetchAnimeTrending.replace('with_genres=16', 'with_genres=16,18'))];
const drama = [genre('Trending', api.fetchAsianDramas), genre('Korean', api.fetchKDramas), genre('Chinese', api.fetchCDramas), genre('Japanese', api.fetchJDramas)];
const providers = (type: 'movie' | 'tv') => studioProviders.map(p => genre(p.label, api.fetchByProvider.replace('/movie?', '/' + type + '?') + p.id, type));

function Topics({ topics, active, pick }: { topics: Topic[]; active: number; pick: (index: number) => void }) {
  const row = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState([false, false]);
  useEffect(() => {
    const node = row.current;
    const sync = () => setEdges([node.scrollLeft > 2, node.scrollLeft + node.clientWidth < node.scrollWidth - 2]);
    const observer = new ResizeObserver(sync);
    observer.observe(node);
    node.addEventListener('scroll', sync, { passive: true });
    sync();
    return () => { observer.disconnect(); node.removeEventListener('scroll', sync); };
  }, [topics.length]);
  return <div className="tube-topics tube-frost">
    {edges[0] && <button className="tube-icon" aria-label="Previous categories" onClick={() => row.current.scrollBy({ left: -320 })}><ChevronLeft size={19} /></button>}
    <div className="tube-chips" ref={row} role="group" aria-label="Filter titles">
      {topics.map(({ label }, index) => <button key={index + label} aria-pressed={active === index} onClick={event => {
        pick(index);
        event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        window.scrollTo(0, 0);
      }}>{label}</button>)}
    </div>
    {edges[1] && <button className="tube-icon" aria-label="More categories" onClick={() => row.current.scrollBy({ left: 320 })}><ChevronRight size={19} /></button>}
  </div>;
}

function TrailerFeed({ app }: { app: StudioShellProps }) {
  const [region, setRegion] = useState(0);
  const groups = app.latestTrailerGroups.filter(group => group.trailers.length);
  if (!groups.length) return <p className="tube-empty">No trailers available right now.</p>;
  return <>
    <div className="tube-heading"><h2>Latest trailers</h2>
      <select aria-label="Country" value={region} onChange={e => setRegion(Number(e.target.value))}>
        {groups.map(({ country }, i) => <option key={country.code} value={i}>{country.label}</option>)}
      </select>
    </div>
    <div className="tube-grid">{(groups[region] || groups[0]).trailers.map(trailer =>
      <a key={trailer.url} href={trailer.url} target="_blank" rel="noreferrer" className="tube-card">
        <div className="tube-art"><img src={trailer.thumbnailUrl} alt="" loading="lazy" /><span className="tube-stamp">Trailer ↗</span></div>
        <div className="tube-caption"><div className="tube-title"><strong>{trailer.title}</strong><span>{trailer.sourceName || trailer.channelTitle}</span></div></div>
      </a>)}</div>
  </>;
}

type FeedProps = { app: StudioShellProps; actions: Omit<TubeCardProps, 'movie'> };
export const feedTabs = [Tab.DASHBOARD, Tab.MOVIES, Tab.SERIES, Tab.ANIME, Tab.ASIAN_DRAMA, Tab.FOR_YOU, Tab.NEWS];

export function TubeFeed({ app, actions }: FeedProps) {
  const tab = app.activeTab;
  const home = tab === Tab.DASHBOARD;
  const [index, setIndex] = useState(0);
  const [source, setSource] = useState<'movie' | 'tv'>('movie');
  const topics: Topic[] = (() => {
    switch (tab) {
      case Tab.MOVIES: return [...movies, ...(app.canStream ? providers('movie') : [])];
      case Tab.SERIES: return [...shows, ...(app.canStream ? providers('tv') : [])];
      case Tab.ANIME: return anime;
      case Tab.ASIAN_DRAMA: return drama;
      case Tab.NEWS: return providers(source);
      case Tab.FOR_YOU: return [];
      default: return [genre('All', api.fetchTrending), genre('Movies', api.fetchNowPlaying), genre('Series', api.fetchTvPopular),
        genre('Anime', api.fetchAnimeTrending), genre('Asian drama', api.fetchAsianDramas), ...movies.slice(1),
        { label: 'Trailers', trailers: true }, { label: 'Featured', items: app.featuredMovies }, { label: 'Community', items: app.communityTrending }];
    }
  })();
  if (tab === Tab.FOR_YOU) return <PersonalFeed app={app} actions={actions} />;
  const topic = topics[index] ?? topics[0];
  return <>
    {!home && <div className="tube-heading"><h1>{tab === Tab.NEWS ? 'New releases' : tab}</h1>
      {tab === Tab.NEWS && <select aria-label="Media type" value={source} onChange={event => setSource(event.target.value as typeof source)}><option value="movie">Movies</option><option value="tv">Series</option></select>}
    </div>}
    <Topics topics={topics} active={index} pick={setIndex} />
    {topic.trailers ? <TrailerFeed app={app} /> :
      <Results key={topic.label + source} app={app} actions={actions} topic={topic} home={home && index === 0} />}
  </>;
}

function PersonalFeed({ app, actions }: FeedProps) {
  const { history, isLoading } = useWatchHistory();
  const [index, setIndex] = useState(0);
  const topics: Topic[] = useMemo(() => [
    ...Object.values(history).sort((a, b) => b.lastUpdated - a.lastUpdated).slice(0, 5)
      .map(item => ({ label: 'Because you watched ' + (item.title || 'a title'), seed: item.tmdbId, type: item.type })),
    movies[0], movies[movies.length - 1], genre('Trending', api.fetchTrending),
  ], [history]);
  if (isLoading) return <Skeleton />;
  const topic = topics[index] || topics[0];
  return <><div className="tube-heading"><h1>For You</h1></div>
    <Topics topics={topics} active={index} pick={setIndex} />
    <Results key={topic.seed || topic.label} app={app} actions={actions} topic={topic} />
  </>;
}

function Skeleton() {
  return <div className="tube-grid" role="status" aria-label="Loading titles">
    {Array.from({ length: 6 }, (_, i) => <div className="tube-placeholder" key={i}><div className="tube-art" /></div>)}
  </div>;
}

function Results({ topic, app, actions, home }: FeedProps & { topic: Topic; home?: boolean }) {
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [items, setItems] = useState<Movie[]>([]);
  const [loading, setLoading] = useState(!topic.items);
  const [more, setMore] = useState(false);
  const { seed, url, type } = topic;
  useEffect(() => {
    if (!seed && !url) return;
    let cancelled = false;
    setLoading(true);
    const request = seed ? TmdbService.getRecommendations(seed, type)
      : TmdbService.getCategory(url + '&page=' + page, type);
    request.then(result => {
      if (cancelled) return;
      setItems(prev => page === 1 ? result : [...prev, ...result]);
      setMore(Boolean(url && result.length && page < 500));
    }).catch(() => { if (!cancelled) setMore(false); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [seed, url, type, page, retry]);
  const unique = new Map<string, Movie>();
  for (const movie of topic.items || items) {
    if (movie.title && !unique.has(mediaKey(movie))) unique.set(mediaKey(movie), movie);
  }
  const list = Array.from(unique.values());
  const withHistory = home && app.canStream && app.continueWatching.length > 0;
  const withPlaylists = home && app.featuredPlaylists.length > 0;
  const grid = (titles: Movie[], resume = false) => <div className="tube-grid">
    {titles.map(movie => <TubeCard key={mediaKey(movie)} movie={movie} {...actions}
      onPlay={resume ? app.onContinueWatchingSelect : actions.onPlay} />)}
  </div>;
  const continueShelf = <section className="tube-shelf">
    <div className="tube-heading"><h2><History size={22} />Continue Watching</h2>
      <button onClick={() => app.openViewAll({ title: 'Continue Watching', movies: app.continueWatching })}>View all <ChevronRight size={16} /></button>
    </div>{grid(app.continueWatching.slice(0, 3), true)}
  </section>;
  return <>
    {grid(list.slice(0, withHistory ? 6 : withPlaylists ? 12 : undefined))}
    {loading && !list.length && <Skeleton />}
    {!loading && !list.length && <div className="tube-empty">
      <Compass size={34} />No titles available here yet.
      {url || seed ? <button onClick={() => setRetry(value => value + 1)}><RefreshCw size={16} />Retry</button>
        : <button onClick={() => app.setActiveTab(Tab.MOVIES)}>Explore movies</button>}
    </div>}
    {withHistory && continueShelf}
    {withHistory && grid(list.slice(6, withPlaylists ? 12 : undefined))}
    {withPlaylists && <section className="tube-shelf">
      <div className="tube-heading"><h2><ListVideo size={22} />Featured playlists</h2><button onClick={() => app.setActiveTab(Tab.PLAYLISTS)}>Playlists <ChevronRight size={16} /></button></div>
      <div className="tube-grid">{app.featuredPlaylists.slice(0, 3).map(playlist =>
        <StudioPlaylistCard key={playlist.id} playlist={playlist} onClick={() => app.onPlaylistSelect(playlist)} />)}</div>
    </section>}
    {withPlaylists && grid(list.slice(12))}
    {more && <button className="tube-more" disabled={loading} onClick={() => setPage(page + 1)}>{loading ? 'Loading…' : 'Show more'}</button>}
  </>;
}
