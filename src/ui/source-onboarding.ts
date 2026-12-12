import type { SourceConfig } from '../data/config';
import type { RemoteAction } from '../platform/keys';
import { icon, type IconName } from './icons';
import type { Screen } from './screen';

export interface SourceOnboardingOptions {
  onSubmit: (config: SourceConfig) => void;
  onBack?: () => void;
  onboarding?: boolean;
  initial?: SourceConfig;
}

type Mode = 'xtream' | 'm3u';

/** Cadastro de fonte com dois caminhos explícitos, pensado para controle remoto. */
export class SourceOnboarding implements Screen {
  readonly el: HTMLElement;
  private readonly modes: HTMLButtonElement[] = [];
  private readonly fields: HTMLElement;
  private readonly error: HTMLElement;
  private readonly save: HTMLButtonElement;
  private controls: HTMLElement[] = [];
  private mode: Mode = 'xtream';
  private focus = 0;

  constructor(private readonly opts: SourceOnboardingOptions) {
    this.mode = opts.initial?.type === 'm3u-url' ? 'm3u' : 'xtream';
    this.el = document.createElement('div');
    this.el.className = 'screen source-onboarding';

    const ambiance = document.createElement('div');
    ambiance.className = 'onboarding-ambiance';
    const panel = document.createElement('main');
    panel.className = 'source-panel';

    const brand = document.createElement('div');
    brand.className = 'onboarding-brand';
    brand.innerHTML = '<span class="brand-mark"></span><span>IPTV <b>JL</b></span>';
    const kicker = document.createElement('div');
    kicker.className = 'source-kicker';
    kicker.textContent = opts.onboarding ? 'bem-vindo à sua nova experiência de TV' : 'gerenciar fontes';
    const title = document.createElement('h1');
    title.textContent = opts.initial ? 'Editar lista IPTV' : 'Conectar lista IPTV';
    const subtitle = document.createElement('p');
    subtitle.className = 'source-subtitle';
    subtitle.textContent = opts.initial
      ? 'Atualize os dados de acesso. A alteração fica salva apenas neste aparelho.'
      : 'Escolha como seu provedor entregou o acesso. Seus dados ficam salvos apenas neste aparelho.';

    const modePicker = document.createElement('div');
    modePicker.className = 'source-modes';
    modePicker.appendChild(this.makeMode('xtream', 'Xtream', 'Servidor, usuário e senha', 'user'));
    modePicker.appendChild(this.makeMode('m3u', 'Link M3U', 'Uma URL pronta da lista', 'link'));

    this.fields = document.createElement('div');
    this.fields.className = 'source-fields';
    this.error = document.createElement('div');
    this.error.className = 'source-error';

    this.save = document.createElement('button');
    this.save.className = 'source-save';
    this.save.appendChild(icon('check'));
    this.save.appendChild(document.createTextNode(opts.initial ? 'Salvar alterações' : 'Salvar e conectar'));
    this.save.addEventListener('click', () => this.submit());

    const footer = document.createElement('div');
    footer.className = 'source-footer';
    footer.textContent = opts.onBack ? 'Voltar para cancelar  •  OK para selecionar' : 'Use as setas para navegar  •  OK para selecionar';

    panel.appendChild(brand);
    panel.appendChild(kicker);
    panel.appendChild(title);
    panel.appendChild(subtitle);
    panel.appendChild(modePicker);
    panel.appendChild(this.fields);
    panel.appendChild(this.error);
    panel.appendChild(this.save);
    panel.appendChild(footer);
    this.el.appendChild(ambiance);
    this.el.appendChild(panel);
    this.renderFields();
  }

  mount(parent: HTMLElement): void {
    parent.appendChild(this.el);
    this.setFocus(0);
  }

  setVisible(visible: boolean): void {
    this.el.style.display = visible ? '' : 'none';
  }

  destroy(): void {
    this.el.remove();
  }

  handleAction(action: RemoteAction): void {
    if (action === 'back') return this.opts.onBack?.();
    if (action === 'left' && this.focus < 2) return this.selectMode('xtream');
    if (action === 'right' && this.focus < 2) return this.selectMode('m3u');
    if (action === 'up') {
      if (this.focus === 2) this.setFocus(this.mode === 'xtream' ? 0 : 1);
      else this.setFocus(this.focus - 1);
    } else if (action === 'down') {
      if (this.focus < 2) this.setFocus(2);
      else this.setFocus(this.focus + 1);
    } else if (action === 'enter') {
      if (this.focus < 2) this.selectMode(this.focus === 0 ? 'xtream' : 'm3u');
      else if (this.controls[this.focus] === this.save) this.submit();
      else (this.controls[this.focus] as HTMLInputElement)?.focus();
    }
  }

