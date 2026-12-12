import type { RemoteAction } from '../platform/keys';
import { GridView } from './grid-view';
import { icon, type IconName } from './icons';
import type { ListItem } from './list-view';
import type { Screen } from './screen';

export interface MediaCategory {
  id: string;
  name: string;
}

export interface MediaLibraryViewOptions {
  title: string;
  eyebrow: string;
  icon: IconName;
  categories: MediaCategory[];
  loadItems: (category: MediaCategory) => Promise<ListItem[]>;
  onSelect: (category: MediaCategory, index: number) => void;
  onBack: () => void;
  emptyText?: string;
}

/** Master-detail para TV: categorias persistem à esquerda e capas à direita. */
export class MediaLibraryView implements Screen {
  readonly el: HTMLElement;
  private readonly categoryEls: HTMLElement[] = [];
  private readonly gridHost: HTMLElement;
  private readonly sectionName: HTMLElement;
  private readonly count: HTMLElement;
  private categoryIndex = 0;
  private activeCategoryIndex = 0;
  private zone: 'categories' | 'grid' = 'categories';
  private grid?: GridView;
  private items: ListItem[] = [];
  private request = 0;
  private loadedCategoryId?: string;

  constructor(private readonly opts: MediaLibraryViewOptions) {
    this.el = document.createElement('div');
    this.el.className = 'screen media-library';

    const sidebar = document.createElement('aside');
    sidebar.className = 'media-sidebar';
    const brand = document.createElement('div');
    brand.className = 'media-brand';
    const badge = document.createElement('span');
    badge.appendChild(icon(opts.icon));
    const copy = document.createElement('span');
    copy.innerHTML = `<small>${escapeHtml(opts.eyebrow)}</small><strong>${escapeHtml(opts.title)}</strong>`;
    brand.appendChild(badge);
    brand.appendChild(copy);
    sidebar.appendChild(brand);

    const caption = document.createElement('div');
    caption.className = 'media-categories-caption';
    caption.textContent = 'Categorias';
    sidebar.appendChild(caption);

    const categories = document.createElement('div');
    categories.className = 'media-categories';
    opts.categories.forEach((category, i) => {
      const button = document.createElement('button');
      button.className = 'media-category';
      button.textContent = category.name;
      button.addEventListener('click', () => {
        this.categoryIndex = i;
        this.zone = 'grid';
        this.renderFocus();
        if (this.loadedCategoryId !== category.id) void this.loadCategory();
      });
      this.categoryEls.push(button);
      categories.appendChild(button);
    });
    sidebar.appendChild(categories);

    const hint = document.createElement('div');
    hint.className = 'media-sidebar-hint';
    hint.textContent = 'OK ou ▶ para ver';
    sidebar.appendChild(hint);

    const main = document.createElement('main');
    main.className = 'media-main';
    const header = document.createElement('header');
    header.className = 'media-header';
    const heading = document.createElement('div');
    heading.className = 'media-heading';
    this.sectionName = document.createElement('h1');
    this.sectionName.textContent = opts.categories[0]?.name ?? opts.title;
    this.count = document.createElement('span');
    this.count.textContent = 'carregando catálogo';
    heading.appendChild(this.sectionName);
    heading.appendChild(this.count);
    header.appendChild(heading);
    const navHint = document.createElement('div');
    navHint.className = 'media-nav-hint';
    navHint.textContent = '◀ categorias  •  OK detalhes';
    header.appendChild(navHint);
    main.appendChild(header);

    this.gridHost = document.createElement('div');
    this.gridHost.className = 'media-grid-host';
    main.appendChild(this.gridHost);

    this.el.appendChild(sidebar);
    this.el.appendChild(main);
  }

  mount(parent: HTMLElement): void {
    parent.appendChild(this.el);
    this.renderFocus();
    if (this.opts.categories.length) void this.loadCategory();
    else this.showMessage('Nenhuma categoria disponível.');
  }

  setVisible(visible: boolean): void {
    this.el.style.display = visible ? '' : 'none';
    if (visible) this.renderFocus();
  }

  destroy(): void {
    this.request++;
    this.grid?.destroy();
    this.el.remove();
  }

  handleAction(action: RemoteAction): void {
    if (this.zone === 'grid') {
      if (action === 'back') {
        this.zone = 'categories';
        this.renderFocus();
        return;
      }
      this.grid?.handleAction(action);
      return;
    }
    if (action === 'up') this.categoryIndex = Math.max(0, this.categoryIndex - 1);
    else if (action === 'down') this.categoryIndex = Math.min(this.opts.categories.length - 1, this.categoryIndex + 1);
    else if (action === 'right' || action === 'enter') {
      if (!this.opts.categories.length) return;
      this.zone = 'grid';
      this.renderFocus();
      if (this.loadedCategoryId !== this.opts.categories[this.categoryIndex]?.id) void this.loadCategory();
      return;
    } else if (action === 'back') return this.opts.onBack();
    else return;
    this.renderFocus();
  }

  private async loadCategory(): Promise<void> {
    const category = this.opts.categories[this.categoryIndex];
    if (!category) return;
    this.activeCategoryIndex = this.categoryIndex;
    this.renderFocus();
    const current = ++this.request;
    this.sectionName.textContent = category.name;
    this.count.textContent = 'carregando catálogo';
    this.showMessage('Carregando…', true);
    try {
      const items = await this.opts.loadItems(category);
      if (current !== this.request) return;
      this.items = items;
      this.loadedCategoryId = category.id;
      this.count.textContent = `${items.length} ${items.length === 1 ? 'título' : 'títulos'}`;
      this.mountGrid(category);
    } catch {
      if (current !== this.request) return;
      this.count.textContent = 'não foi possível carregar';
      this.showMessage('Erro ao carregar esta categoria.');
    }
  }

  private mountGrid(category: MediaCategory): void {
    this.grid?.destroy();
    this.gridHost.textContent = '';
    this.grid = new GridView({
      items: this.items,
      emptyText: this.opts.emptyText ?? 'Nenhum título nesta categoria.',
      onSelect: (index) => this.opts.onSelect(category, index),
      onLeftEdge: () => {
        this.zone = 'categories';
        this.renderFocus();
      },
      onBack: () => {
        this.zone = 'categories';
        this.renderFocus();
      },
    });
    this.grid.mount(this.gridHost);
    this.renderFocus();
  }

  private showMessage(message: string, loading = false): void {
    this.grid?.destroy();
    this.grid = undefined;
    this.gridHost.textContent = '';
    const state = document.createElement('div');
    state.className = `media-state${loading ? ' loading' : ''}`;
    state.textContent = message;
    this.gridHost.appendChild(state);
  }

  private renderFocus(): void {
    this.el.classList.toggle('category-focus', this.zone === 'categories');
    this.categoryEls.forEach((el, i) => {
      el.classList.toggle('selected', i === this.activeCategoryIndex);
      el.classList.toggle('focused', this.zone === 'categories' && i === this.categoryIndex);
    });
    this.categoryEls[this.categoryIndex]?.scrollIntoView?.({ block: 'nearest' });
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char] ?? char);
}
