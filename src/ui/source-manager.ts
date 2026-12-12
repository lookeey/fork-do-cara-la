import type { StoredSource } from '../data/sources-store';
import type { RemoteAction } from '../platform/keys';
import { icon, type IconName } from './icons';
import type { Screen } from './screen';

export interface SourceManagerOptions {
  sources: StoredSource[];
  activeId?: string;
  onActivate: (source: StoredSource) => void;
  onEdit: (source: StoredSource) => void;
  onDelete: (source: StoredSource) => void;
  onAdd: () => void;
  onBack: () => void;
}

interface ManagerAction {
  label: string;
  hint: string;
  icon: IconName;
  danger?: boolean;
  run: () => void;
}

/** Gestão explícita de listas: selecionar à esquerda, escolher uma ação à direita. */
export class SourceManagerView implements Screen {
  readonly el: HTMLElement;
  private readonly cardEls: HTMLButtonElement[] = [];
  private readonly details: HTMLElement;
  private readonly actionsEl: HTMLElement;
  private actionEls: HTMLButtonElement[] = [];
  private actions: ManagerAction[] = [];
  private zone: 'list' | 'actions' = 'list';
  private sourceIndex = 0;
  private actionIndex = 0;
  private confirm?: HTMLElement;
  private confirmButtons: HTMLButtonElement[] = [];
  private confirmIndex = 0;

  constructor(private readonly opts: SourceManagerOptions) {
    this.el = document.createElement('div');
    this.el.className = 'screen source-manager';

    const header = document.createElement('header');
    header.className = 'screen-header source-manager-header';
    const heading = document.createElement('div');
    heading.className = 'source-manager-heading';
    const title = document.createElement('strong');
    title.textContent = 'Fontes e listas';
    const subtitle = document.createElement('span');
    subtitle.textContent = 'Escolha uma lista e depois a ação desejada';
    heading.appendChild(title);
    heading.appendChild(subtitle);
    const count = document.createElement('div');
    count.className = 'source-count';
    count.textContent = `${opts.sources.length} ${opts.sources.length === 1 ? 'fonte' : 'fontes'}`;
    header.appendChild(heading);
    header.appendChild(count);

    const body = document.createElement('div');
    body.className = 'source-manager-body';
    const list = document.createElement('div');
    list.className = 'source-manager-list';
    opts.sources.forEach((source, index) => list.appendChild(this.makeSourceCard(source, index)));
    list.appendChild(this.makeAddCard(opts.sources.length));

    this.details = document.createElement('section');
    this.details.className = 'source-manager-details';
    this.actionsEl = document.createElement('div');
    this.actionsEl.className = 'source-manager-actions';
    this.details.appendChild(this.actionsEl);

    body.appendChild(list);
    body.appendChild(this.details);
    this.el.appendChild(header);
    this.el.appendChild(body);
    this.renderDetails();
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
    if (this.confirm) return this.handleConfirm(action);
    if (action === 'back') {
      if (this.zone === 'actions') {
        this.zone = 'list';
        this.renderFocus();
      } else this.opts.onBack();
      return;
    }
    if (this.zone === 'list') {
      if (action === 'up') this.selectSource(this.sourceIndex - 1);
      else if (action === 'down') this.selectSource(this.sourceIndex + 1);
      else if (action === 'right' || action === 'enter') this.enterActions();
      return;
    }
    if (action === 'left') {
      this.zone = 'list';
      this.renderFocus();
    } else if (action === 'up') {
      this.actionIndex = Math.max(0, this.actionIndex - 1);
      this.renderFocus();
    } else if (action === 'down') {
      this.actionIndex = Math.min(this.actions.length - 1, this.actionIndex + 1);
      this.renderFocus();
    } else if (action === 'enter') this.actions[this.actionIndex]?.run();
  }

  private makeSourceCard(source: StoredSource, index: number): HTMLButtonElement {
    const card = document.createElement('button');
    card.className = 'source-manager-card';
    const symbol = document.createElement('span');
    symbol.className = 'source-manager-symbol';
    symbol.appendChild(icon(source.type === 'xtream' ? 'user' : 'link'));
    const copy = document.createElement('span');
    copy.className = 'source-manager-card-copy';
    const label = document.createElement('strong');
    label.textContent = source.name;
    const meta = document.createElement('small');
    meta.textContent = source.type === 'xtream' ? 'Xtream' : 'Link M3U';
    copy.appendChild(label);
    copy.appendChild(meta);
    card.appendChild(symbol);
    card.appendChild(copy);
    if (source.id === this.opts.activeId) {
      const badge = document.createElement('span');
      badge.className = 'source-active-badge';
      badge.textContent = 'ativa';
      card.appendChild(badge);
    }
    card.addEventListener('click', () => this.selectSource(index));
    this.cardEls.push(card);
    return card;
  }

  private makeAddCard(index: number): HTMLButtonElement {
    const card = document.createElement('button');
    card.className = 'source-manager-card source-manager-add';
    const symbol = document.createElement('span');
    symbol.className = 'source-manager-symbol';
    symbol.appendChild(icon('plus'));
    const copy = document.createElement('span');
    copy.className = 'source-manager-card-copy';
    const label = document.createElement('strong');
    label.textContent = 'Adicionar lista';
    const meta = document.createElement('small');
    meta.textContent = 'Xtream ou M3U';
    copy.appendChild(label);
    copy.appendChild(meta);
    card.appendChild(symbol);
    card.appendChild(copy);
    card.addEventListener('click', () => this.selectSource(index));
    this.cardEls.push(card);
    return card;
  }

