import React from 'react';
import { BookmarkPlus, EllipsisVertical, Info, Play, Star, Film } from 'lucide-react';
import type { Movie } from '../../types';
import { StudioDropdownRoot, StudioDropdownTrigger, StudioDropdownContent, StudioDropdownItem } from '../studio/system/StudioControls';

export interface TubeCardProps {
  movie: Movie;
  onSelect: (movie: Movie) => void;
  onPlay?: (movie: Movie) => void;
  onAddToPlaylist?: (movie: Movie) => void;
}
const genres: Record<number, string> = {
  28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime', 99: 'Documentary',
  18: 'Drama', 10751: 'Family', 14: 'Fantasy', 36: 'History', 27: 'Horror', 10402: 'Music',
  9648: 'Mystery', 10749: 'Romance', 878: 'Sci-fi', 53: 'Thriller', 10752: 'War', 37: 'Western',
  10759: 'Action & Adventure', 10762: 'Kids', 10763: 'News', 10764: 'Reality', 10765: 'Sci-fi & Fantasy',
  10766: 'Soap', 10767: 'Talk', 10768: 'War & Politics',
};
export const imageAt = (src?: string, size = 'w780') => {
  if (!src) return undefined;
  if (src.startsWith('/') && !src.startsWith('//')) return 'https://image.tmdb.org/t/p/' + size + src;
  return src.replace(/(image\.tmdb\.org\/t\/p\/)original\//, '$1' + size + '/');
};
export const mediaKey = (movie: Movie) => (movie.mediaType || 'movie') + '-' + movie.id;

export function TubeCard({ movie, onSelect, onPlay, onAddToPlaylist }: TubeCardProps) {
  const tv = movie.mediaType === 'tv';
  const poster = movie.posterUrl || movie.imageUrl;
  const art = movie.progress != null ? movie.imageUrl || movie.backdropUrl : movie.backdropUrl || poster;
  const category = movie.genre?.[0] || genres[movie.genreIds?.[0]];
  const score = movie.match > 10 ? movie.match / 10 : movie.match;
  const tag = tv && movie.episode ? `S${movie.season ?? 1} E${movie.episode}`
    : typeof movie.duration === 'string' && movie.duration || (tv ? 'Series' : 'Movie');
  const fraction = movie.progress ?? 0;
  const progress = Math.min(100, Math.max(0, fraction > 1 ? fraction : fraction * 100));
  return <article className="tube-card">
    <button className="tube-art" aria-label={`${movie.progress && onPlay ? 'Resume' : 'Open'} ${movie.title}`}
      onClick={() => movie.progress && onPlay ? onPlay(movie) : onSelect(movie)}>
      <Film size={26} aria-hidden />
      {art && <img key={art} src={imageAt(art)} alt="" loading="lazy" decoding="async" onError={event => {
        const img = event.currentTarget;
        if (poster && img.getAttribute('src') !== imageAt(poster)) img.src = imageAt(poster);
        else img.hidden = true;
      }} />}
      <span className="tube-stamp">{tag}</span>
      {progress > 0 && <span className="tube-progress"><i style={{ width: progress + '%' }} /></span>}
    </button>
    <div className="tube-caption">
      <button className="tube-title" onClick={() => onSelect(movie)}>
        <strong>{movie.title}</strong>
        <span>{[movie.year, category || (tv ? 'TV series' : 'Film')].filter(Boolean).join(' · ')}
          {score > 0 && <><span> · </span><Star size={12} fill="currentColor" /> {score.toFixed(1)}</>}
        </span>
        {movie.description && <p>{movie.description}</p>}
      </button>
      <StudioDropdownRoot modal={false}>
        <StudioDropdownTrigger asChild><button className="tube-icon" aria-label={`More options for ${movie.title}`}><EllipsisVertical size={20} /></button></StudioDropdownTrigger>
        <StudioDropdownContent className="tube-menu" collisionPadding={12}>
          {onPlay && <StudioDropdownItem onSelect={() => onPlay(movie)}><Play size={18} />{movie.progress ? 'Resume' : 'Play'}</StudioDropdownItem>}
          <StudioDropdownItem onSelect={() => onSelect(movie)}><Info size={18} />Details</StudioDropdownItem>
          {onAddToPlaylist && <StudioDropdownItem onSelect={() => onAddToPlaylist(movie)}><BookmarkPlus size={18} />Save to playlist</StudioDropdownItem>}
        </StudioDropdownContent>
      </StudioDropdownRoot>
    </div>
  </article>;
}
