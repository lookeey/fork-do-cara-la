const RECENT_WEEKS_KEY = 'iptv:recent-weeks';
const REDUCE_MOTION_KEY = 'iptv:reduce-motion';

export const RECENT_WEEK_OPTIONS = [1, 2, 4, 8, 12] as const;

export function getRecentWeeks(): number {
  const value = Number(localStorage.getItem(RECENT_WEEKS_KEY));
  return RECENT_WEEK_OPTIONS.includes(value as (typeof RECENT_WEEK_OPTIONS)[number]) ? value : 4;
}

export function setRecentWeeks(weeks: number): void {
  localStorage.setItem(RECENT_WEEKS_KEY, String(weeks));
}

export function getReduceMotion(): boolean {
  return localStorage.getItem(REDUCE_MOTION_KEY) === 'true';
}

export function setReduceMotion(reduce: boolean): void {
  localStorage.setItem(REDUCE_MOTION_KEY, String(reduce));
  applyMotionPreference();
}

export function applyMotionPreference(): void {
  document.documentElement.classList.toggle('reduce-motion', getReduceMotion());
}
