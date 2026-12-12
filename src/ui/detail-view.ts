import type { EpgEntry } from '../data/types';
import type { RemoteAction } from '../platform/keys';
import type { PlaySource } from '../player/player';
import { icon } from './icons';
import type { Screen } from './screen';

export interface DetailOptions {
  playable: PlaySource;
  epg?: EpgEntry[];
  onPlay: (src: PlaySource) => void;
  onBack: () => void;
}

/** Tela cinematográfica de detalhe: arte, metadados, play e guia ao vivo. */
export class DetailView implements Screen {
  readonly el: HTMLElement;

  constructor(private readonly opts: DetailOptions) {
    this.el = document.createElement('div');
    this.el.className = 'detail';

    if (opts.playable.artwork) {
      const backdrop = document.createElement('div');
      backdrop.className = 'detail-backdrop';
      backdrop.style.backgroundImage = `url("${safeCssUrl(opts.playable.artwork)}")`;
      this.el.appendChild(backdrop);
    }

    const content = document.createElement('div');
    content.className = 'detail-content';

    if (opts.playable.artwork) {
      const poster = document.createElement('img');
      poster.className = 'detail-poster';
      poster.src = opts.playable.artwork;
      poster.alt = '';
      poster.onerror = () => poster.remove();
      content.appendChild(poster);
    }

    const copy = document.createElement('div');
    copy.className = 'detail-copy';

    const kind = document.createElement('div');
    kind.className = 'detail-kind';
    kind.textContent = opts.playable.kind === 'live' ? 'canal ao vivo' : 'disponível agora';
    copy.appendChild(kind);

    const h1 = document.createElement('h1');
    h1.textContent = opts.playable.title ?? '(sem título)';
    copy.appendChild(h1);

    const play = document.createElement('button');
    play.className = 'detail-play focused';
    play.appendChild(icon('play'));
    play.appendChild(document.createTextNode(opts.playable.kind === 'live' ? 'Assistir agora' : 'Reproduzir'));
    play.addEventListener('click', () => opts.onPlay(opts.playable));
    copy.appendChild(play);

    if (opts.epg && opts.epg.length) {
      const h2 = document.createElement('h2');
      h2.textContent = 'Agora / A seguir';
      copy.appendChild(h2);

      const guide = document.createElement('div');
      guide.className = 'detail-guide';

      for (const e of opts.epg) {
        const item = document.createElement('div');
        item.className = 'epg-item';
        const time = document.createElement('div');
        time.className = 'epg-time';
        time.textContent = `${fmt(e.start)} – ${fmt(e.end)}`;
        const title = document.createElement('div');
        title.textContent = e.title;
        item.appendChild(time);
        item.appendChild(title);
        if (e.description) {
          const desc = document.createElement('div');
          desc.className = 'row-sub';
          desc.textContent = e.description;
          item.appendChild(desc);
        }
        guide.appendChild(item);
      }
      copy.appendChild(guide);
    }
    content.appendChild(copy);
    this.el.appendChild(content);
  }

  mount(parent: HTMLElement): void {
    parent.appendChild(this.el);
  }

  setVisible(visible: boolean): void {
    this.el.style.display = visible ? '' : 'none';
  }

  destroy(): void {
    this.el.remove();
  }

  handleAction(action: RemoteAction): void {
    if (action === 'enter' || action === 'play') this.opts.onPlay(this.opts.playable);
    else if (action === 'back') this.opts.onBack();
  }
}

function safeCssUrl(value: string): string {
  return value.replace(/["\\\n\r]/g, '');
}

function fmt(ms: number): string {
  return new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}
