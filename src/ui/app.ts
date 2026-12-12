import { makeStore } from '../cache/kv';
import { CachedSource } from '../data/cached';
import { detectSource, type SourceConfig } from '../data/config';
import { createSource } from '../data/factory';
import { getLastWatched, getWatchHistory, saveLastWatched, updatePosition } from '../data/last-watched';
import { CatalogSearch, type SearchHit } from '../data/search';
import {
  addSource,
  getActiveSource,
  getSources,
  removeSource,
  setActive,
  updateSource,
  type StoredSource,
} from '../data/sources-store';
import type { Category, ContentKind, EpgEntry, Series, Stream } from '../data/types';
import { dbg, isDebug, setDebug } from '../platform/debug';
import { actionFromKey, registerTizenKeys } from '../platform/keys';
import type { PlaySource } from '../player/player';
import { DetailView } from './detail-view';
import { HomeView } from './home-view';
import { ListView, type ListItem } from './list-view';
import { LiveBackdrop } from './live-backdrop';
import { LiveWatchView } from './live-watch';
import { PlayerView } from './player-view';
import { SearchView } from './search-view';
import { SourceOnboarding } from './source-onboarding';
import { SourceManagerView } from './source-manager';
import { MediaLibraryView, type MediaCategory } from './media-library-view';
import {
  applyMotionPreference,
  getRecentWeeks,
  getReduceMotion,
  RECENT_WEEK_OPTIONS,
  setRecentWeeks,
  setReduceMotion,
} from './preferences';
import type { Screen } from './screen';

/** Controlador da app: pilha de telas + fonte ativa + carga de dados (cacheada). */
export class App {
  private readonly stack: Screen[] = [];
  private source?: CachedSource;
  private activeName = '';
  private liveBackdrop?: LiveBackdrop;

  constructor(private readonly root: HTMLElement) {}

  start(): void {
    applyMotionPreference();
    registerTizenKeys();
    window.addEventListener('keydown', (e) => {
      const t = e.target as HTMLElement | null;
      // enquanto um campo de texto está focado, deixa o browser/IME tratar
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      const action = actionFromKey(e);
      if (!action) {
        dbg(`tecla não mapeada: keyCode=${e.keyCode} key=${e.key}`);
        return;
      }
      e.preventDefault();
      this.top?.handleAction(action);
    });

    const active = getActiveSource() ?? this.envSource();
    if (active) {
      this.useSource(active);
      this.openHome();
    } else {
      this.openAddSource(true);
    }
  }

  /**
   * Atalho opcional para testes automatizados: aceita uma URL Xtream COMPLETA
   * em VITE_XTREAM_BASE. O uso normal, inclusive no browser, e pela tela de login.
   * Com VITE_DEV_TIME=true as credenciais entram no bundle; nunca usar em release.
   */
  private envSource(): SourceConfig | null {
    const useEnv = import.meta.env.DEV || import.meta.env.VITE_DEV_TIME === 'true';
    const base = useEnv ? import.meta.env.VITE_XTREAM_BASE : undefined;
    if (!base) return null;
    const source = detectSource(base, 'Lista (env)');
    return source.type === 'xtream' ? source : null;
  }

  // ---- pilha ----
  private get top(): Screen | undefined {
    return this.stack[this.stack.length - 1];
  }

  private push(view: Screen): void {
    this.top?.setVisible(false);
    this.stack.push(view);
    view.mount(this.root);
  }

  private pop(): void {
    if (this.stack.length <= 1) return;
    this.stack.pop()?.destroy();
    this.top?.setVisible(true);
  }

  /** Troca a tela do topo sem mexer no resto da pilha (toggle lista↔grade). */
  private swapTop(view: Screen): void {
    this.stack.pop()?.destroy();
    this.stack.push(view);
    view.mount(this.root);
  }

  private resetToHome(): void {
    this.stopLiveBackdrop();
    while (this.stack.length) this.stack.pop()?.destroy();
    this.openHome();
  }

