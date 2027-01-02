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
