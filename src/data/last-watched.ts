import type { PlayKind } from '../player/player';

// Histórico compacto para a faixa "Continuar assistindo" da Home.

export interface LastWatched {
  title: string;
  url: string;
  kind: PlayKind;
  epgChannelId?: string;
  positionSec?: number;
  artwork?: string;
  seriesId?: string;
  seriesTitle?: string;
  ts: number;
}

const KEY = 'iptv:last-watched';
const HISTORY_KEY = 'iptv:watch-history';
const MAX_HISTORY = 4;

export function getWatchHistory(): LastWatched[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) return parsed.slice(0, MAX_HISTORY) as LastWatched[];
    }
    // migra sem perda o formato antigo de registro único
    const legacy = localStorage.getItem(KEY);
    return legacy ? [JSON.parse(legacy) as LastWatched] : [];
  } catch {
    return [];
  }
}

export function getLastWatched(): LastWatched | null {
  return getWatchHistory()[0] ?? null;
}

export function saveLastWatched(lw: LastWatched): void {
  try {
    const key = historyKey(lw);
    const history = getWatchHistory().filter((item) => historyKey(item) !== key);
    const next = [lw, ...history].slice(0, MAX_HISTORY);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    // mantém compatibilidade com versões antigas do app
    localStorage.setItem(KEY, JSON.stringify(lw));
  } catch {
    /* storage indisponivel — ignora */
  }
}

/** Atualiza so a posicao (VOD) do ultimo assistido. */
export function updatePosition(url: string, positionSec: number): void {
  const history = getWatchHistory();
  const index = history.findIndex((item) => item.url === url);
  if (index < 0) return;
  history[index] = { ...history[index], positionSec, ts: Date.now() };
  try {
    history.sort((a, b) => b.ts - a.ts);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, MAX_HISTORY)));
    localStorage.setItem(KEY, JSON.stringify(history[0]));
  } catch {
    /* storage indisponivel — ignora */
  }
}

function historyKey(item: LastWatched): string {
  return item.seriesId ? `series:${item.seriesId}` : `${item.kind}:${item.url}`;
}