  // ---- fonte ----
  private useSource(cfg: SourceConfig): void {
    this.source = new CachedSource(createSource(cfg), makeStore(), undefined, sourceCacheNamespace(cfg));
    this.activeName = cfg.name;
  }

  private requireSource(): CachedSource {
    if (!this.source) throw new Error('Nenhuma fonte ativa');
    return this.source;
  }

  // ---- telas ----
  private openHome(): void {
    const history = getWatchHistory();
    this.push(
      new HomeView({
        sourceName: this.activeName,
        watchHistory: history,
        onContinue: (item) => this.openPlayer(
          {
            url: item.url,
            kind: item.kind,
            title: item.title,
            epgChannelId: item.epgChannelId,
            artwork: item.artwork,
            seriesId: item.seriesId,
            seriesTitle: item.seriesTitle,
          },
          item.positionSec,
        ),
        actions: [
          { label: 'Ao Vivo', eyebrow: 'canais e programação', icon: 'live', onSelect: () => void this.openCategories('live') },
          { label: 'Filmes', eyebrow: 'cinema sob demanda', icon: 'film', onSelect: () => void this.openCategories('movie') },
          { label: 'Séries', eyebrow: 'temporadas e episódios', icon: 'series', onSelect: () => void this.openCategories('series') },
          { label: 'Buscar', eyebrow: 'todo o catálogo', icon: 'search', onSelect: () => this.openSearch() },
          { label: 'Opções', eyebrow: 'fontes e preferências', icon: 'settings', onSelect: () => this.openSettings() },
          { label: 'Recentes', eyebrow: recentPeriodLabel(getRecentWeeks()), icon: 'recent', onSelect: () => void this.openRecent() },
        ],
      }),
    );
  }

  private openSettings(): void {
    this.push(this.makeSettingsView());
  }

  private makeSettingsView(initialIndex = 0): ListView {
    const weeks = getRecentWeeks();
    const items: ListItem[] = [
      { label: 'Fontes e listas', glyph: 'sources', sublabel: this.activeName ? `ativa: ${this.activeName}` : undefined },
      { label: 'Recentemente adicionados', glyph: 'recent', sublabel: `considerar ${recentPeriodLabel(weeks)}` },
      { label: `Reduzir movimento: ${getReduceMotion() ? 'ligado' : 'desligado'}`, glyph: 'motion', sublabel: 'útil em TVs com desempenho mais baixo' },
      { label: 'Limpar cache', glyph: 'trash', sublabel: 'remove capas e catálogos temporários' },
      { label: `Debug na tela: ${isDebug() ? 'ligado' : 'desligado'}`, glyph: 'bug' },
    ];
    return new ListView({
      title: 'Opções',
      items,
      initialIndex,
      onSelect: (i) => {
        if (i === 0) this.openSources();
        else if (i === 1) this.openRecentWeeks();
        else if (i === 2) {
          setReduceMotion(!getReduceMotion());
          this.swapTop(this.makeSettingsView(2));
        } else if (i === 3) void this.clearCache();
        else if (i === 4) {
          setDebug(!isDebug());
          this.swapTop(this.makeSettingsView(4));
        }
      },
      onBack: () => this.pop(),
    });
  }

  private openRecentWeeks(): void {
    const current = getRecentWeeks();
    this.push(new ListView({
      title: 'Período dos recentes',
      items: RECENT_WEEK_OPTIONS.map((weeks) => ({
        label: `${weeks} ${weeks === 1 ? 'semana' : 'semanas'}`,
        sublabel: weeks === current ? 'selecionado' : undefined,
      })),
      initialIndex: Math.max(0, RECENT_WEEK_OPTIONS.findIndex((weeks) => weeks === current)),
      onSelect: (index) => {
        setRecentWeeks(RECENT_WEEK_OPTIONS[index]);
        this.pop();
        this.swapTop(this.makeSettingsView(1));
      },
      onBack: () => this.pop(),
    }));
  }

