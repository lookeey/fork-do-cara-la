import type { LastWatched } from '../data/last-watched';
import type { RemoteAction } from '../platform/keys';
import { icon, type IconName } from './icons';
import type { Screen } from './screen';

export interface HomeAction {
  label: string;
  eyebrow: string;
  icon: IconName;
  onSelect: () => void;
}

export interface HomeViewOptions {
  sourceName: string;
  watchHistory?: LastWatched[];
  actions: HomeAction[];
  onContinue?: (item: LastWatched) => void;
}

/** Home editorial feita para TV: pouco texto, alvos grandes e foco espacial claro. */
export class HomeView implements Screen {
  readonly el: HTMLElement;
  private readonly cards: HTMLElement[] = [];
  private readonly continueCards: HTMLElement[] = [];
  private focusArea: 'continue' | 'cards' = 'cards';
  private focus = 0;
  private continueFocus = 0;

  constructor(private readonly opts: HomeViewOptions) {
    this.el = document.createElement('div');
    this.el.className = 'screen home-screen';

    const top = document.createElement('header');
    top.className = 'app-topbar';
    const brand = document.createElement('div');
    brand.className = 'app-brand';
    brand.innerHTML = '<span class="brand-mark"></span><span>IPTV <b>JL</b></span>';
    const meta = document.createElement('div');
    meta.className = 'topbar-meta';
    const search = document.createElement('button');
    search.className = 'topbar-search';
    search.appendChild(icon('search'));
    search.appendChild(document.createTextNode('Buscar'));
    search.addEventListener('click', () => opts.actions[3]?.onSelect());
    const source = document.createElement('div');
    source.className = 'source-status';
    source.appendChild(icon('signal'));
    const sourceCopy = document.createElement('span');
    sourceCopy.innerHTML = `<small>fonte conectada</small>${escapeHtml(opts.sourceName || 'Lista ativa')}`;
    source.appendChild(sourceCopy);
    meta.appendChild(search);
    meta.appendChild(source);
    top.appendChild(brand);
    top.appendChild(meta);

    const body = document.createElement('main');
    body.className = 'home-body';
    const intro = document.createElement('div');
    intro.className = 'home-intro';
    intro.innerHTML = '<span class="home-kicker">seu espaço de entretenimento</span><h1>O que vamos<br>assistir hoje?</h1>';
    body.appendChild(intro);

    if (opts.watchHistory?.length && opts.onContinue) body.appendChild(this.makeContinue(opts.watchHistory));

    const section = document.createElement('section');
    section.className = 'home-destinations';
    const label = document.createElement('h2');
    label.textContent = 'Explorar';
    section.appendChild(label);
    const grid = document.createElement('div');
    grid.className = 'home-grid';
    opts.actions.forEach((action, i) => grid.appendChild(this.makeCard(action, i)));
    section.appendChild(grid);
    body.appendChild(section);

    const help = document.createElement('div');
    help.className = 'home-help';
    help.textContent = 'Use as setas para navegar  •  OK para abrir';

    this.el.appendChild(top);
    this.el.appendChild(body);
    this.el.appendChild(help);
  }

  mount(parent: HTMLElement): void {
    parent.appendChild(this.el);
    this.renderFocus();
  }

  setVisible(visible: boolean): void {
    this.el.style.display = visible ? '' : 'none';
  }

  destroy(): void {
    this.el.remove();
  }

  handleAction(action: RemoteAction): void {
    const n = this.cards.length;
    if (!n) return;
    if (this.focusArea === 'continue') {
      if (action === 'left') {
        this.continueFocus = Math.max(0, this.continueFocus - 1);
        this.renderFocus();
      } else if (action === 'right') {
        this.continueFocus = Math.min(this.continueCards.length - 1, this.continueFocus + 1);
        this.renderFocus();
      } else if (action === 'down') {
        this.focusArea = 'cards';
        this.focus = Math.min(2, this.continueFocus);
        this.renderFocus();
      } else if (action === 'enter') {
        const item = this.opts.watchHistory?.[this.continueFocus];
        if (item) this.opts.onContinue?.(item);
      }
      return;
    }
    if (action === 'left') this.focus = Math.max(0, this.focus - 1);
    else if (action === 'right') this.focus = Math.min(n - 1, this.focus + 1);
    else if (action === 'up') {
      if (this.focus < 3 && this.continueCards.length) {
        this.focusArea = 'continue';
        this.continueFocus = Math.min(this.focus, this.continueCards.length - 1);
      }
      else this.focus = this.focus >= 3 ? this.focus - 3 : this.focus;
    }
    else if (action === 'down') this.focus = this.focus < 3 ? Math.min(n - 1, this.focus + 3) : this.focus;
    else if (action === 'enter') return this.opts.actions[this.focus]?.onSelect();
    else return;
    this.renderFocus();
  }

  private makeCard(action: HomeAction, i: number): HTMLElement {
    const card = document.createElement('button');
    card.className = `home-card home-card-${i + 1}`;
    const visual = document.createElement('span');
    visual.className = 'home-card-icon';
    visual.appendChild(icon(action.icon));
    const copy = document.createElement('span');
    copy.className = 'home-card-copy';
    const eyebrow = document.createElement('small');
    eyebrow.textContent = action.eyebrow;
    const name = document.createElement('strong');
    name.textContent = action.label;
    copy.appendChild(eyebrow);
    copy.appendChild(name);
    card.appendChild(visual);
    card.appendChild(copy);
    card.addEventListener('click', () => {
      this.focus = i;
      this.renderFocus();
      action.onSelect();
    });
    this.cards.push(card);
    return card;
  }

  private makeContinue(history: LastWatched[]): HTMLElement {
    const wrap = document.createElement('section');
    wrap.className = 'continue-section';
    const heading = document.createElement('h2');
    heading.textContent = 'Continuar assistindo';
    wrap.appendChild(heading);
    const rail = document.createElement('div');
    rail.className = 'continue-rail';
    history.slice(0, 4).forEach((last, index) => {
      const card = document.createElement('button');
      card.className = 'continue-card';
      const visual = document.createElement('span');
      visual.className = 'continue-play';
      if (last.artwork) {
        const image = document.createElement('img');
        image.src = last.artwork;
        image.alt = '';
        image.onerror = () => {
          image.remove();
          visual.appendChild(icon('play'));
        };
        visual.appendChild(image);
      } else visual.appendChild(icon('play'));
      const copy = document.createElement('span');
      copy.className = 'continue-copy';
      const kind = document.createElement('small');
      kind.textContent = last.seriesTitle
        ? `série · ${last.title}`
        : last.kind === 'live' ? 'ao vivo' : 'de onde você parou';
      const title = document.createElement('strong');
      title.textContent = last.seriesTitle ?? last.title;
      copy.appendChild(kind);
      copy.appendChild(title);
      card.appendChild(visual);
      card.appendChild(copy);
      card.addEventListener('click', () => {
        this.focusArea = 'continue';
        this.continueFocus = index;
        this.renderFocus();
        this.opts.onContinue?.(last);
      });
      this.continueCards.push(card);
      rail.appendChild(card);
    });
    wrap.appendChild(rail);
    return wrap;
  }

  private renderFocus(): void {
    this.continueCards.forEach((card, i) => card.classList.toggle('focused', this.focusArea === 'continue' && i === this.continueFocus));
    this.cards.forEach((card, i) => card.classList.toggle('focused', this.focusArea === 'cards' && i === this.focus));
    (this.focusArea === 'continue' ? this.continueCards[this.continueFocus] : this.cards[this.focus])?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char] ?? char);
}
