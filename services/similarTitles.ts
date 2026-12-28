import type { Movie } from '../types';
import { TmdbService } from './tmdb';

export type Seed = Pick<Movie, 'id' | 'title' | 'mediaType'>;

export function blendSimilar(seed: Seed, similar: Movie[], recommended: Movie[], watched: ReadonlySet<string> = new Set()) {
  const results = new Map<string, { movie: Movie; rank: number }>();
  const seedKey = (seed.mediaType || 'movie') + '-' + seed.id;
  for (const group of [similar, recommended]) {
    const seen = new Set<string>();
    group.forEach((movie, index) => {
      const key = (movie.mediaType || 'movie') + '-' + movie.id;
      if (!movie.title || !movie.id || key === seedKey || seen.has(key) || watched.has(key)) return;
      seen.add(key);
      // Prefer titles that appear near the top of both independent lists.
      const previous = results.get(key);
      results.set(key, { movie: previous?.movie || movie, rank: (previous?.rank || 0) + 1 / (12 + index) });
    });
  }
  return [...results.values()].sort((a,b) => b.rank - a.rank).map(entry => entry.movie);
}

export async function similarTitles(seed: Seed, watched?: ReadonlySet<string>) {
  const type = seed.mediaType || 'movie';
  const [similar, recommended] = await Promise.all([
    TmdbService.getSimilar(String(seed.id), type).catch(() => []),
    TmdbService.getRecommendations(String(seed.id), type).catch(() => []),
  ]);
  return blendSimilar(seed, similar, recommended, watched);
}

export function mixFeed(base: Movie[], matches: Movie[]) {
  const seen = new Set<string>();
  const feed: Movie[] = [];
  const add = (movie: Movie) => {
    if (!movie) return;
    const key = (movie.mediaType || 'movie') + '-' + movie.id;
    if (!seen.has(key)) feed.push(movie);
    seen.add(key);
  };
  for (let i = 0; i < Math.max(base.length, matches.length * 3); i += 3) {
    base.slice(i, i + 3).forEach(add);
    add(matches[i / 3]);
  }
  return feed;
}