  private openSources(): void {
    this.push(this.makeSourceManager());
  }

  private makeSourceManager(): SourceManagerView {
    const active = getActiveSource();
    return new SourceManagerView({
      sources: getSources(),
      activeId: active?.id,
      onActivate: (source) => {
        setActive(source.id);
        this.useSource(source);
        this.resetToHome();
      },
      onEdit: (source) => this.openEditSource(source),
      onDelete: (source) => this.deleteSource(source),
      onAdd: () => this.openAddSource(),
      onBack: () => this.pop(),
    });
  }

  private openAddSource(onboarding = false): void {
    this.push(
      new SourceOnboarding({
        onboarding,
        onSubmit: (cfg) => {
          addSource(cfg); // persiste e ativa
          this.useSource(cfg);
          this.resetToHome();
        },
        onBack: onboarding ? undefined : () => this.pop(),
      }),
    );
  }

  private openEditSource(source: StoredSource): void {
    this.push(
      new SourceOnboarding({
        initial: source,
        onSubmit: (config) => {
          const updated = updateSource(source.id, config);
          if (!updated) return;
          const isActive = getActiveSource()?.id === source.id;
          if (isActive) {
            this.useSource(updated);
            this.resetToHome();
            return;
          }
          this.pop();
          this.swapTop(this.makeSourceManager());
        },
        onBack: () => this.pop(),
      }),
    );
  }

  private deleteSource(source: StoredSource): void {
    const wasActive = getActiveSource()?.id === source.id;
    removeSource(source.id);
    const next = getActiveSource();
    if (!next) {
      this.source = undefined;
      this.activeName = '';
      while (this.stack.length) this.stack.pop()?.destroy();
      this.openAddSource(true);
      return;
    }
    if (wasActive) {
      this.useSource(next);
      this.resetToHome();
      return;
    }
    this.swapTop(this.makeSourceManager());
  }

  private openSearch(): void {
    const source = this.requireSource();
    // o indice (~30k entradas slim) vive so enquanto a tela de busca existe
    const index = new CatalogSearch(source);
    this.push(
      new SearchView({
        title: 'Buscar',
        autoFocus: true,
        search: async (q, onStage) => {
          await index.ensureLoaded(onStage);
          return index.search(q);
        },
        onSelect: (hit) => this.openHit(hit),
        onBack: () => this.pop(),
      }),
    );
  }

  /** Abre um resultado de busca: serie → episodios; filme/canal → detalhe. */
  private openHit(hit: SearchHit): void {
    if (hit.kind === 'series') {
      void this.openEpisodes(hit.name, hit.id, hit.logo);
    } else {
      void this.openDetail({
        title: hit.name,
        url: hit.url,
        kind: hit.kind === 'live' ? 'live' : 'vod',
        epgChannelId: hit.epgChannelId,
        artwork: hit.logo,
      });
    }
  }

  // ---- Ao Vivo: modo TV (video atras, telas translucidas, zapping) ----
  private async openLive(): Promise<void> {
    try {
      const source = this.requireSource();
      const [cats, all] = await this.withLoading(() =>
        Promise.all([source.categories('live'), source.streams('live')]),
      );
      // ordem de zap/numeracao = num do provider
      const channels = all.slice().sort((a, b) => (a.num ?? 1e9) - (b.num ?? 1e9));
      this.startLiveBackdrop(channels);

      const counts: Record<string, number> = {};
      for (const c of channels) counts[c.categoryId] = (counts[c.categoryId] ?? 0) + 1;
      const index = new CatalogSearch(source, ['live']);
      this.push(
        new SearchView({
          title: 'Ao Vivo — categorias',
          placeholder: 'Buscar em Ao Vivo…',
          base: {
            items: cats.map((c) => ({ label: c.name, sublabel: `${counts[c.id] ?? 0} canais` })),
            hint: '▲ no topo da lista para buscar em Ao Vivo',
            emptyText: 'Nenhuma categoria',
            onSelect: (i) => this.openLiveChannels(cats[i], cats, channels),
          },
          search: async (q, onStage) => {
            await index.ensureLoaded(onStage);
            return index.search(q);
          },
          onSelect: (hit) => {
            const s = channels.find((c) => c.id === hit.id);
            if (s) this.watchLive(channels, s);
          },
          onBack: () => {
            this.stopLiveBackdrop(); // sair da secao desliga o video
            this.pop();
          },
        }),
      );
    } catch (err) {
      this.fail(err);
    }
  }

