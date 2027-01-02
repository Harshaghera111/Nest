/**
 * src/lib/gamification.ts
 * Lightweight, truthful gamification derived from real completed wash history.
 * Nothing here is persisted separately — levels recalculate from Supabase data.
 */

export type WashLevel = {
  level: number;
  title: string;
  ownWashes: number;
  min: number;
  nextTarget: number | null;
  progress: number;
  toNext: number | null;
};

const TIERS = [
  { min: 0, title: 'Fresh Start', nextTarget: 1 },
  { min: 1, title: 'Bubble Beginner', nextTarget: 5 },
  { min: 5, title: 'Spin Specialist', nextTarget: 10 },
  { min: 10, title: 'Laundry Pro', nextTarget: 25 },
  { min: 25, title: 'Nest Legend', nextTarget: null },
] as const;

export function countOwnWashes(history: { isOwn?: boolean }[]): number {
  return history.reduce((total, item) => total + (item.isOwn ? 1 : 0), 0);
}

export function countPropertyWashesThisMonth(
  history: { completedAt?: string }[],
  now: Date = new Date(),
): number {
  return history.reduce((total, item) => {
    if (!item.completedAt) return total;
    const date = new Date(item.completedAt);
    if (Number.isNaN(date.getTime())) return total;
    return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth()
      ? total + 1
      : total;
  }, 0);
}

export type WashBadge = {
  id: string;
  title: string;
  emoji: string;
  description: string;
  threshold: number;
  unlocked: boolean;
  progress: number;
};

const BADGES = [
  { id: 'first-splash', title: 'First Splash', emoji: '🫧', threshold: 1, description: 'Complete your first wash.' },
  { id: 'bubble-buddy', title: 'Bubble Buddy', emoji: '🧼', threshold: 5, description: 'Complete 5 washes.' },
  { id: 'spin-star', title: 'Spin Star', emoji: '🌀', threshold: 10, description: 'Complete 10 washes.' },
  { id: 'laundry-pro', title: 'Laundry Pro', emoji: '🧺', threshold: 25, description: 'Complete 25 washes.' },
  { id: 'nest-legend', title: 'Nest Legend', emoji: '👑', threshold: 50, description: 'Complete 50 washes.' },
] as const;

/**
 * Collectible badge shelf derived from real completed washes. Badges are not
 * stored separately; unlocking recalculates from server-backed history.
 */
export function getWashBadges(ownWashes: number): WashBadge[] {
  const safeCount = Math.max(0, Math.floor(ownWashes));
  return BADGES.map((badge) => ({
    id: badge.id,
    title: badge.title,
    emoji: badge.emoji,
    description: badge.description,
    threshold: badge.threshold,
    unlocked: safeCount >= badge.threshold,
    progress: Math.max(0, Math.min(1, safeCount / badge.threshold)),
  }));
}

export function getNextWashBadge(ownWashes: number): WashBadge | null {
  return getWashBadges(ownWashes).find((badge) => !badge.unlocked) ?? null;
}

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

/**
 * Consecutive days with at least one completed wash of your own. Counts a
 * streak that ends today or yesterday; a gap of more than one day resets it.
 */
export function getWashStreak(
  history: { isOwn?: boolean; completedAt?: string }[],
  now: Date = new Date(),
): number {
  const dayKeys = new Set<string>();
  for (const item of history) {
    if (!item.isOwn || !item.completedAt) continue;
    const date = new Date(item.completedAt);
    if (!Number.isNaN(date.getTime())) dayKeys.add(localDateKey(date));
  }
  if (dayKeys.size === 0) return 0;

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  let cursor = dayKeys.has(localDateKey(today))
    ? today
    : dayKeys.has(localDateKey(yesterday))
      ? yesterday
      : null;
  if (!cursor) return 0;

  let streak = 0;
  while (dayKeys.has(localDateKey(cursor))) {
    streak += 1;
    cursor = new Date(cursor);
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function getWashLevel(ownWashes: number): WashLevel {
  const safeCount = Math.max(0, Math.floor(ownWashes));
  let tierIndex = 0;
  for (let i = 0; i < TIERS.length; i += 1) {
    if (safeCount >= TIERS[i].min) tierIndex = i;
  }
  const tier = TIERS[tierIndex];
  const nextTarget = tier.nextTarget;
  const span = nextTarget === null ? 1 : Math.max(1, nextTarget - tier.min);
  const progress =
    nextTarget === null ? 1 : Math.max(0, Math.min(1, (safeCount - tier.min) / span));

  return {
    level: tierIndex + 1,
    title: tier.title,
    ownWashes: safeCount,
    min: tier.min,
    nextTarget,
    progress,
    toNext: nextTarget === null ? null : Math.max(0, nextTarget - safeCount),
  };
}
