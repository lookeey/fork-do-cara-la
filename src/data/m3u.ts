import { gatewayUrl, providerHeaders } from '../platform/http';
import type { Source } from './source';
import type { Category, ContentKind, Episode, EpgEntry, Series, Stream } from './types';

interface M3uEntry {
  id: string;
  kind: ContentKind;
  name: string;
  seriesName?: string;
  season?: number;
  episode?: number;
  categoryId: string;
  categoryName: string;
  logo?: string;
  epgChannelId?: string;
  url: string;
  addedAt?: number;
}

/** Fonte M3U leve: baixa uma vez e mantém só os metadados necessários em memória. */
export class M3uSource implements Source {
  private loading?: Promise<M3uEntry[]>;

  constructor(private readonly url: string) {}

  async categories(kind: ContentKind): Promise<Category[]> {
    const entries = await this.entries();
    const seen: Record<string, Category> = {};
    for (const entry of entries) {
      if (entry.kind === kind && !seen[entry.categoryId]) {
        seen[entry.categoryId] = { id: entry.categoryId, name: entry.categoryName, kind };
      }
    }
    return Object.keys(seen).map((key) => seen[key]);
  }

  async streams(kind: 'live' | 'movie', categoryId?: string): Promise<Stream[]> {
    const entries = await this.entries();
    return entries
      .filter((entry) => entry.kind === kind && (!categoryId || entry.categoryId === categoryId))
      .map((entry, index) => ({
        id: entry.id,
        kind,
        name: entry.name,
        categoryId: entry.categoryId,
        logo: entry.logo,
        url: entry.url,
        epgChannelId: kind === 'live' ? entry.epgChannelId : undefined,
        num: kind === 'live' ? index + 1 : undefined,
        addedAt: entry.addedAt,
      }));
  }

  async series(categoryId?: string): Promise<Series[]> {
    const entries = (await this.entries()).filter(
      (entry) => entry.kind === 'series' && (!categoryId || entry.categoryId === categoryId),
    );
    const seen: Record<string, Series> = {};
    for (const entry of entries) {
      const name = entry.seriesName ?? entry.name;
      const id = seriesId(entry.categoryId, name);
      if (!seen[id]) seen[id] = { id, name, categoryId: entry.categoryId, logo: entry.logo, addedAt: entry.addedAt };
    }
    return Object.keys(seen).map((key) => seen[key]);
  }

  async episodes(id: string): Promise<Episode[]> {
    const entries = await this.entries();
    return entries
      .filter((entry) => entry.kind === 'series' && seriesId(entry.categoryId, entry.seriesName ?? entry.name) === id)
      .map((entry, index) => ({
        id: entry.id,
        seriesId: id,
        season: entry.season ?? 1,
        episode: entry.episode ?? index + 1,
        title: entry.name,
        url: entry.url,
        addedAt: entry.addedAt,
      }))
      .sort((a, b) => a.season - b.season || a.episode - b.episode);
  }

  shortEpg(_channelId: string, _limit?: number): Promise<EpgEntry[]> {
    return Promise.resolve([]);
  }

  private entries(): Promise<M3uEntry[]> {
    if (!this.loading) this.loading = this.load();
    return this.loading;
  }

  private async load(): Promise<M3uEntry[]> {
    const headers = providerHeaders();
    const response = await fetch(gatewayUrl(this.url), headers ? { headers } : undefined);
    if (!response.ok) throw new Error(`Não foi possível baixar a lista (HTTP ${response.status}).`);
    const text = await response.text();
    if (text.indexOf('#EXTM3U') < 0 && text.indexOf('#EXTINF') < 0) {
      throw new Error('O endereço informado não parece ser uma lista M3U válida.');
    }
    return parseM3u(text, this.url).map((entry) => ({ ...entry, url: gatewayUrl(entry.url) }));
  }
}

export function parseM3u(text: string, baseUrl: string): M3uEntry[] {
  const lines = text.split(/\r?\n/);
  const out: M3uEntry[] = [];
  let info = '';
  for (const raw of lines) {
    const line = raw.trim();
    if (line.startsWith('#EXTINF:')) {
      info = line;
      continue;
    }
    if (!info || !line || line.startsWith('#')) continue;
    const attrs = attributes(info);
    const comma = info.lastIndexOf(',');
    const name = (comma >= 0 ? info.slice(comma + 1) : attrs['tvg-name'] || 'Sem título').trim();
    const categoryName = (attrs['group-title'] || 'Outros').trim();
    const kind = detectKind(line, categoryName, name);
    const episode = kind === 'series' ? episodeInfo(name) : undefined;
    let url = line;
    try {
      url = new URL(line, baseUrl).toString();
    } catch {
      /* o player exibirá um erro mais claro se a URL do item estiver inválida */
    }
    out.push({
      id: `m3u-${out.length}`,
      kind,
      name,
      seriesName: episode?.name,
      season: episode?.season,
      episode: episode?.episode,
      categoryId: categoryId(kind, categoryName),
      categoryName,
      logo: attrs['tvg-logo'] || undefined,
      epgChannelId: attrs['tvg-id'] || undefined,
      url,
      addedAt: parseDate(attrs.added || attrs['tvg-added'] || attrs['last-modified']),
    });
    info = '';
  }
  return out;
}

function parseDate(value?: string): number | undefined {
  if (!value) return undefined;
  const number = Number(value);
  if (Number.isFinite(number) && number > 0) return number > 1e12 ? number : number * 1000;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function attributes(line: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([\w-]+)="([^"]*)"/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(line))) out[match[1].toLowerCase()] = match[2];
  return out;
}

function detectKind(url: string, group: string, name: string): ContentKind {
  const value = `${url} ${group} ${name}`.toLowerCase();
  if (/\/series\/|\bs\d{1,2}[ ._-]*e\d{1,3}\b|\btemporada\b/.test(value)) return 'series';
  if (/\/movie\/|\bfilmes?\b|\bmovies?\b|\bvod\b/.test(value)) return 'movie';
  return 'live';
}

function episodeInfo(title: string): { name: string; season: number; episode: number } {
  const match = title.match(/^(.*?)[ ._-]+S(\d{1,2})[ ._-]*E(\d{1,3})(?:\b|[ ._-])/i);
  if (!match) return { name: title, season: 1, episode: 1 };
  return { name: match[1].trim() || title, season: Number(match[2]), episode: Number(match[3]) };
}

function categoryId(kind: ContentKind, name: string): string {
  return `${kind}:${hash(name.toLowerCase())}`;
}

function seriesId(category: string, name: string): string {
  return `${category}:${hash(name.toLowerCase())}`;
}

function hash(value: string): string {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
