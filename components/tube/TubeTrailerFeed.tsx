import { useEffect, useState } from 'react';
import type { CountryTrailerGroup } from '../../services/latestTrailers';
import { requests, TmdbService } from '../../services/tmdb';
import { TrailerDialog } from './TrailerDialog';
import { imageAt, mediaKey } from './TubeCard';

interface Trailer {
  id: string;
  title: string;
  videoId: string;
  image?: string;
  source: string;
}

export function TubeTrailerFeed({ groups }: { groups: CountryTrailerGroup[] }) {
  const [country, setCountry] = useState('all');
  const [catalog, setCatalog] = useState<Trailer[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Trailer>();
  const sourceGroups = groups.filter(group => group.trailers.length);
  const needsCatalog = sourceGroups.length === 0;

  useEffect(() => {
    if (!needsCatalog) return;
    let current = true;
    setLoading(true);
    void Promise.all([requests.fetchUpcoming, requests.fetchNowPlaying, requests.fetchTvPopular]
      .map(path => TmdbService.getCategory(path))).then(async lists => {
        const titles = [...new Map(lists.flatMap(list => list.slice(0, 8)).map(movie => [mediaKey(movie), movie])).values()];
        const details = await Promise.all(titles.map(async movie => {
          const data = await TmdbService.getDetails(String(movie.id), movie.mediaType || 'movie');
          if (!data.trailerKey || data.trailerSite !== 'YouTube') return null;
          return {
            id: mediaKey(movie), title: movie.title, videoId: data.trailerKey,
            image: imageAt(movie.backdropUrl || movie.imageUrl), source: movie.mediaType === 'tv' ? 'Series' : 'Movie',
          };
        }));
        if (current) setCatalog(details.filter(item => item !== null));
      }).catch(console.error).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [needsCatalog]);

  const rows = needsCatalog ? catalog : [...new Map(sourceGroups
    .filter(group => country === 'all' || country === group.country.code)
    .flatMap(group => group.trailers.map(item => [item.videoId, {
      id: item.videoId, title: item.title, videoId: item.videoId, image: item.thumbnailUrl, source: item.sourceName || item.channelTitle,
    }] as const))).values()];

  return <section className="tube-trailer-feed">
    <div className="tube-heading"><h2>Trailers</h2>
      {sourceGroups.length > 0 && <select aria-label="Trailer region" value={country} onChange={event => setCountry(event.target.value)}>
        <option value="all">All regions</option>
        {sourceGroups.map(({ country }) => <option key={country.code} value={country.code}>{country.label}</option>)}
      </select>}
    </div>
    {needsCatalog && loading ? <p role="status">Finding official trailers…</p> :
      rows.length ? <div className="tube-grid">{rows.map(item =>
        <button className="tube-card" key={item.id} onClick={() => setSelected(item)}>
          <span className="tube-art">{item.image && <img src={item.image} alt="" loading="lazy" />}</span>
          <span className="tube-caption"><span className="tube-title"><strong>{item.title}</strong><span>{item.source}</span></span></span>
        </button>)}</div> : <p>No trailers available right now.</p>}
    {selected && <TrailerDialog title={selected.title} videoId={selected.videoId} onClose={() => setSelected(undefined)} />}
  </section>;
}
