/**
 * @fileoverview Statistics view powered by local offline Chart.js.
 * Visualizes totals, most active month, monthly uploads, categories, moods, and timeline activity.
 */

import { el, createIcon } from '../utils/dom.js';
import { getLanguage, t } from '../core/i18n.js';
import { subscribe } from '../core/store.js';
import { navigate, renderCurrentRoute } from '../core/router.js';
import { getJournalAnalytics } from '../services/stats.service.js';

const CHART_PALETTE = [
  '#6C63FF',
  '#8B5CF6',
  '#38BDF8',
  '#22C55E',
  '#F59E0B',
  '#EC4899',
  '#10B981',
  '#A855F7'
];

/**
 * Reads active theme colors from CSS custom properties for Chart.js styling.
 */
function readChartTheme() {
  const styles = getComputedStyle(document.documentElement);
  return {
    textPrimary: styles.getPropertyValue('--text-primary').trim() || '#F9FAFB',
    textSecondary: styles.getPropertyValue('--text-secondary').trim() || '#C5CBD8',
    gridColor: styles.getPropertyValue('--border-subtle').trim() || 'rgba(255,255,255,0.1)',
    accentPrimary: styles.getPropertyValue('--accent-primary').trim() || '#6C63FF',
    accentSecondary: styles.getPropertyValue('--accent-secondary').trim() || '#8B5CF6'
  };
}

/**
 * Renders the Statistics view inside #view-container.
 * @param {{ container: HTMLElement }} ctx
 */
