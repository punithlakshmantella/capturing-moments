/**
 * @fileoverview Dashboard view: personalized welcome, live counts,
 * quick actions, recent memories, and latest uploads.
 */

import { el, createIcon } from '../utils/dom.js';
import { formatDate, formatBytes } from '../utils/date.js';
import { getLanguage, t } from '../core/i18n.js';
import { getState, subscribe } from '../core/store.js';
import { navigate, renderCurrentRoute } from '../core/router.js';
import { getJournalAnalytics } from '../services/stats.service.js';
import { getStorageDiagnostics } from '../services/system.service.js';
import { getBackupReminderStatus } from '../services/settings.service.js';
import { getMediaObjectUrl } from '../services/media.service.js';
import { openMemoryModal } from '../components/memory-modal.js';
import { openMemoryViewer } from '../components/memory-viewer.js';

/**
 * Renders the Dashboard view inside #view-container.
 * @param {{ container: HTMLElement }} ctx
 */
export async function renderDashboardView({ container }) {
  const render = async () => {
    const lang = getLanguage();
    const [{ totals, recentMemories, latestUploads }, storage] = await Promise.all([
      getJournalAnalytics(lang),
      getStorageDiagnostics()
    ]);

    const currentUser = getState().currentUser;
    const greeting = currentUser?.name
      ? t('dashboard.welcomeUser', { name: currentUser.name })
      : t('dashboard.welcomeTitle');

    const storageBadgeText = storage.supported
      ? `${formatBytes(storage.usage)} / ${formatBytes(storage.quota)}`
      : t('common.offlineFirst');

    const hero = el(
      'section',
      { className: 'hero-banner' },
      el(
        'div',
        { className: 'hero-banner-content' },
        el(
          'div',
          null,
          el('span', { className: 'badge badge-success', text: `${t('common.offlineFirst')} · ${storageBadgeText}` }),
          el('h2', { className: 'hero-title', text: greeting }),
          el('p', { className: 'hero-subtitle', text: t('dashboard.welcomeSub') })
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-primary',
            onClick: () => openMemoryModal()
          },
          createIcon('plus', 17),
          el('span', { text: t('dashboard.actionAdd') })
        )
      )
    );

    // Quick Actions
    const quickActions = el(
      'section',
      { className: 'view-stack' },
      el('h3', { className: 'section-title', text: t('dashboard.quickActions') }),
      el(
        'div',
        { className: 'quick-actions-grid' },
        ...[
          { id: 'qa-add', icon: 'plus', label: t('dashboard.actionAdd'), onClick: () => openMemoryModal() },
          { id: 'qa-diary', icon: 'diary', label: t('dashboard.actionDiary'), onClick: () => navigate('diary') },
          { id: 'qa-timeline', icon: 'timeline', label: t('dashboard.actionTimeline'), onClick: () => navigate('timeline') },
          { id: 'qa-favorites', icon: 'favorites', label: t('dashboard.actionFavorites'), onClick: () => navigate('favorites') }
        ].map((action) =>
          el(
            'button',
            {
              type: 'button',
              id: action.id,
              className: 'quick-action-btn',
              onClick: action.onClick
            },
            el('span', { className: 'quick-action-icon' }, createIcon(action.icon, 18)),
            el('span', { text: action.label })
          )
        )
      )
    );

    // Live Counts
    const countCards = el(
      'section',
      { className: 'stats-grid', 'aria-label': 'Journal counts' },
      ...[
        { label: t('dashboard.countMemories'), value: totals.memories, route: 'gallery' },
        { label: t('dashboard.countFavorites'), value: totals.favorites, route: 'favorites' },
        { label: t('dashboard.countDiary'), value: totals.diary, route: 'diary' },
        { label: t('dashboard.countCategories'), value: totals.categories, route: 'statistics' }
      ].map((item) =>
        el(
          'button',
          {
            type: 'button',
            className: 'glass-card glass-card-interactive stat-card',
            style: { textAlign: 'left' },
            onClick: () => navigate(item.route)
          },
          el('span', { className: 'stat-label', text: item.label }),
          el('span', { className: 'stat-value', text: String(item.value) })
        )
      )
    );

    // Recent Memories Panel
    const recentBody =
      recentMemories.length === 0
        ? el('p', { className: 'empty-state-desc', text: t('dashboard.noMemoriesYet') })
        : el(
            'div',
            { className: 'recent-grid' },
            ...recentMemories.map((mem) => {
              const img = el('img', { alt: mem.title, loading: 'lazy' });
              getMediaObjectUrl(mem.thumbId || mem.mediaId).then((url) => {
                if (url && img.isConnected) img.src = url;
              });
              return el(
                'button',
                {
                  type: 'button',
                  className: 'recent-tile',
                  onClick: () => openMemoryViewer(mem.id)
                },
                img,
                el(
                  'div',
                  { className: 'recent-tile-caption' },
                  el('div', { className: 'recent-tile-title', text: mem.title }),
                  el('div', { className: 'recent-tile-date', text: formatDate(mem.date, lang) })
                )
              );
            })
          );

    const recentPanel = el(
      'section',
      { className: 'glass-card view-stack' },
      el(
        'div',
        { className: 'section-header-row' },
        el('h3', { className: 'section-title', text: t('dashboard.recentMemories') }),
        el('button', {
          type: 'button',
          className: 'btn btn-ghost',
          text: t('dashboard.viewAll'),
          onClick: () => navigate('gallery')
        })
      ),
      recentBody
    );

    // Latest Uploads Panel
    const uploadsBody =
      latestUploads.length === 0
        ? el('p', { className: 'empty-state-desc', text: t('dashboard.noMemoriesYet') })
        : el(
            'div',
            { className: 'uploads-list' },
            ...latestUploads.map((mem) => {
              const thumb = el('img', { className: 'upload-row-thumb', alt: mem.title, loading: 'lazy' });
              getMediaObjectUrl(mem.thumbId || mem.mediaId).then((url) => {
                if (url && thumb.isConnected) thumb.src = url;
              });
              return el(
                'button',
                {
                  type: 'button',
                  className: 'upload-row',
                  onClick: () => openMemoryViewer(mem.id)
                },
                thumb,
                el(
                  'div',
                  { className: 'upload-row-info' },
                  el('div', { className: 'upload-row-title', text: mem.title }),
                  el('div', {
                    className: 'upload-row-sub',
                    text: `${formatDate(mem.date, lang)} · ${t(`category.${mem.category}`)} · ${t(`mood.${mem.mood}`)}`
                  })
                )
              );
            })
          );

    const uploadsPanel = el(
      'section',
      { className: 'glass-card view-stack' },
      el(
        'div',
        { className: 'section-header-row' },
        el('h3', { className: 'section-title', text: t('dashboard.latestUploads') }),
        el('button', {
          type: 'button',
          className: 'btn btn-ghost',
          text: t('nav.timeline'),
          onClick: () => navigate('timeline')
        })
      ),
      uploadsBody
    );

    const lowerGrid = el('div', { className: 'two-col-grid' }, recentPanel, uploadsPanel);
    const reminder = getBackupReminderStatus(totals.memories + totals.diary);
    const reminderBanner = reminder.due
      ? el(
          'div',
          { className: 'notice-banner', role: 'status' },
          el('span', { style: { flex: '1' }, text: t('settings.backupDueNotice') }),
          el('button', {
            type: 'button',
            className: 'btn btn-secondary',
            text: t('nav.settings'),
            onClick: () => navigate('settings')
          })
        )
      : null;

    container.replaceChildren(el('div', { className: 'view-stack' }, hero, reminderBanner, countCards, quickActions, lowerGrid));
  };

  await render();

  const unsubMem = subscribe('memories:changed', () => render());
  const unsubDiary = subscribe('diary:changed', () => render());
  const unsubPrefs = subscribe('preferences', () => renderCurrentRoute());

  return () => {
    unsubMem();
    unsubDiary();
    unsubPrefs();
  };
}