  private openLiveChannels(
    cat: Category,
    cats: Category[],
    channels: Stream[],
    initialIndex?: number,
    swap = false,
  ): void {
    const list = channels.filter((s) => s.categoryId === cat.id);
    const view = new ListView({
      title: cat.name,
      items: list.map((s, i) => ({ label: `${s.num ?? i + 1} · ${s.name}`, icon: s.logo })),
      initialIndex,
      onSelect: (i) =>
        this.watchLive(channels, list[i], (cur) => {
          // volta do modo assistir focando o canal zapeado; se ele for de
          // OUTRA categoria, troca a lista pela categoria dele
          const idx = list.findIndex((c) => c.id === cur.id);
          if (idx >= 0) return view.focusItem(idx);
          const dest = cats.find((c) => c.id === cur.categoryId);
          if (!dest) return;
          const destIdx = channels
            .filter((s) => s.categoryId === dest.id)
            .findIndex((s) => s.id === cur.id);
          this.openLiveChannels(dest, cats, channels, Math.max(0, destIdx), true);
        }),
      onBack: () => this.pop(),
      emptyText: 'Vazio',
    });
    if (swap) this.swapTop(view);
    else this.push(view);
  }

  /** Troca o canal do backdrop e persiste como ultimo assistido. */
  private zapLive(s: Stream): void {
    this.liveBackdrop?.play({ url: s.url, kind: 'live', title: s.name, epgChannelId: s.epgChannelId });
    saveLastWatched({ title: s.name, url: s.url, kind: 'live', epgChannelId: s.epgChannelId, ts: Date.now() });
  }

  /** Modo assistir: some a lista, banner de canal, ▲▼/CH∧∨ zapeiam. */
  private watchLive(channels: Stream[], s: Stream, onExitSync?: (cur: Stream) => void): void {
    this.zapLive(s);
    this.push(
      new LiveWatchView({
        channels,
        startIndex: Math.max(0, channels.findIndex((c) => c.id === s.id)),
        epg: (ch) => this.requireSource().shortEpg(ch, 1),
        onZap: (c) => this.zapLive(c),
        onExit: (cur) => {
          this.pop();
          onExitSync?.(cur);
        },
      }),
    );
  }

  private startLiveBackdrop(channels: Stream[]): void {
    if (this.liveBackdrop) return;
    // feedback de sintonia/erro fica no proprio backdrop (persistente),
    // nao em toast (que some e deixa a tela preta sem explicacao)
    this.liveBackdrop = new LiveBackdrop(this.root);
    // autoplay: ultimo assistido se for canal ao vivo; senao o canal padrao.
    // Nao salva como "ultimo assistido" — so escolha explicita conta.
    const lw = getLastWatched();
    if (lw && lw.kind === 'live') {
      this.liveBackdrop.play({ url: lw.url, kind: 'live', title: lw.title, epgChannelId: lw.epgChannelId });
      return;
    }
    const def = defaultChannel(channels);
    if (def) {
      this.liveBackdrop.play({ url: def.url, kind: 'live', title: def.name, epgChannelId: def.epgChannelId });
    }
  }

  private stopLiveBackdrop(): void {
    this.liveBackdrop?.destroy();
    this.liveBackdrop = undefined;
  }

