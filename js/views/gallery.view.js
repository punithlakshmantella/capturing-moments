/**
 * @fileoverview Gallery view with responsive CSS masonry, lazy loading,
 * search, sort, multi-criteria filters, and multi-select batch download.
 */

import { el, createIcon, debounce } from '../utils/dom.js';
import { t } from '../core/i18n.js';
import { subscribe } from '../core/store.js';
import { renderCurrentRoute } from '../core/router.js';
import {
  CATEGORIES,
  MOODS,
  queryMemories,
  toggleFavorite,
  downloadMultipleMemories
} from '../services/memory.service.js';
import { createPhotoCard } from '../components/photo-card.js';
import { openMemoryModal } from '../components/memory-modal.js';
import { openMemoryViewer } from '../components/memory-viewer.js';
import { showToast } from '../components/toast.js';

const BATCH_SIZE = 48;

/**
 * Renders the Gallery view inside #view-container.
 * @param {{ container: HTMLElement }} ctx
 * @returns {() => void} Cleanup callback
 */
export async function renderGalleryView({ container }) {
  const filters = {
    search: '',
    sort: 'newest',
    category: '',
    mood: '',
    dateFrom: '',
    dateTo: '',
    favoriteOnly: false
  };

  let selectMode = false;
  const selectedIds = new Set();
  let currentList = [];
  let renderedCount = 0;
  let sentinelObserver = null;

  // Toolbar Controls
  const searchInput = el('input', {
    id: 'gallery-search',
    name: 'gallerySearch',
    type: 'search',
    className: 'input',
    placeholder: t('gallery.searchPlaceholder'),
    'aria-label': t('gallery.searchPlaceholder')
  });

  const sortSelect = el(
    'select',
    { id: 'gallery-sort', name: 'gallerySort', className: 'select', 'aria-label': 'Sort memories' },
    el('option', { value: 'newest', text: t('gallery.sortNewest') }),
    el('option', { value: 'oldest', text: t('gallery.sortOldest') }),
    el('option', { value: 'title-asc', text: t('gallery.sortTitleAsc') }),
    el('option', { value: 'title-desc', text: t('gallery.sortTitleDesc') })
  );

  const categorySelect = el(
    'select',
    { id: 'gallery-category', name: 'galleryCategory', className: 'select', 'aria-label': t('memory.fieldCategory') },
    el('option', { value: '', text: t('gallery.allCategories') }),
    ...CATEGORIES.map((c) => el('option', { value: c, text: t(`category.${c}`) }))
  );

  const moodSelect = el(
    'select',
    { id: 'gallery-mood', name: 'galleryMood', className: 'select', 'aria-label': t('memory.fieldMood') },
    el('option', { value: '', text: t('gallery.allMoods') }),
    ...MOODS.map((m) => el('option', { value: m, text: t(`mood.${m}`) }))
  );

  const dateFromInput = el('input', {
    id: 'gallery-date-from',
    name: 'galleryDateFrom',
    type: 'date',
    className: 'input',
    'aria-label': 'From date',
    title: 'From date'
  });

  const dateToInput = el('input', {
    id: 'gallery-date-to',
    name: 'galleryDateTo',
    type: 'date',
    className: 'input',
    'aria-label': 'To date',
    title: 'To date'
  });

  const favFilterBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-secondary',
      'aria-pressed': 'false'
    },
    createIcon('heart', 16),
    el('span', { text: t('gallery.favoritesOnly') })
  );

  const clearBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-ghost'
    },
    createIcon('reset', 16),
    el('span', { text: t('gallery.clearFilters') })
  );

  const countBadge = el('span', { className: 'badge badge-neutral', text: t('gallery.showingCount', { count: 0 }) });

  const selectModeBtn = el('button', {
    type: 'button',
    className: 'btn btn-secondary',
    text: t('gallery.selectMode')
  });

  const selectAllBtn = el('button', {
    type: 'button',
    className: 'btn btn-ghost',
    text: t('gallery.selectAll'),
    hidden: true
  });

  const clearSelectionBtn = el('button', {
    type: 'button',
    className: 'btn btn-ghost',
    text: t('gallery.clearSelection'),
    hidden: true
  });

  const downloadSelectedBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-primary',
      hidden: true
    },
    createIcon('download', 16),
    el('span', { text: t('gallery.downloadSelected', { count: 0 }) })
  );

  const addBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-primary',
      onClick: () => openMemoryModal()
    },
    createIcon('plus', 16),
    el('span', { text: t('memory.addBtn') })
  );

  const toolbar = el(
    'section',
    { className: 'glass-card gallery-toolbar', 'aria-label': 'Gallery filters and actions' },
    el(
      'div',
      { className: 'toolbar-row' },
      el('div', { className: 'toolbar-search' }, searchInput),
      el(
        'div',
        { className: 'toolbar-actions-group' },
        countBadge,
        selectModeBtn,
        selectAllBtn,
        clearSelectionBtn,
        downloadSelectedBtn,
        addBtn
      )
    ),
    el(
      'div',
      { className: 'toolbar-filters' },
      sortSelect,
      categorySelect,
      moodSelect,
      dateFromInput,
      dateToInput,
      favFilterBtn,
      clearBtn
    )
  );

  const gridHost = el('div');
  const sentinel = el('div', { className: 'gallery-sentinel' });

  const syncSelectionBar = () => {
    selectModeBtn.textContent = selectMode ? t('gallery.doneSelect') : t('gallery.selectMode');
    selectModeBtn.classList.toggle('btn-primary', selectMode);
    selectModeBtn.classList.toggle('btn-secondary', !selectMode);

    selectAllBtn.hidden = !selectMode || currentList.length === 0;
    clearSelectionBtn.hidden = !selectMode || selectedIds.size === 0;
    downloadSelectedBtn.hidden = !selectMode || selectedIds.size === 0;

    const dlSpan = downloadSelectedBtn.querySelector('span');
    if (dlSpan) {
      dlSpan.textContent = t('gallery.downloadSelected', { count: selectedIds.size });
    }
  };

  const renderCard = (mem) =>
    createPhotoCard(mem, {
      selectMode,
      selected: selectedIds.has(mem.id),
      onOpen: (item) => openMemoryViewer(item.id),
      onSelectToggle: (item, checked) => {
        if (checked) selectedIds.add(item.id);
        else selectedIds.delete(item.id);
        syncSelectionBar();
        const card = gridHost.querySelector(`[data-memory-id="${item.id}"]`);
        if (card) {
          const replacement = renderCard(item);
          card.replaceWith(replacement);
        }
      },
      onFavoriteToggle: async (item) => {
        const updated = await toggleFavorite(item.id);
        showToast({
          type: 'success',
          title: t(updated.favorite ? 'toast.favoriteAdded' : 'toast.favoriteRemoved'),
          duration: 2200
        });
      }
    });

  const appendNextBatch = (masonryEl) => {
    const slice = currentList.slice(renderedCount, renderedCount + BATCH_SIZE);
    if (slice.length === 0) return;
    const frag = document.createDocumentFragment();
    for (const mem of slice) {
      frag.appendChild(renderCard(mem));
    }
    masonryEl.appendChild(frag);
    renderedCount += slice.length;
  };

  const refreshGrid = async () => {
    if (sentinelObserver) {
      sentinelObserver.disconnect();
      sentinelObserver = null;
    }

    currentList = await queryMemories(filters);
    countBadge.textContent =
      currentList.length === 1
        ? t('gallery.showingCountOne')
        : t('gallery.showingCount', { count: currentList.length });

    // Prune stale selections
    const validIds = new Set(currentList.map((m) => m.id));
    for (const id of Array.from(selectedIds)) {
      if (!validIds.has(id)) selectedIds.delete(id);
    }

    syncSelectionBar();

    if (currentList.length === 0) {
      const hasActiveFilters = Boolean(
        filters.search || filters.category || filters.mood || filters.dateFrom || filters.dateTo || filters.favoriteOnly
      );

      gridHost.replaceChildren(
        el(
          'section',
          { className: 'glass-card empty-state' },
          el('div', { className: 'empty-state-icon' }, createIcon(hasActiveFilters ? 'search' : 'gallery', 26)),
          el('h2', {
            className: 'empty-state-title',
            text: t(hasActiveFilters ? 'gallery.noMatchesTitle' : 'view.emptyMemoriesTitle')
          }),
          el('p', {
            className: 'empty-state-desc',
            text: t(hasActiveFilters ? 'gallery.noMatchesDesc' : 'gallery.emptyDesc')
          }),
          hasActiveFilters
            ? el('button', {
                type: 'button',
                className: 'btn btn-secondary',
                text: t('gallery.clearFilters'),
                onClick: resetAllFilters
              })
            : el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn-primary',
                  onClick: () => openMemoryModal()
                },
                createIcon('plus', 16),
                el('span', { text: t('memory.addBtn') })
              )
        )
      );
      return;
    }

    const masonry = el('div', { className: 'masonry-grid' });
    renderedCount = 0;
    appendNextBatch(masonry);
    gridHost.replaceChildren(masonry);

    if (renderedCount < currentList.length && 'IntersectionObserver' in window) {
      sentinelObserver = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          appendNextBatch(masonry);
          if (renderedCount >= currentList.length && sentinelObserver) {
            sentinelObserver.disconnect();
          }
        }
      });
      sentinelObserver.observe(sentinel);
    }
  };

  function resetAllFilters() {
    filters.search = '';
    filters.sort = 'newest';
    filters.category = '';
    filters.mood = '';
    filters.dateFrom = '';
    filters.dateTo = '';
    filters.favoriteOnly = false;

    searchInput.value = '';
    sortSelect.value = 'newest';
    categorySelect.value = '';
    moodSelect.value = '';
    dateFromInput.value = '';
    dateToInput.value = '';
    favFilterBtn.setAttribute('aria-pressed', 'false');
    favFilterBtn.classList.remove('btn-favorite-active');
    refreshGrid();
  }

  // Event Bindings
  searchInput.addEventListener(
    'input',
    debounce(() => {
      filters.search = searchInput.value;
      refreshGrid();
    }, 200)
  );

  sortSelect.addEventListener('change', () => {
    filters.sort = /** @type {any} */ (sortSelect.value);
    refreshGrid();
  });

  categorySelect.addEventListener('change', () => {
    filters.category = categorySelect.value;
    refreshGrid();
  });

  moodSelect.addEventListener('change', () => {
    filters.mood = moodSelect.value;
    refreshGrid();
  });

  dateFromInput.addEventListener('change', () => {
    filters.dateFrom = dateFromInput.value;
    refreshGrid();
  });

  dateToInput.addEventListener('change', () => {
    filters.dateTo = dateToInput.value;
    refreshGrid();
  });

  favFilterBtn.addEventListener('click', () => {
    filters.favoriteOnly = !filters.favoriteOnly;
    favFilterBtn.setAttribute('aria-pressed', String(filters.favoriteOnly));
    favFilterBtn.classList.toggle('btn-favorite-active', filters.favoriteOnly);
    refreshGrid();
  });

  clearBtn.addEventListener('click', resetAllFilters);

  selectModeBtn.addEventListener('click', () => {
    selectMode = !selectMode;
    if (!selectMode) selectedIds.clear();
    refreshGrid();
  });

  selectAllBtn.addEventListener('click', () => {
    for (const item of currentList) selectedIds.add(item.id);
    refreshGrid();
  });

  clearSelectionBtn.addEventListener('click', () => {
    selectedIds.clear();
    refreshGrid();
  });

  downloadSelectedBtn.addEventListener('click', async () => {
    const selected = currentList.filter((m) => selectedIds.has(m.id));
    if (selected.length === 0) return;
    downloadSelectedBtn.disabled = true;
    try {
      const count = await downloadMultipleMemories(selected);
      showToast({
        type: 'success',
        title: t('toast.batchDownloaded', { count })
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Download Failed',
        message: err instanceof Error ? err.message : 'Unable to download selection.'
      });
    } finally {
      downloadSelectedBtn.disabled = false;
    }
  });

  container.replaceChildren(el('div', { className: 'view-stack' }, toolbar, gridHost, sentinel));
  await refreshGrid();

  const unsubMem = subscribe('memories:changed', () => refreshGrid());
  const unsubPrefs = subscribe('preferences', () => renderCurrentRoute());

  return () => {
    if (sentinelObserver) sentinelObserver.disconnect();
    unsubMem();
    unsubPrefs();
  };
}
