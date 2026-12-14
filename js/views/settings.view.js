/**
 * @fileoverview Settings view: theme, accent color, grid size, EN/HI language,
 * auto-backup reminder, JSON export/import, clear data, and full app reset.
 */

import { el, createIcon } from '../utils/dom.js';
import { formatDate } from '../utils/date.js';
import { getLanguage, setLanguage, t } from '../core/i18n.js';
import {
  THEMES,
  ACCENTS,
  GRID_SIZES,
  setTheme,
  setAccent,
  setGridSize
} from '../core/theme.js';
import { getState, subscribe } from '../core/store.js';
import { navigate, renderCurrentRoute } from '../core/router.js';
import { getPreferences } from '../db/localstorage.js';
import {
  setBackupReminderDays,
  getBackupReminderStatus,
  clearJournalData,
  resetApplication
} from '../services/settings.service.js';
import {
  exportAllData,
  exportDiaryOnly,
  importBackupFile
} from '../services/export.service.js';
import { confirmDialog } from '../components/confirm-dialog.js';
import { showToast } from '../components/toast.js';

/**
 * Renders the Settings view inside #view-container.
 * @param {{ container: HTMLElement }} ctx
 */
export async function renderSettingsView({ container }) {
  let renderedLang = getLanguage();
  const render = () => {
    const prefs = getPreferences();
    const lang = getLanguage();
    renderedLang = lang;
    const counts = getState().dbCounts;
    const reminder = getBackupReminderStatus((counts.memories || 0) + (counts.diary || 0));

    const header = el(
      'div',
      { className: 'view-header-copy' },
      el('h2', { className: 'view-heading', text: t('nav.settings') }),
      el('p', { className: 'view-subheading', text: t('settings.subtitle') })
    );

    // 1. Appearance & Grid Card
    const themeSelect = el(
      'select',
      { id: 'set-theme', name: 'setTheme', className: 'select' },
      ...THEMES.map((th) => {
        const opt = el('option', { value: th, text: t(`theme.${th}`) });
        if (prefs.theme === th) opt.selected = true;
        return opt;
      })
    );
    themeSelect.addEventListener('change', () => {
      setTheme(/** @type {any} */ (themeSelect.value));
      showToast({ type: 'info', title: t('toast.themeChanged', { theme: t(`theme.${themeSelect.value}`) }), duration: 2200 });
    });

    const accentRow = el(
      'div',
      { className: 'swatch-row', role: 'group', 'aria-label': t('settings.accentLabel') },
      ...ACCENTS.map((color) =>
        el('button', {
          type: 'button',
          className: `accent-swatch ${prefs.accent === color ? 'is-selected' : ''}`.trim(),
          dataset: { color },
          'aria-label': `Accent ${color}`,
          'aria-pressed': String(prefs.accent === color),
          onClick: () => setAccent(color)
        })
      )
    );

    const gridSelect = el(
      'select',
      { id: 'set-grid', name: 'setGrid', className: 'select' },
      ...[
        { id: 'compact', label: t('settings.gridCompact') },
        { id: 'comfortable', label: t('settings.gridComfortable') },
        { id: 'large', label: t('settings.gridLarge') }
      ].map((g) => {
        const opt = el('option', { value: g.id, text: g.label });
        if (prefs.gridSize === g.id) opt.selected = true;
        return opt;
      })
    );
    gridSelect.addEventListener('change', () => {
      setGridSize(/** @type {any} */ (gridSelect.value));
    });

    const langSelect = el(
      'select',
      { id: 'set-lang', name: 'setLang', className: 'select' },
      el('option', { value: 'en', text: 'English', selected: lang === 'en' }),
      el('option', { value: 'hi', text: 'हिन्दी (Hindi)', selected: lang === 'hi' })
    );
    langSelect.addEventListener('change', () => {
      setLanguage(/** @type {'en'|'hi'} */ (langSelect.value));
      showToast({ type: 'info', title: t('toast.langChanged', { language: t('lang.currentName') }), duration: 2200 });
    });

    const appearanceCard = el(
      'section',
      { className: 'glass-card view-stack' },
      el('h3', { className: 'section-title', text: t('settings.appearanceCard') }),
      el('div', { className: 'field-group' }, el('label', { className: 'field-label', for: 'set-theme', text: t('settings.themeLabel') }), themeSelect),
      el('div', { className: 'field-group' }, el('span', { className: 'field-label', text: t('settings.accentLabel') }), accentRow),
      el('div', { className: 'field-group' }, el('label', { className: 'field-label', for: 'set-grid', text: t('settings.gridLabel') }), gridSelect),
      el('div', { className: 'field-group' }, el('label', { className: 'field-label', for: 'set-lang', text: t('settings.languageLabel') }), langSelect)
    );

    // 2. Backups & Import/Export Card
    const reminderSelect = el(
      'select',
      { id: 'set-reminder', name: 'setReminder', className: 'select' },
      ...[
        { days: 0, label: t('settings.reminderOff') },
        { days: 7, label: t('settings.reminderDays', { days: 7 }) },
        { days: 14, label: t('settings.reminderDays', { days: 14 }) },
        { days: 30, label: t('settings.reminderDays', { days: 30 }) }
      ].map((r) => {
        const opt = el('option', { value: String(r.days), text: r.label });
        if (Number(prefs.autoBackupReminderDays) === r.days) opt.selected = true;
        return opt;
      })
    );
    reminderSelect.addEventListener('change', () => {
      setBackupReminderDays(Number(reminderSelect.value));
    });

    const importInput = el('input', {
      id: 'settings-import-file',
      name: 'importBackupFile',
      type: 'file',
      accept: 'application/json,.json',
      className: 'sr-only',
      'aria-label': t('settings.importJson')
    });

    importInput.addEventListener('change', async () => {
      const file = importInput.files?.[0];
      importInput.value = '';
      if (!file) return;
      try {
        const res = await importBackupFile(file);
        showToast({
          type: 'success',
          title: t('toast.importDone', {
            memories: res.importedMemories,
            diary: res.importedDiary
          })
        });
      } catch (err) {
        showToast({
          type: 'error',
          title: 'Import Failed',
          message: err instanceof Error ? err.message : 'Invalid backup file.'
        });
      }
    });

    const backupCard = el(
      'section',
      { className: 'glass-card view-stack' },
      el('h3', { className: 'section-title', text: t('settings.backupCard') }),
      reminder.due
        ? el('div', { className: 'notice-banner', role: 'status' }, el('span', { text: t('settings.backupDueNotice') }))
        : null,
      el('div', { className: 'field-group' }, el('label', { className: 'field-label', for: 'set-reminder', text: t('settings.reminderLabel') }), reminderSelect),
      el('span', {
        className: 'stat-note',
        text: prefs.lastBackupAt
          ? t('settings.lastBackup', { date: formatDate(prefs.lastBackupAt.slice(0, 10), lang) })
          : t('settings.neverBackedUp')
      }),
      el(
        'div',
        { className: 'toolbar-actions-group' },
        el(
          'button',
          {
            type: 'button',
            id: 'export-all-btn',
            className: 'btn btn-primary',
            onClick: async () => {
              const res = await exportAllData();
              showToast({
                type: 'success',
                title: t('toast.exportAllDone', { memories: res.memoriesCount, diary: res.diaryCount })
              });
            }
          },
          createIcon('download', 16),
          el('span', { text: t('settings.exportAll') })
        ),
        el(
          'button',
          {
            type: 'button',
            id: 'export-diary-btn',
            className: 'btn btn-secondary',
            onClick: async () => {
              const res = await exportDiaryOnly();
              showToast({ type: 'success', title: t('toast.exportDiaryDone', { diary: res.diaryCount }) });
            }
          },
          createIcon('diary', 16),
          el('span', { text: t('settings.exportDiary') })
        ),
        el(
          'button',
          {
            type: 'button',
            id: 'import-json-btn',
            className: 'btn btn-secondary',
            onClick: () => importInput.click()
          },
          createIcon('upload', 16),
          el('span', { text: t('settings.importJson') })
        ),
        importInput
      )
    );

    // 3. Danger Zone Card
    const dangerCard = el(
      'section',
      { className: 'glass-card danger-zone view-stack' },
      el('h3', { className: 'section-title', text: t('settings.dangerCard') }),
      el(
        'div',
        { className: 'kv-row' },
        el(
          'div',
          null,
          el('strong', { text: t('settings.clearData') }),
          el('p', { className: 'stat-note', text: t('settings.clearDataDesc') })
        ),
        el('button', {
          type: 'button',
          id: 'clear-data-btn',
          className: 'btn btn-danger',
          text: t('settings.clearData'),
          onClick: async () => {
            const ok = await confirmDialog({
              title: t('settings.clearConfirmTitle'),
              message: t('settings.clearConfirmMsg'),
              confirmLabel: t('settings.clearData'),
              danger: true
            });
            if (!ok) return;
            await clearJournalData();
            showToast({ type: 'success', title: t('toast.dataCleared') });
          }
        })
      ),
      el(
        'div',
        { className: 'kv-row' },
        el(
          'div',
          null,
          el('strong', { text: t('settings.resetApp') }),
          el('p', { className: 'stat-note', text: t('settings.resetAppDesc') })
        ),
        el('button', {
          type: 'button',
          id: 'reset-app-btn',
          className: 'btn btn-danger',
          text: t('settings.resetApp'),
          onClick: async () => {
            const ok = await confirmDialog({
              title: t('settings.resetConfirmTitle'),
              message: t('settings.resetConfirmMsg'),
              confirmLabel: t('settings.resetApp'),
              danger: true
            });
            if (!ok) return;
            await resetApplication();
            showToast({ type: 'info', title: t('toast.appReset') });
            navigate('auth');
          }
        })
      )
    );

    container.replaceChildren(
      el(
        'div',
        { className: 'view-stack' },
        header,
        el('div', { className: 'settings-grid' }, appearanceCard, backupCard),
        dangerCard
      )
    );
  };

  render();

  const unsubPrefs = subscribe('preferences', () => {
    if (getLanguage() !== renderedLang) {
      renderCurrentRoute();
    } else {
      render();
    }
  });
  return () => unsubPrefs();
}
