/**
 * @fileoverview Chronological Timeline view grouped by Year and Month
 * with animated spine line and IntersectionObserver scroll reveal.
 */

import { el, createIcon } from '../utils/dom.js';
import { formatDate, formatMonthYear } from '../utils/date.js';
import { getLanguage, t } from '../core/i18n.js';
import { subscribe } from '../core/store.js';
import { renderCurrentRoute } from '../core/router.js';
import { queryMemories } from '../services/memory.service.js';
import { getMediaObjectUrl } from '../services/media.service.js';
import { openMemoryModal } from '../components/memory-modal.js';
import { openMemoryViewer } from '../components/memory-viewer.js';

/**
 * Groups sorted memories into Year -> Month nested structure.
 * @param {Array<Record<string, any>>} memories
 */
function groupByYearAndMonth(memories) {
  /** @type {Array<{ year: string, total: number, months: Array<{ ym: string, items: any[] }> }>} */
  const years = [];
  const yearMap = new Map();

  for (const mem of memories) {
    const dateStr = mem.date || mem.createdAt?.slice(0, 10) || 'Unknown';
    const year = dateStr.slice(0, 4) || 'Unknown';
    const ym = dateStr.slice(0, 7) || year;

    if (!yearMap.has(year)) {
      const entry = { year, total: 0, months: [], monthMap: new Map() };
      yearMap.set(year, entry);
      years.push(entry);
    }

    const yGroup = yearMap.get(year);
    yGroup.total += 1;

    if (!yGroup.monthMap.has(ym)) {
      const mEntry = { ym, items: [] };
      yGroup.monthMap.set(ym, mEntry);
      yGroup.months.push(mEntry);
    }
    yGroup.monthMap.get(ym).items.push(mem);
  }

  return years;
}

/**
 * Renders the Timeline view inside #view-container.
 * @param {{ container: HTMLElement }} ctx
 */
export async function renderTimelineView({ container }) {
  let sortOrder = 'newest';
  let revealObserver = null;

  const orderSelect = el(
    'select',
    {
      id: 'timeline-order',
      name: 'timelineOrder',
      className: 'select',
      'aria-label': 'Timeline sort order'
    },
    el('option', { value: 'newest', text: t('timeline.orderNewest') }),
    el('option', { value: 'oldest', text: t('timeline.orderOldest') })
  );

  const header = el(
    'div',
    { className: 'view-header-bar' },
    el(
      'div',
      { className: 'view-header-copy' },
      el('h2', { className: 'view-heading', text: t('nav.timeline') }),
      el('p', { className: 'view-subheading', text: t('timeline.subtitle') })
    ),
    el('div', { className: 'toolbar-actions-group' }, orderSelect)
  );

  const bodyHost = el('div', { className: 'view-stack' });

  const renderTimeline = async () => {
    if (revealObserver) {
      revealObserver.disconnect();
      revealObserver = null;
    }

    const memories = await queryMemories({ sort: sortOrder });
    if (memories.length === 0) {
      bodyHost.replaceChildren(
        el(
          'section',
          { className: 'glass-card empty-state' },
          el('div', { className: 'empty-state-icon' }, createIcon('timeline', 26)),
          el('h3', { className: 'empty-state-title', text: t('view.emptyTimelineTitle') }),
          el('p', { className: 'empty-state-desc', text: t('gallery.emptyDesc') }),
          el(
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

    const lang = getLanguage();
    const groups = groupByYearAndMonth(memories);
    const revealNodes = [];

    const sections = groups.map((yg) => {
      const monthBlocks = yg.months.map((mg) => {
        const items = mg.items.map((mem) => {
          const thumbImg = el('img', {
            className: 'timeline-thumb',
            alt: mem.title,
            loading: 'lazy'
          });
          getMediaObjectUrl(mem.thumbId || mem.mediaId).then((url) => {
            if (url && thumbImg.isConnected) thumbImg.src = url;
          });

          const card = el(
            'button',
            {
              type: 'button',
              className: 'glass-card glass-card-interactive timeline-card',
              onClick: () => openMemoryViewer(mem.id)
            },
            thumbImg,
            el(
              'div',
              { className: 'timeline-body' },
              el('h4', { className: 'timeline-title', text: mem.title }),
              mem.description ? el('p', { className: 'timeline-desc', text: mem.description }) : null,
              el(
                'div',
                { className: 'timeline-meta' },
                el('span', { text: formatDate(mem.date, lang) }),
                el('span', { className: 'badge', text: t(`category.${mem.category}`) }),
                el('span', { className: 'badge badge-neutral', text: t(`mood.${mem.mood}`) }),
                mem.location ? el('span', { text: `· ${mem.location}` }) : null
              )
            )
          );

          const itemWrap = el(
            'div',
            { className: 'timeline-item reveal-item' },
            el('span', { className: 'timeline-dot', 'aria-hidden': 'true' }),
            card
          );
          revealNodes.push(itemWrap);
          return itemWrap;
        });

        return el(
          'div',
          { className: 'timeline-month-group' },
          el('h3', { className: 'timeline-month-heading', text: formatMonthYear(mg.ym, lang) }),
          el('div', { className: 'timeline-track' }, el('span', { className: 'timeline-spine', 'aria-hidden': 'true' }), ...items)
        );
      });

      return el(
        'section',
        { className: 'timeline-year-section' },
        el(
          'div',
          { className: 'timeline-year-header' },
          el('h2', { className: 'timeline-year-title', text: yg.year }),
          el('span', {
            className: 'badge badge-neutral',
            text:
              yg.total === 1
                ? t('timeline.memoriesInYearOne')
                : t('timeline.memoriesInYear', { count: yg.total })
          })
        ),
        ...monthBlocks
      );
    });

    bodyHost.replaceChildren(...sections);

    if ('IntersectionObserver' in window) {
      revealObserver = new IntersectionObserver(
        (entries, obs) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-visible');
              obs.unobserve(entry.target);
            }
          }
        },
        { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
      );
      for (const node of revealNodes) {
        revealObserver.observe(node);
      }
    } else {
      for (const node of revealNodes) node.classList.add('is-visible');
    }
  };

  orderSelect.addEventListener('change', () => {
    sortOrder = orderSelect.value;
    renderTimeline();
  });

  container.replaceChildren(el('div', { className: 'view-stack' }, header, bodyHost));
  await renderTimeline();

  const unsubMem = subscribe('memories:changed', () => renderTimeline());
  const unsubPrefs = subscribe('preferences', () => renderCurrentRoute());

  return () => {
    if (revealObserver) revealObserver.disconnect();
    unsubMem();
    unsubPrefs();
  };
}
