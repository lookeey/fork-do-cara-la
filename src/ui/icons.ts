export type IconName =
  | 'live'
  | 'film'
  | 'series'
  | 'search'
  | 'settings'
  | 'sources'
  | 'trash'
  | 'bug'
  | 'plus'
  | 'play'
  | 'pause'
  | 'back'
  | 'rewind'
  | 'forward'
  | 'grid'
  | 'list'
  | 'signal'
  | 'link'
  | 'user'
  | 'lock'
  | 'check'
  | 'alert'
  | 'edit'
  | 'power'
  | 'recent'
  | 'motion';

const PATHS: Record<IconName, string> = {
  live: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="m8 2 4 4 4-4"/><path d="m10 10 5 2.5-5 2.5z"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M8 4v5m8-5v5M8 15h.01M12 15h.01M16 15h.01"/>',
  series: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 7h8M8 11h8M8 15h5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.03 1.56V21h-4v-.09A1.7 1.7 0 0 0 9 19.36a1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.63 15 1.7 1.7 0 0 0 3.08 14H3v-4h.09A1.7 1.7 0 0 0 4.64 9a1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.63a1.7 1.7 0 0 0 1-1.55V3h4v.09A1.7 1.7 0 0 0 15 4.64a1.7 1.7 0 0 0 1.88-.34l.06-.06 2.83 2.83-.06.06A1.7 1.7 0 0 0 19.37 9 1.7 1.7 0 0 0 20.92 10H21v4h-.09A1.7 1.7 0 0 0 19.4 15Z"/>',
  sources: '<path d="M4 7h16M6 3h12M6 11h12a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2Z"/>',
  trash: '<path d="M4 7h16M9 3h6l1 4H8l1-4Zm-2 4 1 14h10l1-14M10 11v6m4-6v6"/>',
  bug: '<rect x="6" y="7" width="12" height="13" rx="6"/><path d="M9 7V5a3 3 0 0 1 6 0v2M3 13h3m12 0h3M4 8l3 2m13-2-3 2M4 19l3-2m13 2-3-2M12 10v10"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  play: '<path d="m8 5 11 7-11 7z"/>',
  pause: '<path d="M9 5v14M15 5v14"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  rewind: '<path d="m11 18-8-6 8-6v12Zm10 0-8-6 8-6v12Z"/>',
  forward: '<path d="m13 6 8 6-8 6V6ZM3 6l8 6-8 6V6Z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12M3 6h.01M3 12h.01M3 18h.01"/>',
  signal: '<path d="M5 12.5a10 10 0 0 1 14 0M8 16a6 6 0 0 1 8 0M12 20h.01"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.1.1l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1M14 11a5 5 0 0 0-7.1-.1l-2 2A5 5 0 0 0 12 20l1.1-1.1"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  alert: '<path d="M12 4 3 20h18L12 4Zm0 5v5m0 3h.01"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4L16.5 3.5Z"/>',
  power: '<path d="M12 2v10M5.6 5.6a9 9 0 1 0 12.8 0"/>',
  recent: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2M3 4v5h5"/>',
  motion: '<path d="M4 8h10a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M5 16h6a3 3 0 1 1-3 3"/>',
};

export function icon(name: IconName, className = 'icon'): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', className);
  svg.innerHTML = PATHS[name];
  return svg;
}
