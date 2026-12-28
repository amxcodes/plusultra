import { useEffect, useState } from 'react';
import { Copy, Minus, Square, X } from 'lucide-react';
import { getCurrentWindow } from '@tauri-apps/api/window';

export const hasCustomWindowBar = typeof window !== 'undefined'
  && '__TAURI_INTERNALS__' in window && /Windows/i.test(navigator.userAgent);

export function Wordmark() {
  return <span className="app-wordmark"><img src="/favicon.svg" alt="" />Plus Ultra</span>;
}

export function DesktopWindowBar() {
  const [maximized, setMaximized] = useState(false);
  useEffect(() => {
    if (!hasCustomWindowBar) return;
    const activeWindow = getCurrentWindow();
    let active = true;
    const sync = () => void activeWindow.isMaximized()
      .then(value => { if (active) setMaximized(value); }).catch(console.error);
    const unsubscribe = activeWindow.onResized(sync);
    sync();
    return () => { active = false; void unsubscribe.then(dispose => dispose()).catch(console.error); };
  }, []);

  if (!hasCustomWindowBar) return null;
  const activeWindow = getCurrentWindow();
  return <div className="desktop-window-bar" aria-label="Window controls">
    <div className="desktop-window-drag" data-tauri-drag-region><Wordmark /></div>
    <button title="Minimize" aria-label="Minimize" onClick={() => void activeWindow.minimize().catch(console.error)}><Minus size={15} /></button>
    <button title={maximized ? 'Restore window' : 'Maximize'} aria-label={maximized ? 'Restore window' : 'Maximize'}
      onClick={() => void activeWindow.toggleMaximize().catch(console.error)}>{maximized ? <Copy size={13} /> : <Square size={13} />}</button>
    <button title="Close window" aria-label="Close window" onClick={() => void activeWindow.close().catch(console.error)}><X size={16} /></button>
  </div>;
}