  private async openCategories(kind: ContentKind): Promise<void> {
    if (kind === 'live') return this.openLive();
    try {
      const source = this.requireSource();
      const cats = await this.withLoading(() => source.categories(kind));
      this.openMediaLibrary(kind, cats);
    } catch (err) {
      this.fail(err);
    }
  }

  private openMediaLibrary(kind: 'movie' | 'series', categories: Category[]): void {
    const source = this.requireSource();
    const streams = new Map<string, Stream[]>();
    const shows = new Map<string, Series[]>();
    this.push(new MediaLibraryView({
      title: kind === 'movie' ? 'Filmes' : 'Séries',
      eyebrow: 'biblioteca',
      icon: kind === 'movie' ? 'film' : 'series',
      categories: categories.map(({ id, name }) => ({ id, name })),
      loadItems: async (category) => {
        if (kind === 'movie') {
          const list = await source.streams('movie', category.id);
          streams.set(category.id, list);
          return list.map((item) => ({ label: item.name, icon: item.logo }));
        }
        const list = await source.series(category.id);
        shows.set(category.id, list);
        return list.map((item) => ({ label: item.name, icon: item.logo }));
      },
      onSelect: (category, index) => {
        if (kind === 'series') {
          const item = shows.get(category.id)?.[index];
          if (item) void this.openEpisodes(item.name, item.id, item.logo);
          return;
        }
        const item = streams.get(category.id)?.[index];
        if (item) void this.openDetail({ title: item.name, url: item.url, kind: 'vod', artwork: item.logo });
      },
      onBack: () => this.pop(),
    }));
  }

  private async openRecent(): Promise<void> {
    try {
      const source = this.requireSource();
      const [movies, shows] = await this.withLoading(() => Promise.all([
        source.streams('movie'),
        source.series(),
      ]));
      const cutoff = Date.now() - getRecentWeeks() * 7 * 24 * 60 * 60 * 1000;
      const recent: RecentItem[] = [
        ...movies.map((item) => ({ kind: 'movie' as const, item })),
        ...shows.map((item) => ({ kind: 'series' as const, item })),
      ].filter(({ item }) => (item.addedAt ?? 0) >= cutoff)
        .sort((a, b) => (b.item.addedAt ?? 0) - (a.item.addedAt ?? 0));
      const categories: MediaCategory[] = [
        { id: 'all', name: 'Todos' },
        { id: 'movie', name: 'Filmes' },
        { id: 'series', name: 'Séries' },
      ];
      const visible = new Map<string, RecentItem[]>();
      this.push(new MediaLibraryView({
        title: 'Recentes',
        eyebrow: recentPeriodLabel(getRecentWeeks()),
        icon: 'recent',
        categories,
        loadItems: async (category) => {
          const list = category.id === 'all' ? recent : recent.filter((entry) => entry.kind === category.id);
          visible.set(category.id, list);
          return list.map(({ item, kind }) => ({
            label: item.name,
            icon: item.logo,
            sublabel: `${kind === 'movie' ? 'Filme' : 'Série'} · ${formatRecentDate(item.addedAt)}`,
          }));
        },
        onSelect: (category, index) => {
          const entry = visible.get(category.id)?.[index];
          if (!entry) return;
          if (entry.kind === 'series') void this.openEpisodes(entry.item.name, entry.item.id, entry.item.logo);
          else void this.openDetail({ title: entry.item.name, url: entry.item.url, kind: 'vod', artwork: entry.item.logo });
        },
        emptyText: 'A fonte não informou títulos novos nesse período.',
        onBack: () => this.pop(),
      }));
    } catch (err) {
      this.fail(err);
    }
  }

  private async openEpisodes(seriesName: string, seriesId: string, artwork?: string): Promise<void> {
    try {
      const source = this.requireSource();
      const eps = await this.withLoading(() => source.episodes(seriesId));
      this.push(
        new ListView({
          title: seriesName,
          items: eps.map((e) => ({ label: `S${e.season}E${e.episode}  ${e.title}` })),
          onSelect: (i) => {
            const e = eps[i];
            void this.openDetail({
              title: e.title,
              url: e.url,
              kind: 'vod',
              artwork,
              seriesId,
              seriesTitle: seriesName,
            });
          },
          onBack: () => this.pop(),
          emptyText: 'Sem episódios',
        }),
      );
    } catch (err) {
      this.fail(err);
    }
  }

