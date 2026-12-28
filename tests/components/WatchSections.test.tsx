import React from 'react';
import { expect, it, vi, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { EpisodeBrowser, CastRow } from '../../components/tube/WatchSections';
import type { Movie } from '../../types';

vi.mock('../../components/tube/TubeCard', () => ({ imageAt: (src: string) => src }));
afterEach(() => vi.restoreAllMocks());
const title: Movie = { id: 7, title: 'A series', mediaType: 'tv', imageUrl: '', match: 80 };
const seasons = [1, 2].map(id => ({ id, season_number: id, name: 'Season ' + id, episode_count: 9 }));
const data = { seasonId: 1, episodes: Array.from({ length: 9 }, (_, i) => ({
  id: i, episode_number: i + 1, name: 'Part ' + (i + 1), overview: '', still_path: null, vote_average: 8, air_date: '',
})) };

it('loads a season in place and keeps the active episode visible when sorting or changing layouts', () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  const onPlay = vi.fn();
  const choose = vi.fn();
  const props = { title, seasons, season: 1, choose, active: { season: 1, episode: 8 }, playing: true, onPlay };
  const { rerender } = render(<EpisodeBrowser {...props} />);
  expect(screen.getByRole('status', {name:'Loading episodes'})).toBeTruthy();
  rerender(<EpisodeBrowser {...props} data={data} />);
  const current = () => screen.getByRole('button', { name: /Part 8/ }).getAttribute('aria-current');
  expect(current()).toBe('true');
  fireEvent.click(screen.getByRole('button', {name:'Newest first'}));
  fireEvent.click(screen.getByRole('button', {name:'Episode list view'}));
  expect(current()).toBe('true');
  fireEvent.click(screen.getByRole('button', {name:/Part 9/}));
  expect(onPlay).toHaveBeenCalledWith(title, 1, 9);
  fireEvent.change(screen.getByLabelText('Season'), { target: {value:'2'} });
  expect(choose).toHaveBeenCalledWith(2);
  rerender(<EpisodeBrowser {...props} season={2} data={data} />);
  expect(current()).toBe('false');
});

it('shows cast and roles without requiring portraits and supports name-only credits', () => {
  const { rerender } = render(<CastRow title={{...title, castProfiles:[{name:'Anne', character:'Lou'}]}} />);
  expect(screen.getByText('Lou')).toBeTruthy();
  rerender(<CastRow title={{...title, cast:['Jay']}} />);
  expect(screen.getByText('Jay')).toBeTruthy();
});