  private selectSource(index: number): void {
    this.sourceIndex = Math.max(0, Math.min(this.cardEls.length - 1, index));
    this.zone = 'list';
    this.actionIndex = 0;
    this.renderDetails();
    this.renderFocus();
  }

  private enterActions(): void {
    this.zone = 'actions';
    this.actionIndex = 0;
    this.renderFocus();
  }

  private renderDetails(): void {
    for (const child of Array.from(this.details.children)) {
      if (child !== this.actionsEl) child.remove();
    }
    this.actionsEl.textContent = '';
    this.actionEls = [];
    const source = this.opts.sources[this.sourceIndex];

    const eyebrow = document.createElement('div');
    eyebrow.className = 'source-detail-eyebrow';
    const title = document.createElement('h2');
    const description = document.createElement('p');

    if (!source) {
      eyebrow.textContent = 'nova conexão';
      title.textContent = 'Adicionar uma lista';
      description.textContent = 'Conecte outro provedor por login Xtream ou informe um link M3U.';
      this.actions = [{ label: 'Adicionar lista', hint: 'abrir formulário de conexão', icon: 'plus', run: this.opts.onAdd }];
    } else {
      const active = source.id === this.opts.activeId;
      eyebrow.textContent = active ? 'fonte ativa agora' : 'fonte disponível';
      title.textContent = source.name;
      description.textContent = source.type === 'xtream'
        ? `${source.baseUrl}  •  usuário ${source.username}`
        : source.type === 'm3u-url'
          ? source.url
          : 'Arquivo M3U local';
      this.actions = [
        ...(active ? [] : [{ label: 'Ativar esta lista', hint: 'usar na Home e no catálogo', icon: 'power' as IconName, run: () => this.opts.onActivate(source) }]),
        { label: 'Editar dados', hint: 'servidor, usuário, senha ou URL', icon: 'edit', run: () => this.opts.onEdit(source) },
        { label: 'Excluir lista', hint: 'remove apenas deste aparelho', icon: 'trash', danger: true, run: () => this.openConfirm(source) },
      ];
    }

    this.details.insertBefore(eyebrow, this.actionsEl);
    this.details.insertBefore(title, this.actionsEl);
    this.details.insertBefore(description, this.actionsEl);
    for (const [index, action] of this.actions.entries()) {
      const button = document.createElement('button');
      button.className = `source-manager-action${action.danger ? ' danger' : ''}`;
      button.appendChild(icon(action.icon));
      const copy = document.createElement('span');
      const label = document.createElement('strong');
      label.textContent = action.label;
      const hint = document.createElement('small');
      hint.textContent = action.hint;
      copy.appendChild(label);
      copy.appendChild(hint);
      button.appendChild(copy);
      button.addEventListener('click', () => {
        this.zone = 'actions';
        this.actionIndex = index;
        this.renderFocus();
        action.run();
      });
      this.actionEls.push(button);
      this.actionsEl.appendChild(button);
    }
  }

  private openConfirm(source: StoredSource): void {
    const overlay = document.createElement('div');
    overlay.className = 'source-confirm';
    const dialog = document.createElement('div');
    dialog.className = 'source-confirm-dialog';
    const symbol = document.createElement('span');
    symbol.className = 'source-confirm-icon';
    symbol.appendChild(icon('trash'));
    const title = document.createElement('h3');
    title.textContent = `Excluir “${source.name}”?`;
    const copy = document.createElement('p');
    copy.textContent = 'A lista e suas credenciais serão removidas deste aparelho. O provedor não será alterado.';
    const buttons = document.createElement('div');
    buttons.className = 'source-confirm-actions';
    const cancel = this.confirmButton('Cancelar', () => this.closeConfirm());
    const remove = this.confirmButton('Excluir', () => this.opts.onDelete(source), true);
    buttons.appendChild(cancel);
    buttons.appendChild(remove);
    dialog.appendChild(symbol);
    dialog.appendChild(title);
    dialog.appendChild(copy);
    dialog.appendChild(buttons);
    overlay.appendChild(dialog);
    this.el.appendChild(overlay);
    this.confirm = overlay;
    this.confirmButtons = [cancel, remove];
    this.confirmIndex = 0;
    this.renderConfirmFocus();
  }

  private confirmButton(label: string, run: () => void, danger = false): HTMLButtonElement {
    const button = document.createElement('button');
    button.className = `source-confirm-btn${danger ? ' danger' : ''}`;
    button.textContent = label;
    button.addEventListener('click', run);
    return button;
  }

  private handleConfirm(action: RemoteAction): void {
    if (action === 'back') return this.closeConfirm();
    if (action === 'left' || action === 'right') {
      this.confirmIndex = action === 'left' ? 0 : 1;
      this.renderConfirmFocus();
    } else if (action === 'enter') this.confirmButtons[this.confirmIndex]?.click();
  }

  private closeConfirm(): void {
    this.confirm?.remove();
    this.confirm = undefined;
    this.confirmButtons = [];
    this.renderFocus();
  }

  private renderFocus(): void {
    this.cardEls.forEach((card, index) => card.classList.toggle('focused', this.zone === 'list' && index === this.sourceIndex));
    this.actionEls.forEach((button, index) => button.classList.toggle('focused', this.zone === 'actions' && index === this.actionIndex));
    const current = this.zone === 'list' ? this.cardEls[this.sourceIndex] : this.actionEls[this.actionIndex];
    current?.scrollIntoView?.({ block: 'nearest' });
  }

  private renderConfirmFocus(): void {
    this.confirmButtons.forEach((button, index) => button.classList.toggle('focused', index === this.confirmIndex));
  }
}