  private async openDetail(playable: PlaySource): Promise<void> {
    let epg: EpgEntry[] | undefined;
    const ch = playable.epgChannelId;
    if (ch) {
      try {
        epg = await this.withLoading(() => this.requireSource().shortEpg(ch, 4));
      } catch {
        epg = undefined;
      }
    }
    this.push(
      new DetailView({
        playable,
        epg,
        onPlay: (src) => this.openPlayer(src),
        onBack: () => this.pop(),
      }),
    );
  }

  private openPlayer(src: PlaySource, startAt?: number): void {
    saveLastWatched({
      title: src.title ?? '',
      url: src.url,
      kind: src.kind,
      epgChannelId: src.epgChannelId,
      positionSec: startAt,
      artwork: src.artwork,
      seriesId: src.seriesId,
      seriesTitle: src.seriesTitle,
      ts: Date.now(),
    });
    this.push(
      new PlayerView(src, {
        startAt: src.kind === 'vod' ? startAt : undefined,
        onClose: () => this.pop(),
        onProgress: src.kind === 'vod' ? (sec) => updatePosition(src.url, sec) : undefined,
      }),
    );
  }

  private async clearCache(): Promise<void> {
    try {
      await this.requireSource().clear();
      this.toast('Cache limpo');
    } catch (err) {
      this.fail(err);
    }
  }

  // ---- util ----
  private async withLoading<T>(fn: () => Promise<T>): Promise<T> {
    const ov = document.createElement('div');
    ov.className = 'overlay';
    ov.textContent = 'Carregando…';
    this.root.appendChild(ov);
    try {
      return await fn();
    } finally {
      ov.remove();
    }
  }

  private toast(msg: string): void {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    this.root.appendChild(t);
    setTimeout(() => t.remove(), 1800);
  }

  private fail(err: unknown): void {
    console.error(err);
    this.toast('Erro ao carregar');
  }
}

/** Isola o cache de cada lista sem expor credenciais nas chaves do IndexedDB. */
function sourceCacheNamespace(source: SourceConfig): string {
  const raw = source.type === 'xtream'
    ? `${source.baseUrl}|${source.username}|${source.password}`
    : source.type === 'm3u-url'
      ? source.url
      : source.name;
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++) hash = Math.imul(hash ^ raw.charCodeAt(i), 16777619);
  return `source-v2-${(hash >>> 0).toString(36)}`;
}

type RecentItem =
  | { kind: 'movie'; item: Stream }
  | { kind: 'series'; item: Series };

function formatRecentDate(value?: number): string {
  if (!value) return 'data não informada';
  const days = Math.max(0, Math.floor((Date.now() - value) / (24 * 60 * 60 * 1000)));
  if (days === 0) return 'adicionado hoje';
  if (days === 1) return 'adicionado ontem';
  if (days < 7) return `há ${days} dias`;
  const weeks = Math.floor(days / 7);
  return `há ${weeks} ${weeks === 1 ? 'semana' : 'semanas'}`;
}

function recentPeriodLabel(weeks: number): string {
  return weeks === 1 ? 'a última semana' : `as últimas ${weeks} semanas`;
}

const DEFAULT_LIVE = 'globo sp fhd';

/** Canal padrao do autoplay: "Globo SP FHD" exato → contendo → primeiro da lista. */
function defaultChannel(channels: Stream[]): Stream | undefined {
  const norm = (s: string): string => s.toLowerCase().trim();
  return (
    channels.find((c) => norm(c.name) === DEFAULT_LIVE) ??
    channels.find((c) => norm(c.name).includes(DEFAULT_LIVE)) ??
    channels[0]
  );
}
