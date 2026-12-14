/**
 * @fileoverview Favorites view: view, unfavorite, share, and delete cherished memories.
 */

import { el, createIcon } from '../utils/dom.js';
import { formatDate } from '../utils/date.js';
import { getLanguage, t } from '../core/i18n.js';
import { subscribe } from '../core/store.js';
import { navigate, renderCurrentRoute } from '../core/router.js';
import {
  queryMemories,
  toggleFavorite,
  deleteMemory
} from '../services/memory.service.js';
import { getMediaObjectUrl, getMediaRecord } from '../services/media.service.js';
import { openMemoryViewer } from '../components/memory-viewer.js';
import { confirmDialog } from '../components/confirm-dialog.js';
import { showToast } from '../components/toast.js';

/**
 * Shares a memory via Web Share API or clipboard fallback.
 * @param {Record<string, any>} memory
 */
async function shareMemory(memory) {
  const summary = `${memory.title} (${formatDate(memory.date, getLanguage())})${memory.location ? ` — ${memory.location}` : ''}`;

  if (navigator.share) {
    try {
      const media = await getMediaRecord(memory.mediaId);
      const shareData = { title: memory.title, text: summary };
      if (media?.blob instanceof Blob && navigator.canShare) {
        const file = new File([media.blob], 'memory.webp', { type: media.mimeType || 'image/webp' });
        if (navigator.canShare({ files: [file] })) {
          shareData.files = [file];
        }
      }
      await navigator.share(shareData);
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }

  try {
    await navigator.clipboard.writeText(summary);
    showToast({ type: 'info', title: t('toast.shared'), duration: 2400 });
  } catch {
    showToast({ type: 'info', title: memory.title, message: summary, duration: 3500 });
  }
}

/**
 * Renders the Favorites view inside #view-container.
 * @param {{ container: HTMLElement }} ctx
 */
export async function renderFavoritesView({ container }) {
  const countBadge = el('span', { className: 'badge badge-neutral', text: '0' });

  const header = el(
    'div',
    { className: 'view-header-bar' },
    el(
      'div',
      { className: 'view-header-copy' },
      el('h2', { className: 'view-heading', text: t('nav.favorites') }),
      el('p', { className: 'view-subheading', text: t('favorites.subtitle') })
    ),
    countBadge
  );

  const host = el('div');

  const renderFavorites = async () => {
    const list = await queryMemories({ favoriteOnly: true, sort: 'newest' });
    countBadge.textContent =
      list.length === 1
        ? t('gallery.showingCountOne')
        : t('gallery.showingCount', { count: list.length });

    if (list.length === 0) {
      host.replaceChildren(
        el(
          'section',
          { className: 'glass-card empty-state' },
          el('div', { className: 'empty-state-icon' }, createIcon('favorites', 26)),
          el('h3', { className: 'empty-state-title', text: t('view.emptyFavoritesTitle') }),
          el('p', { className: 'empty-state-desc', text: t('view.emptyFavoritesDesc') }),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-primary',
              onClick: () => navigate('gallery')
            },
            createIcon('gallery', 16),
            el('span', { text: t('favorites.browseGallery') })
          )
        )
      );
      return;
    }

    const lang = getLanguage();
    const cards = list.map((mem) => {
      const img = el('img', { alt: mem.title, loading: 'lazy' });
      getMediaObjectUrl(mem.thumbId || mem.mediaId).then((url) => {
        if (url && img.isConnected) img.src = url;
      });

      const mediaBox = el(
        'div',
        {
          className: 'favorite-card-media',
          onClick: () => openMemoryViewer(mem.id)
        },
        img
      );

      const viewBtn = el(
        'button',
        {
          type: 'button',
          className: 'btn btn-secondary',
          onClick: () => openMemoryViewer(mem.id)
        },
        createIcon('eye', 15),
        el('span', { text: t('favorites.view') })
      );

      const unfavBtn = el(
        'button',
        {
          type: 'button',
          className: 'btn btn-secondary btn-favorite-active',
          onClick: async () => {
            await toggleFavorite(mem.id);
            showToast({ type: 'info', title: t('toast.favoriteRemoved'), duration: 2200 });
          }
        },
        createIcon('heart', 15),
        el('span', { text: t('memory.unfavorite') })
      );

      const shareBtn = el(
        'button',
        {
          type: 'button',
          className: 'btn btn-ghost btn-icon',
          title: t('memory.share'),
          'aria-label': `${t('memory.share')}: ${mem.title}`,
          onClick: () => shareMemory(mem)
        },
        createIcon('share', 15)
      );

      const delBtn = el(
        'button',
        {
          type: 'button',
          className: 'btn btn-danger btn-icon',
          title: t('memory.delete'),
          'aria-label': `${t('memory.delete')}: ${mem.title}`,
          onClick: async () => {
            const ok = await confirmDialog({
              title: t('memory.deleteConfirmTitle'),
              message: t('memory.deleteConfirmMsg', { title: mem.title }),
              confirmLabel: t('memory.delete'),
              danger: true
            });
            if (!ok) return;
            await deleteMemory(mem.id);
            showToast({ type: 'success', title: t('toast.memoryDeleted') });
          }
        },
        createIcon('trash', 15)
      );

      return el(
        'article',
        { className: 'glass-card favorite-card' },
        mediaBox,
        el(
          'div',
          { className: 'favorite-card-body' },
          el('h3', { className: 'timeline-title', text: mem.title }),
          el(
            'div',
            { className: 'timeline-meta' },
            el('span', { text: formatDate(mem.date, lang) }),
            el('span', { className: 'badge', text: t(`category.${mem.category}`) }),
            el('span', { className: 'badge badge-neutral', text: t(`mood.${mem.mood}`) })
          ),
          el('div', { className: 'favorite-card-actions' }, viewBtn, unfavBtn, shareBtn, delBtn)
        )
      );
    });

    host.replaceChildren(el('div', { className: 'favorites-grid' }, ...cards));
  };

  container.replaceChildren(el('div', { className: 'view-stack' }, header, host));
  await renderFavorites();

  const unsubMem = subscribe('memories:changed', () => renderFavorites());
  const unsubPrefs = subscribe('preferences', () => renderCurrentRoute());

  return () => {
    unsubMem();
    unsubPrefs();
  };
}
