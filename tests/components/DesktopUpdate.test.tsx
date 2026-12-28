import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DesktopUpdate } from '../../components/tube/DesktopUpdate';

afterEach(() => vi.unstubAllGlobals());

it('hides desktop update controls on the web', () => {
  vi.stubGlobal('desktop', undefined);
  const { container } = render(<DesktopUpdate panel />);
  expect(container.childElementCount).toBe(0);
});

it('handles immediate subscriptions, progress events and manual install', async () => {
  const idle = { status: 'idle', currentVersion: '1.0.0' };
  let emit: (state: object) => void;
  const unsubscribe = vi.fn();
  const bridge = {
    isDesktop: true,
    onUpdateState: (fn: typeof emit) => { emit = fn; fn(idle); return unsubscribe; },
    getUpdateState: async () => idle,
    checkForUpdates: vi.fn(),
    downloadUpdate: vi.fn(),
    installUpdate: vi.fn(),
  };
  vi.stubGlobal('desktop', bridge);
  const { unmount } = render(<DesktopUpdate />);
  await waitFor(() => expect(bridge.checkForUpdates).toHaveBeenCalledTimes(1));
  act(() => emit({status:'available', latestVersion:'1.0.1'}));
  fireEvent.click(screen.getByRole('button', {name:'Update available'}));
  fireEvent.click(screen.getByRole('button', {name:'Download update'}));
  expect(bridge.downloadUpdate).toHaveBeenCalledTimes(1);
  act(() => emit({status:'downloading', downloadProgress:45}));
  expect(screen.getByRole('progressbar').getAttribute('value')).toBe('45');
  act(() => emit({status:'downloaded'}));
  expect(bridge.installUpdate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', {name:'Install and restart'}));
  expect(bridge.installUpdate).toHaveBeenCalledOnce();
  unmount();
  expect(unsubscribe).toHaveBeenCalledOnce();
});