  private makeMode(mode: Mode, title: string, copy: string, iconName: IconName): HTMLButtonElement {
    const button = document.createElement('button');
    button.className = 'source-mode';
    button.appendChild(icon(iconName));
    const text = document.createElement('span');
    const strong = document.createElement('strong');
    strong.textContent = title;
    const small = document.createElement('small');
    small.textContent = copy;
    text.appendChild(strong);
    text.appendChild(small);
    button.appendChild(text);
    button.addEventListener('click', () => this.selectMode(mode));
    this.modes.push(button);
    return button;
  }

  private selectMode(mode: Mode): void {
    this.mode = mode;
    this.error.textContent = '';
    this.renderFields();
    this.setFocus(mode === 'xtream' ? 0 : 1);
  }

  private renderFields(): void {
    this.fields.textContent = '';
    const specs = this.mode === 'xtream'
      ? [
          ['Servidor', 'http://servidor:porta', 'url', 'link'],
          ['Usuário', 'Seu usuário', 'text', 'user'],
          ['Senha', 'Sua senha', 'password', 'lock'],
        ]
      : [['URL da lista M3U', 'http://servidor/lista.m3u', 'url', 'link']];
    const inputs: HTMLInputElement[] = [];
    for (const [labelText, placeholder, type, iconName] of specs) {
      const label = document.createElement('label');
      label.className = 'source-field';
      const caption = document.createElement('span');
      caption.textContent = labelText;
      const inputWrap = document.createElement('span');
      inputWrap.className = 'source-input-wrap';
      inputWrap.appendChild(icon(iconName as IconName));
      const input = document.createElement('input');
      input.className = 'form-input';
      input.type = type;
      input.placeholder = placeholder;
      input.spellcheck = false;
      input.setAttribute('autocapitalize', 'off');
      input.setAttribute('autocomplete', 'off');
      input.addEventListener('focus', () => {
        const idx = this.controls.indexOf(input);
        if (idx >= 0) this.setFocus(idx);
      });
      input.addEventListener('keydown', (event) => this.onInputKey(event, input));
      inputWrap.appendChild(input);
      label.appendChild(caption);
      label.appendChild(inputWrap);
      this.fields.appendChild(label);
      inputs.push(input);
    }
    if (this.opts.initial?.type === 'xtream' && this.mode === 'xtream') {
      inputs[0].value = this.opts.initial.baseUrl;
      inputs[1].value = this.opts.initial.username;
      inputs[2].value = this.opts.initial.password;
    } else if (this.opts.initial?.type === 'm3u-url' && this.mode === 'm3u') {
      inputs[0].value = this.opts.initial.url;
    }
    this.controls = [...this.modes, ...inputs, this.save];
    this.renderFocus();
  }

  private onInputKey(event: KeyboardEvent, input: HTMLInputElement): void {
    const idx = this.controls.indexOf(input);
    if (event.keyCode === 38 || event.keyCode === 40) {
      event.preventDefault();
      input.blur();
      if (event.keyCode === 38 && idx === 2) this.setFocus(this.mode === 'xtream' ? 0 : 1);
      else this.setFocus(idx + (event.keyCode === 38 ? -1 : 1));
    } else if (event.keyCode === 13) {
      event.preventDefault();
      input.blur();
      if (idx === this.controls.length - 2) this.submit();
      else this.setFocus(idx + 1);
    } else if (event.keyCode === 27 || event.keyCode === 10009) {
      event.preventDefault();
      this.opts.onBack?.();
    }
  }

  private setFocus(index: number): void {
    this.focus = Math.max(0, Math.min(this.controls.length - 1, index));
    this.renderFocus();
  }

  private renderFocus(): void {
    this.controls.forEach((control, i) => control.classList.toggle('focused', i === this.focus));
    this.modes.forEach((button, i) => button.classList.toggle('selected', this.mode === (i === 0 ? 'xtream' : 'm3u')));
    this.controls[this.focus]?.scrollIntoView?.({ block: 'nearest' });
  }

  private submit(): void {
    const values = Array.from(this.fields.querySelectorAll('input')).map((input) => input.value.trim());
    try {
      if (values.some((value) => !value)) throw new Error('Preencha todos os campos para continuar.');
      if (this.mode === 'm3u') {
        const url = validUrl(values[0]);
        this.opts.onSubmit({ type: 'm3u-url', name: new URL(url).host || 'Lista M3U', url });
        return;
      }
      const baseUrl = validUrl(values[0]);
      const parsed = new URL(baseUrl);
      this.opts.onSubmit({
        type: 'xtream',
        name: parsed.host || 'Lista Xtream',
        baseUrl: `${parsed.protocol}//${parsed.host}`,
        username: values[1],
        password: values[2],
      });
    } catch (error) {
      this.error.textContent = error instanceof Error ? error.message : 'Confira os dados informados.';
    }
  }
}

function validUrl(value: string): string {
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error();
    return url.toString();
  } catch {
    throw new Error('Informe uma URL completa, começando com http:// ou https://.');
  }
}
