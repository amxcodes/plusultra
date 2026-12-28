import { useEffect, useRef, useState } from 'react';
import { CircleCheck, Download, RefreshCw, TriangleAlert, X } from 'lucide-react';

type State = Awaited<ReturnType<NonNullable<Window['desktop']>['getUpdateState']>>;

export function DesktopUpdate({ panel = false }: { panel?: boolean }) {
  const desktop = window.desktop;
  const [state, setState] = useState<State>();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [failure, setFailure] = useState(false);

  useEffect(() => {
    if (!desktop?.isDesktop) return;
    let live = true;
    let latest: State | undefined;
    const unsubscribe = desktop.onUpdateState(value => {
      latest = value;
      setFailure(false);
      setState(value);
    });
    void desktop.getUpdateState().then(value => {
      if (!live) return;
      const current = latest || value;
      setState(current);
      if (!panel && current.status === 'idle' && !current.message) return desktop.checkForUpdates();
    }).catch(() => { if (live) setFailure(true); });
    return () => { live = false; unsubscribe(); };
  }, [desktop, panel]);

  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); }
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  if (!desktop?.isDesktop) return null;
  const status = failure ? 'error' : state?.status || 'idle';
  const percent = state?.downloadProgress;
  const busy = ['checking', 'downloading', 'installing', 'installed'].includes(status);
  const available = status === 'available';
  const ready = status === 'downloaded';
  const failed = status === 'error';
  const Icon = failed ? TriangleAlert : ready ? CircleCheck : available ? Download : RefreshCw;
  const label = available ? 'Update available' : ready ? 'Ready to install' : failed ? 'Update failed'
    : status === 'downloading' ? (percent == null ? 'Downloading…' : percent + '% downloaded')
    : status === 'checking' ? 'Checking…' : busy ? 'Installing…' : 'App updates';

  async function act() {
    setFailure(false);
    try {
      if (ready) await desktop.installUpdate();
      else if (available || (failed && state?.latestVersion)) await desktop.downloadUpdate();
      else await desktop.checkForUpdates();
    } catch { setFailure(true); }
  }
  return <div className="tube-updater" data-panel={panel} ref={root}>
    {!panel && <button ref={trigger} className="tube-icon" title={label} aria-label={label}
      aria-expanded={open} onClick={() => setOpen(!open)}>
      <Icon size={18} className={busy ? 'animate-spin' : ''} />
      {status !== 'idle' && <><span className="tube-dot" /><span>{label}</span></>}
    </button>}
    {(panel || open) && <section aria-label="Application updates">
      <header><Icon size={18} /><strong aria-live="polite">{label}</strong>
        {!panel && <button className="tube-icon" aria-label="Dismiss updates" onClick={() => setOpen(false)}><X size={17} /></button>}
      </header>
      {state?.currentVersion && <p>Installed version {state.currentVersion}</p>}
      <p>{failure ? 'Could not reach the update service.' : state?.message}</p>
      {status === 'downloading' && <progress aria-label="Download progress" value={percent ?? undefined} max={100} />}
      <button className="tube-action primary" disabled={busy} onClick={act}>
        {busy ? label : ready ? 'Install and restart' : available ? 'Download update' : failed ? 'Retry' : 'Check for updates'}
      </button>
    </section>}
  </div>;
}
