/**
 * @fileoverview Instant Search view across memories (title, description, category,
 * location, tags, mood, date) and diary entries.
 */

import { el, createIcon, debounce } from '../utils/dom.js';
import { formatDate } from '../utils/date.js';
import { renderSanitizedRichHtml } from '../utils/sanitize.js';
import { getLanguage, t } from '../core/i18n.js';
import { subscribe } from '../core/store.js';
import { navigate, renderCurrentRoute } from '../core/router.js';
import { queryMemories, toggleFavorite } from '../services/memory.service.js';
import { queryDiaryEntries } from '../services/diary.service.js';
import { createPhotoCard } from '../components/photo-card.js';
import { openMemoryViewer } from '../components/memory-viewer.js';
import { showToast } from '../components/toast.js';

/**
 * Renders the instant Search view inside #view-container.
 * @param {{ container: HTMLElement }} ctx
 */
export async function renderSearchView({ container }) {
  let query = '';
  let scope = 'all'; // 'all' | 'memories' | 'diary'

  const searchInput = el('input', {
    id: 'global-search-input',
    name: 'globalSearch',
    type: 'search',
    className: 'input',
    placeholder: t('search.placeholder'),
    'aria-label': t('search.placeholder')
  });

  const summaryBadge = el('span', { className: 'badge badge-neutral', hidden: true });

  const scopeButtons = ['all', 'memories', 'diary'].map((s) =>
    el('button', {
      type: 'button',
      className: `btn ${s === scope ? 'btn-primary' : 'btn-secondary'}`,
      dataset: { scope: s },
      text: t(`search.scope${s[0].toUpperCase()}${s.slice(1)}`),
      onClick: () => {
        scope = s;
        for (const btn of scopeButtons) {
          const active = btn.dataset.scope === scope;
          btn.classList.toggle('btn-primary', active);
          btn.classList.toggle('btn-secondary', !active);
        }
        runSearch();
      }
    })
  );

  const searchBox = el(
    'section',
    { className: 'glass-card search-hero-box' },
    searchInput,
    el(
      'div',
      { className: 'view-header-bar' },
      el('div', { className: 'search-scope-pills' }, ...scopeButtons),
      summaryBadge
    )
  );

  const resultsHost = el('div', { className: 'view-stack' });

  const runSearch = async () => {
    const trimmed = query.trim();
    if (!trimmed) {
      summaryBadge.hidden = true;
      resultsHost.replaceChildren(
        el(
          'section',
          { className: 'glass-card empty-state' },
          el('div', { className: 'empty-state-icon' }, createIcon('search', 26)),
          el('h3', { className: 'empty-state-title', text: t('search.promptTitle') }),
          el('p', { className: 'empty-state-desc', text: t('search.promptDesc') })
        )
      );
      return;
    }

    const [memMatches, diaryMatches] = await Promise.all([
      scope === 'diary' ? Promise.resolve([]) : queryMemories({ search: trimmed }),
      scope === 'memories' ? Promise.resolve([]) : queryDiaryEntries({ search: trimmed })
    ]);

    summaryBadge.hidden = false;
    const memoriesLabel =
      memMatches.length === 1
        ? t('search.memOne')
        : t('search.memMany', { count: memMatches.length });
    const diaryLabel =
      diaryMatches.length === 1
        ? t('search.diaryOne')
        : t('search.diaryMany', { count: diaryMatches.length });
    summaryBadge.textContent = t('search.resultsSummary', {
      memoriesLabel,
      diaryLabel
    });

    if (memMatches.length === 0 && diaryMatches.length === 0) {
      resultsHost.replaceChildren(
        el(
          'section',
          { className: 'glass-card empty-state' },
          el('div', { className: 'empty-state-icon' }, createIcon('search', 26)),
          el('h3', { className: 'empty-state-title', text: t('search.noResultsTitle', { query: trimmed }) }),
          el('p', { className: 'empty-state-desc', text: t('search.noResultsDesc') })
        )
      );
      return;
    }

    const blocks = [];

    if (memMatches.length > 0) {
      blocks.push(
        el(
          'section',
          { className: 'view-stack' },
          el('h3', { className: 'timeline-month-heading', text: `${t('nav.gallery')} (${memMatches.length})` }),
          el(
            'div',
            { className: 'masonry-grid' },
            ...memMatches.map((mem) =>
              createPhotoCard(mem, {
                onOpen: (item) => openMemoryViewer(item.id),
                onFavoriteToggle: async (item) => {
                  const updated = await toggleFavorite(item.id);
                  showToast({
                    type: 'success',
                    title: t(updated.favorite ? 'toast.favoriteAdded' : 'toast.favoriteRemoved'),
                    duration: 2200
                  });
                }
              })
            )
          )
        )
      );
    }

    if (diaryMatches.length > 0) {
      const lang = getLanguage();
      blocks.push(
        el(
          'section',
          { className: 'view-stack' },
          el('h3', { className: 'timeline-month-heading', text: `${t('nav.diary')} (${diaryMatches.length})` }),
          el(
            'div',
            { className: 'diary-grid' },
            ...diaryMatches.map((entry) => {
              const preview = el('div', { className: 'diary-card-preview' });
              renderSanitizedRichHtml(preview, entry.contentSanitized);
              return el(
                'article',
                { className: 'glass-card diary-card' },
                el(
                  'div',
                  { className: 'diary-card-header' },
                  el('span', { className: 'diary-card-emoji', text: entry.emoji }),
                  el(
                    'div',
                    { className: 'timeline-body' },
                    el('h4', { className: 'diary-card-title', text: entry.title }),
                    el(
                      'div',
                      { className: 'timeline-meta' },
                      el('span', { text: formatDate(entry.date, lang) }),
                      el('span', { className: 'badge badge-neutral', text: t(`mood.${entry.mood}`) })
                    )
                  )
                ),
                preview,
                el(
                  'div',
                  { className: 'diary-card-footer' },
                  el('span', { className: 'stat-note', text: t('diary.charCounter', { count: entry.charCount }) }),
                  el('button', {
                    type: 'button',
                    className: 'btn btn-secondary',
                    text: t('nav.diary'),
                    onClick: () => navigate('diary')
                  })
                )
              );
            })
          )
        )
      );
    }

    resultsHost.replaceChildren(...blocks);
  };

  searchInput.addEventListener(
    'input',
    debounce(() => {
      query = searchInput.value;
      runSearch();
    }, 180)
  );

  container.replaceChildren(el('div', { className: 'view-stack' }, searchBox, resultsHost));
  await runSearch();
  searchInput.focus();

  const unsubMem = subscribe('memories:changed', () => runSearch());
  const unsubDiary = subscribe('diary:changed', () => runSearch());
  const unsubPrefs = subscribe('preferences', () => renderCurrentRoute());

  return () => {
    unsubMem();
    unsubDiary();
    unsubPrefs();
  };
}
