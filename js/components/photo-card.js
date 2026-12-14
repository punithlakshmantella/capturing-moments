/**
 * @fileoverview Reusable lazy-loaded photo card with favorite pulse and multi-select support.
 */

import { el, createIcon } from '../utils/dom.js';
import { formatDate } from '../utils/date.js';
import { getLanguage, t } from '../core/i18n.js';
import { getMediaObjectUrl } from '../services/media.service.js';

/** @type {IntersectionObserver | null} */
let sharedObserver = null;

function getLazyObserver() {
  if (sharedObserver) return sharedObserver;

  sharedObserver = new IntersectionObserver(
    (entries, observer) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const img = /** @type {HTMLImageElement} */ (entry.target);
        const mediaId = img.dataset.mediaId;
        observer.unobserve(img);
        if (!mediaId) continue;

        getMediaObjectUrl(mediaId).then((url) => {
          if (url && img.isConnected) {
            img.src = url;
            img.addEventListener('load', () => img.classList.add('is-loaded'), { once: true });
          }
        });
      }
    },
    { rootMargin: '220px 0px' }
  );

  return sharedObserver;
}

/**
 * Creates a memory photo card element.
 * @param {Record<string, any>} memory
 * @param {Object} options
 * @param {boolean} [options.selectMode=false]
 * @param {boolean} [options.selected=false]
 * @param {(memory: Record<string, any>) => void} options.onOpen
 * @param {(memory: Record<string, any>, cardBtn: HTMLButtonElement) => void} options.onFavoriteToggle
 * @param {(memory: Record<string, any>, checked: boolean) => void} [options.onSelectToggle]
 * @returns {HTMLElement}
 */
export function createPhotoCard(
  memory,
  { selectMode = false, selected = false, onOpen, onFavoriteToggle, onSelectToggle }
) {
  const aspect =
    memory.width && memory.height
      ? `${memory.width} / ${memory.height}`
      : '4 / 3';

  const img = el('img', {
    className: 'photo-card-img',
    alt: memory.title,
    loading: 'lazy',
    dataset: { mediaId: memory.thumbId || memory.mediaId }
  });

  if ('IntersectionObserver' in window) {
    getLazyObserver().observe(img);
  } else {
    getMediaObjectUrl(memory.thumbId || memory.mediaId).then((url) => {
      if (url) {
        img.src = url;
        img.classList.add('is-loaded');
      }
    });
  }

  const favBtn = el(
    'button',
    {
      type: 'button',
      className: `photo-card-fav-btn ${memory.favorite ? 'is-favorited' : ''}`.trim(),
      'aria-label': memory.favorite ? t('memory.unfavorite') : t('memory.favorite'),
      'aria-pressed': String(Boolean(memory.favorite)),
      onClick: (e) => {
        e.stopPropagation();
        favBtn.classList.remove('anim-like-pulse');
        void favBtn.offsetWidth;
        favBtn.classList.add('anim-like-pulse');
        onFavoriteToggle(memory, favBtn);
      }
    },
    createIcon('heart', 16)
  );

  const selectBadge = selectMode
    ? el(
        'span',
        {
          className: 'photo-card-select-badge',
          'aria-hidden': 'true'
        },
        selected ? createIcon('check', 15) : null
      )
    : null;

  const trigger = el(
    'button',
    {
      type: 'button',
      className: 'photo-card-trigger',
      'aria-label': selectMode ? `${t('gallery.selectMode')}: ${memory.title}` : memory.title,
      onClick: () => {
        if (selectMode && typeof onSelectToggle === 'function') {
          onSelectToggle(memory, !selected);
        } else {
          onOpen(memory);
        }
      }
    },
    el(
      'div',
      {
        className: 'photo-card-media',
        style: { aspectRatio: aspect }
      },
      img
    ),
    el(
      'div',
      { className: 'photo-card-overlay' },
      el('div', { className: 'photo-card-title', text: memory.title }),
      el(
        'div',
        { className: 'photo-card-meta' },
        el('span', { text: formatDate(memory.date, getLanguage()) }),
        el('span', { text: t(`category.${memory.category}`) })
      )
    )
  );

  return el(
    'article',
    {
      className: `photo-card ${selected ? 'is-selected' : ''}`.trim(),
      dataset: { memoryId: memory.id }
    },
    selectBadge,
    selectMode ? null : favBtn,
    trigger
  );
}
