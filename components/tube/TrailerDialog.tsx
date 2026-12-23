import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';

export function TrailerDialog({ videoId, title, onClose }: { videoId: string; title: string; onClose: () => void }) {
  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return null;
  return <Dialog.Root open onOpenChange={open => { if (!open) onClose(); }}>
    <Dialog.Content className="tube-trailer" aria-describedby={undefined}>
      <div>
        <header><Dialog.Title>{title}</Dialog.Title><Dialog.Close className="tube-icon" aria-label="Close trailer"><X size={20} /></Dialog.Close></header>
        <iframe title={title} src={'https://www.youtube-nocookie.com/embed/' + videoId}
          allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      </div>
    </Dialog.Content>
  </Dialog.Root>;
}
