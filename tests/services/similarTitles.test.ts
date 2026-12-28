import { describe, it, expect, vi } from 'vitest';
import { blendSimilar, mixFeed, similarTitles } from '../../services/similarTitles';
import { TmdbService } from '../../services/tmdb';
import type { Movie } from '../../types';

vi.mock('../../services/tmdb', () => ({
  TmdbService: { getSimilar: vi.fn(), getRecommendations: vi.fn() },
}));

const film = (id: number, mediaType: Movie['mediaType'] = 'movie'): Movie =>
  ({ id, title: 'Title ' + id, mediaType, imageUrl: '', match: 80 });

describe('Discovery within the existing feed', () => {
  it('prioritizes overlap while excluding the seed, watched items and repeats', () => {
    const results = blendSimilar(film(1), [film(1), film(2), film(3), film(3), film(4)],
      [film(5), film(4), film(2, 'tv')], new Set(['movie-2']));
    expect(results[0]).toEqual(film(4));
    expect(results).toHaveLength(4);
    expect(results).toContainEqual(film(2, 'tv'));
    expect(results).not.toContainEqual(film(1));
    expect(results).not.toContainEqual(film(2));
  });

  it('retains the rest of a short feed and deduplicates by type and id', () => {
    expect(mixFeed([film(1), film(2), film(3), film(4)], [film(1,'tv'), film(2), film(5)]))
      .toEqual([film(1), film(2), film(3), film(1, 'tv'), film(4), film(5)]);
    expect(mixFeed([], [film(1)])).toEqual([film(1)]);
  });

  it('keeps recommendations if similar titles are unavailable', async () => {
    vi.mocked(TmdbService.getSimilar).mockRejectedValueOnce(new Error('Unavailable'));
    vi.mocked(TmdbService.getRecommendations).mockResolvedValueOnce([film(4, 'tv')]);
    expect(await similarTitles(film(1, 'tv'))).toEqual([film(4, 'tv')]);
    expect(TmdbService.getSimilar).toHaveBeenCalledWith('1', 'tv');
  });
});