export async function renderStatisticsView({ container }) {
  /** @type {Array<{ destroy: () => void }>} */
  let chartInstances = [];

  const destroyCharts = () => {
    for (const chart of chartInstances) {
      try {
        chart.destroy();
      } catch {
        // Ignore cleanup errors
      }
    }
    chartInstances = [];
  };

  const render = async () => {
    destroyCharts();

    const lang = getLanguage();
    const analytics = await getJournalAnalytics(lang);
    const { totals, mostActiveMonth, monthlySeries, categoryCounts, moodCounts } = analytics;

    const header = el(
      'div',
      { className: 'view-header-bar' },
      el(
        'div',
        { className: 'view-header-copy' },
        el('h2', { className: 'view-heading', text: t('nav.statistics') }),
        el('p', { className: 'view-subheading', text: t('stats.subtitle') })
      )
    );

    const kpiGrid = el(
      'section',
      { className: 'stats-grid' },
      el(
        'article',
        { className: 'glass-card stat-card' },
        el('span', { className: 'stat-label', text: t('stats.totalMemories') }),
        el('span', { className: 'stat-value', text: String(totals.memories) })
      ),
      el(
        'article',
        { className: 'glass-card stat-card' },
        el('span', { className: 'stat-label', text: t('stats.totalFavorites') }),
        el('span', { className: 'stat-value', text: String(totals.favorites) })
      ),
      el(
        'article',
        { className: 'glass-card stat-card' },
        el('span', { className: 'stat-label', text: t('stats.totalDiary') }),
        el('span', { className: 'stat-value', text: String(totals.diary) })
      ),
      el(
        'article',
        { className: 'glass-card stat-card' },
        el('span', { className: 'stat-label', text: t('stats.mostActiveMonth') }),
        el('span', {
          className: 'stat-value',
          style: { fontSize: '1.25rem' },
          text: mostActiveMonth ? mostActiveMonth.label : t('stats.noActivityYet')
        }),
        mostActiveMonth
          ? el('span', {
              className: 'stat-note',
              text: t('stats.entriesCount', { count: mostActiveMonth.count })
            })
          : null
      )
    );

    if (totals.memories === 0 && totals.diary === 0) {
      const empty = el(
        'section',
        { className: 'glass-card empty-state' },
        el('div', { className: 'empty-state-icon' }, createIcon('statistics', 26)),
        el('h3', { className: 'empty-state-title', text: t('view.emptyStatsTitle') }),
        el('p', { className: 'empty-state-desc', text: t('gallery.emptyDesc') }),
        el('button', {
          type: 'button',
          className: 'btn btn-primary',
          text: t('nav.gallery'),
          onClick: () => navigate('gallery')
        })
      );
      container.replaceChildren(el('div', { className: 'view-stack' }, header, kpiGrid, empty));
      return;
    }

    const monthlyCanvas = el('canvas', { id: 'chart-monthly', 'aria-label': t('stats.chartMonthly') });
    const categoryCanvas = el('canvas', { id: 'chart-categories', 'aria-label': t('stats.chartCategories') });
    const moodCanvas = el('canvas', { id: 'chart-moods', 'aria-label': t('stats.chartMoods') });
    const timelineCanvas = el('canvas', { id: 'chart-timeline', 'aria-label': t('stats.chartTimeline') });

    const chartsGrid = el(
      'section',
      { className: 'charts-grid' },
      el(
        'article',
        { className: 'glass-card chart-card' },
        el('h3', { className: 'section-title', text: t('stats.chartMonthly') }),
        el('div', { className: 'chart-canvas-wrap' }, monthlyCanvas)
      ),
      el(
        'article',
        { className: 'glass-card chart-card' },
        el('h3', { className: 'section-title', text: t('stats.chartCategories') }),
        el('div', { className: 'chart-canvas-wrap' }, categoryCanvas)
      ),
      el(
        'article',
        { className: 'glass-card chart-card' },
        el('h3', { className: 'section-title', text: t('stats.chartMoods') }),
        el('div', { className: 'chart-canvas-wrap' }, moodCanvas)
      ),
      el(
        'article',
        { className: 'glass-card chart-card' },
        el('h3', { className: 'section-title', text: t('stats.chartTimeline') }),
        el('div', { className: 'chart-canvas-wrap' }, timelineCanvas)
      )
    );

    container.replaceChildren(el('div', { className: 'view-stack' }, header, kpiGrid, chartsGrid));

    const ChartLib = window.Chart;
    if (!ChartLib) return;

    const palette = readChartTheme();
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const animConfig = reduceMotion ? false : { duration: 450 };

    const commonScales = {
      x: {
        ticks: { color: palette.textSecondary },
        grid: { color: palette.gridColor }
      },
      y: {
        beginAtZero: true,
        ticks: { color: palette.textSecondary, precision: 0 },
        grid: { color: palette.gridColor }
      }
    };

    // 1. Monthly Uploads & Diary Activity
    chartInstances.push(
      new ChartLib(monthlyCanvas, {
        type: 'bar',
        data: {
          labels: monthlySeries.map((m) => m.label),
          datasets: [
            {
              label: t('stats.datasetMemories'),
              data: monthlySeries.map((m) => m.memories),
              backgroundColor: palette.accentPrimary,
              borderRadius: 6
            },
            {
              label: t('stats.datasetDiary'),
              data: monthlySeries.map((m) => m.diary),
              backgroundColor: palette.accentSecondary,
              borderRadius: 6
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: animConfig,
          plugins: {
            legend: { labels: { color: palette.textPrimary } }
          },
          scales: commonScales
        }
      })
    );

    // 2. Categories Breakdown
    const activeCats = categoryCounts.filter((c) => c.count > 0);
    const catList = activeCats.length > 0 ? activeCats : categoryCounts;
    chartInstances.push(
      new ChartLib(categoryCanvas, {
        type: 'bar',
        data: {
          labels: catList.map((c) => t(`category.${c.key}`)),
          datasets: [
            {
              label: t('stats.datasetMemories'),
              data: catList.map((c) => c.count),
              backgroundColor: catList.map((_, i) => CHART_PALETTE[i % CHART_PALETTE.length]),
              borderRadius: 6
            }
          ]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          animation: animConfig,
          plugins: {
            legend: { display: false }
          },
          scales: {
            x: { beginAtZero: true, ticks: { color: palette.textSecondary, precision: 0 }, grid: { color: palette.gridColor } },
            y: { ticks: { color: palette.textSecondary }, grid: { color: palette.gridColor } }
          }
        }
      })
    );

    // 3. Mood Distribution
    const activeMoods = moodCounts.filter((m) => m.count > 0);
    const moodList = activeMoods.length > 0 ? activeMoods : moodCounts;
    chartInstances.push(
      new ChartLib(moodCanvas, {
        type: 'doughnut',
        data: {
          labels: moodList.map((m) => t(`mood.${m.key}`)),
          datasets: [
            {
              data: moodList.map((m) => m.count),
              backgroundColor: moodList.map((_, i) => CHART_PALETTE[i % CHART_PALETTE.length]),
              borderWidth: 1,
              borderColor: palette.gridColor
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: animConfig,
          plugins: {
            legend: { position: 'bottom', labels: { color: palette.textPrimary } }
          }
        }
      })
    );

    // 4. Cumulative Timeline Activity
    chartInstances.push(
      new ChartLib(timelineCanvas, {
        type: 'line',
        data: {
          labels: monthlySeries.map((m) => m.label),
          datasets: [
            {
              label: t('stats.datasetCumulative'),
              data: monthlySeries.map((m) => m.cumulative),
              borderColor: palette.accentPrimary,
              backgroundColor: 'rgba(108, 99, 255, 0.20)',
              fill: true,
              tension: 0.32,
              pointRadius: 4
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: animConfig,
          plugins: {
            legend: { labels: { color: palette.textPrimary } }
          },
          scales: commonScales
        }
      })
    );
  };

  await render();

  const unsubMem = subscribe('memories:changed', () => render());
  const unsubDiary = subscribe('diary:changed', () => render());
  const unsubPrefs = subscribe('preferences', () => renderCurrentRoute());

  return () => {
    destroyCharts();
    unsubMem();
    unsubDiary();
    unsubPrefs();
  };
}
