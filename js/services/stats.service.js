/**
 * @fileoverview Statistics and dashboard aggregation service.
 * Computes live metrics and chart series from stored memories and diary entries.
 */

import { CATEGORIES, MOODS, queryMemories } from './memory.service.js';
import { queryDiaryEntries } from './diary.service.js';
import { formatMonthYear } from '../utils/date.js';

/**
 * Computes complete dashboard and statistics metrics for the active user.
 * @param {'en'|'hi'} [lang='en']
 */
export async function getJournalAnalytics(lang = 'en') {
  const [memories, diary] = await Promise.all([
    queryMemories({ sort: 'newest' }),
    queryDiaryEntries()
  ]);

  const totalMemories = memories.length;
  const totalFavorites = memories.filter((m) => Boolean(m.favorite)).length;
  const totalDiary = diary.length;

  const activeCategorySet = new Set(memories.map((m) => m.category).filter(Boolean));
  const activeCategoriesCount = activeCategorySet.size;

  // Recent memories (by memory date) and latest uploads (by createdAt)
  const recentMemories = memories.slice(0, 6);
  const latestUploads = [...memories]
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .slice(0, 6);

  // Category distribution
  const categoryMap = new Map(CATEGORIES.map((c) => [c, 0]));
  for (const mem of memories) {
    if (categoryMap.has(mem.category)) {
      categoryMap.set(mem.category, categoryMap.get(mem.category) + 1);
    }
  }

  // Mood distribution across memories and diary entries
  const moodMap = new Map(MOODS.map((m) => [m, 0]));
  for (const mem of memories) {
    if (moodMap.has(mem.mood)) {
      moodMap.set(mem.mood, moodMap.get(mem.mood) + 1);
    }
  }
  for (const entry of diary) {
    if (moodMap.has(entry.mood)) {
      moodMap.set(entry.mood, moodMap.get(entry.mood) + 1);
    }
  }

  // Monthly uploads & diary activity
  const monthBuckets = new Map();
  const ensureMonth = (ym) => {
    if (!ym || ym.length < 7) return null;
    if (!monthBuckets.has(ym)) {
      monthBuckets.set(ym, { ym, memories: 0, diary: 0 });
    }
    return monthBuckets.get(ym);
  };

  for (const mem of memories) {
    const ym = (mem.date || mem.createdAt || '').slice(0, 7);
    const bucket = ensureMonth(ym);
    if (bucket) bucket.memories += 1;
  }

  for (const entry of diary) {
    const ym = (entry.date || entry.createdAt || '').slice(0, 7);
    const bucket = ensureMonth(ym);
    if (bucket) bucket.diary += 1;
  }

  const sortedMonths = Array.from(monthBuckets.values()).sort((a, b) => a.ym.localeCompare(b.ym));

  let mostActiveMonth = null;
  for (const bucket of sortedMonths) {
    const combined = bucket.memories + bucket.diary;
    if (!mostActiveMonth || combined > mostActiveMonth.count) {
      mostActiveMonth = {
        ym: bucket.ym,
        label: formatMonthYear(bucket.ym, lang),
        count: combined
      };
    }
  }

  let runningTotal = 0;
  const timelineSeries = sortedMonths.map((bucket) => {
    runningTotal += bucket.memories + bucket.diary;
    return {
      ym: bucket.ym,
      label: formatMonthYear(bucket.ym, lang),
      memories: bucket.memories,
      diary: bucket.diary,
      cumulative: runningTotal
    };
  });

  return {
    totals: {
      memories: totalMemories,
      favorites: totalFavorites,
      diary: totalDiary,
      categories: activeCategoriesCount
    },
    recentMemories,
    latestUploads,
    categoryCounts: CATEGORIES.map((key) => ({ key, count: categoryMap.get(key) || 0 })),
    moodCounts: MOODS.map((key) => ({ key, count: moodMap.get(key) || 0 })),
    monthlySeries: timelineSeries,
    mostActiveMonth
  };
}
