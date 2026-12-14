/**
 * @fileoverview Diary view with safe rich-text editor modal, mood/emoji picker,
 * live character counter, search, and sanitized journal cards.
 */

import { el, createIcon, debounce } from '../utils/dom.js';
import { formatDate, todayISODate } from '../utils/date.js';
import { sanitizeText, renderSanitizedRichHtml } from '../utils/sanitize.js';
import { validateDiaryInput } from '../utils/validate.js';
import { getLanguage, t } from '../core/i18n.js';
import { subscribe } from '../core/store.js';
import { renderCurrentRoute } from '../core/router.js';
import { MOODS } from '../services/memory.service.js';
import {
  DIARY_EMOJIS,
  createDiaryEntry,
  updateDiaryEntry,
  deleteDiaryEntry,
  queryDiaryEntries
} from '../services/diary.service.js';
import { createRichEditor } from '../components/rich-editor.js';
import { openModal, closeModal } from '../components/modal.js';
import { confirmDialog } from '../components/confirm-dialog.js';
import { showToast } from '../components/toast.js';

const ALLOWED_MOODS = new Set(MOODS);

/**
 * Opens an accessible reader modal for a diary entry.
 * @param {Record<string, any>} entry
 * @param {() => void} onEditRequest
 */
function openDiaryReaderModal(entry, onEditRequest) {
  const lang = getLanguage();
  const body = el('div', { className: 'view-stack' });
  const richContent = el('div', { className: 'diary-reader-content' });
  renderSanitizedRichHtml(richContent, entry.contentSanitized);

  body.append(
    el(
      'div',
      { className: 'timeline-meta' },
      el('span', { className: 'diary-card-emoji', text: entry.emoji }),
      el('span', { text: formatDate(entry.date, lang) }),
      el('span', { className: 'badge badge-neutral', text: t(`mood.${entry.mood}`) }),
      el('span', { className: 'stat-note', text: t('diary.charCounter', { count: entry.charCount }) })
    ),
    richContent
  );

  openModal({
    title: entry.title,
    size: 'lg',
    content: body,
    footer: [
      el('button', {
        type: 'button',
        className: 'btn btn-secondary',
        text: t('common.close'),
        onClick: closeModal
      }),
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-primary',
          onClick: () => {
            closeModal();
            onEditRequest();
          }
        },
        createIcon('edit', 15),
        el('span', { text: t('memory.edit') })
      )
    ]
  });
}

/**
 * Opens the Create / Edit Diary Entry modal.
 * @param {Record<string, any> | null} [entry=null]
 */
function openDiaryComposerModal(entry = null) {
  const isEdit = Boolean(entry);
  let selectedEmoji = entry?.emoji || DIARY_EMOJIS[0];
  let isSaving = false;

  const titleInput = el('input', {
    id: 'diary-title',
    name: 'diaryTitle',
    type: 'text',
    className: 'input',
    maxlength: '140',
    placeholder: t('diary.fieldTitlePlaceholder'),
    value: entry?.title || ''
  });
  const titleErr = el('span', { id: 'diary-title-err', className: 'field-error', role: 'alert' });
  titleInput.setAttribute('aria-describedby', 'diary-title-err');

  const dateInput = el('input', {
    id: 'diary-date',
    name: 'diaryDate',
    type: 'date',
    className: 'input',
    value: entry?.date || todayISODate()
  });
  const dateErr = el('span', { id: 'diary-date-err', className: 'field-error', role: 'alert' });

  const moodSelect = el('select', { id: 'diary-mood', name: 'diaryMood', className: 'select' });
  for (const m of MOODS) {
    const opt = el('option', { value: m, text: t(`mood.${m}`) });
    if (m === (entry?.mood || MOODS[0])) opt.selected = true;
    moodSelect.appendChild(opt);
  }
  const moodErr = el('span', { id: 'diary-mood-err', className: 'field-error', role: 'alert' });

  const emojiErr = el('span', { id: 'diary-emoji-err', className: 'field-error', role: 'alert' });
  const emojiButtons = DIARY_EMOJIS.map((em) => {
    const btn = el('button', {
      type: 'button',
      className: `emoji-btn ${em === selectedEmoji ? 'is-selected' : ''}`.trim(),
      'aria-label': `Emoji ${em}`,
      'aria-pressed': String(em === selectedEmoji),
      text: em,
      onClick: () => {
        selectedEmoji = em;
        for (const b of emojiButtons) {
          const active = b.textContent === selectedEmoji;
          b.classList.toggle('is-selected', active);
          b.setAttribute('aria-pressed', String(active));
        }
      }
    });
    return btn;
  });

  const editor = createRichEditor({
    initialHtml: entry?.contentSanitized || '',
    placeholder: t('diary.editorPlaceholder')
  });
  const contentErr = el('span', { id: 'diary-content-err', className: 'field-error', role: 'alert' });

  const form = el(
    'form',
    { id: 'diary-form', className: 'view-stack', novalidate: true },
    el(
      'div',
      { className: 'field-group' },
      el('label', { className: 'field-label', for: 'diary-title', text: `${t('diary.fieldTitle')} *` }),
      titleInput,
      titleErr
    ),
    el(
      'div',
      { className: 'form-grid-2' },
      el(
        'div',
        { className: 'field-group' },
        el('label', { className: 'field-label', for: 'diary-date', text: `${t('memory.fieldDate')} *` }),
        dateInput,
        dateErr
      ),
      el(
        'div',
        { className: 'field-group' },
        el('label', { className: 'field-label', for: 'diary-mood', text: `${t('memory.fieldMood')} *` }),
        moodSelect,
        moodErr
      )
    ),
    el(
      'div',
      { className: 'field-group' },
      el('span', { className: 'field-label', text: t('diary.fieldEmoji') }),
      el('div', { className: 'emoji-picker-grid', role: 'group', 'aria-label': t('diary.fieldEmoji') }, ...emojiButtons),
      emojiErr
    ),
    el(
      'div',
      { className: 'field-group' },
      el('span', { id: 'diary-content-label', className: 'field-label', text: `${t('diary.fieldContent')} *` }),
      editor.element,
      contentErr
    )
  );

  const cancelBtn = el('button', {
    type: 'button',
    className: 'btn btn-secondary',
    text: t('common.cancel'),
    onClick: closeModal
  });

  const saveBtn = el('button', {
    type: 'submit',
    form: 'diary-form',
    className: 'btn btn-primary',
    text: t('diary.saveEntry')
  });

  const clearErrors = () => {
    titleErr.textContent = '';
    dateErr.textContent = '';
    moodErr.textContent = '';
    emojiErr.textContent = '';
    contentErr.textContent = '';
    titleInput.setAttribute('aria-invalid', 'false');
    dateInput.setAttribute('aria-invalid', 'false');
    editor.setInvalid(false);
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSaving) return;

    clearErrors();

    const title = sanitizeText(titleInput.value, 140);
    const date = dateInput.value;
    const mood = moodSelect.value;
    const { html, plainText, charCount } = editor.getValue();

    const check = validateDiaryInput(
      { title, plainText, charCount, mood, emoji: selectedEmoji, date },
      ALLOWED_MOODS
    );

    if (!check.valid) {
      if (check.errors.title) {
        titleErr.textContent = t(check.errors.title);
        titleInput.setAttribute('aria-invalid', 'true');
      }
      if (check.errors.date) {
        dateErr.textContent = t(check.errors.date);
        dateInput.setAttribute('aria-invalid', 'true');
      }
      if (check.errors.mood) moodErr.textContent = t(check.errors.mood);
      if (check.errors.emoji) emojiErr.textContent = t(check.errors.emoji);
      if (check.errors.content) {
        contentErr.textContent = t(check.errors.content);
        editor.setInvalid(true);
      }
      return;
    }

    isSaving = true;
    saveBtn.disabled = true;

    try {
      const payload = { title, contentHtml: html, mood, emoji: selectedEmoji, date };
      if (isEdit) {
        await updateDiaryEntry(entry.id, payload);
      } else {
        await createDiaryEntry(payload);
      }
      showToast({
        type: 'success',
        title: t(isEdit ? 'toast.diaryUpdated' : 'toast.diarySaved')
      });
      closeModal();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Error',
        message: err instanceof Error ? err.message : 'Unable to save diary entry.'
      });
    } finally {
      isSaving = false;
      saveBtn.disabled = false;
    }
  });

  openModal({
    title: t(isEdit ? 'diary.editEntry' : 'diary.newEntry'),
    size: 'lg',
    content: form,
    footer: [cancelBtn, saveBtn]
  });
}

/**
 * Renders the Diary view inside #view-container.
 * @param {{ container: HTMLElement }} ctx
 */
export async function renderDiaryView({ container }) {
  let search = '';
  let mood = '';

  const searchInput = el('input', {
    id: 'diary-search',
    name: 'diarySearch',
    type: 'search',
    className: 'input',
    placeholder: t('diary.searchPlaceholder'),
    'aria-label': t('diary.searchPlaceholder')
  });

  const moodSelect = el(
    'select',
    { id: 'diary-filter-mood', name: 'diaryFilterMood', className: 'select', 'aria-label': t('memory.fieldMood') },
    el('option', { value: '', text: t('gallery.allMoods') }),
    ...MOODS.map((m) => el('option', { value: m, text: t(`mood.${m}`) }))
  );

  const newEntryBtn = el(
    'button',
    {
      type: 'button',
      id: 'diary-new-btn',
      className: 'btn btn-primary',
      onClick: () => openDiaryComposerModal(null)
    },
    createIcon('plus', 16),
    el('span', { text: t('diary.newEntry') })
  );

  const toolbar = el(
    'section',
    { className: 'glass-card gallery-toolbar' },
    el(
      'div',
      { className: 'toolbar-row' },
      el('div', { className: 'toolbar-search' }, searchInput),
      el('div', { className: 'toolbar-actions-group' }, moodSelect, newEntryBtn)
    )
  );

  const listHost = el('div');

  const refreshDiary = async () => {
    const entries = await queryDiaryEntries({ search, mood });
    const lang = getLanguage();

    if (entries.length === 0) {
      const filtered = Boolean(search.trim() || mood);
      listHost.replaceChildren(
        el(
          'section',
          { className: 'glass-card empty-state' },
          el('div', { className: 'empty-state-icon' }, createIcon('diary', 26)),
          el('h2', {
            className: 'empty-state-title',
            text: t(filtered ? 'gallery.noMatchesTitle' : 'view.emptyDiaryTitle')
          }),
          el('p', {
            className: 'empty-state-desc',
            text: t(filtered ? 'gallery.noMatchesDesc' : 'diary.emptyDesc')
          }),
          filtered
            ? el('button', {
                type: 'button',
                className: 'btn btn-secondary',
                text: t('gallery.clearFilters'),
                onClick: () => {
                  search = '';
                  mood = '';
                  searchInput.value = '';
                  moodSelect.value = '';
                  refreshDiary();
                }
              })
            : el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn-primary',
                  onClick: () => openDiaryComposerModal(null)
                },
                createIcon('plus', 16),
                el('span', { text: t('diary.newEntry') })
              )
        )
      );
      return;
    }

    const cards = entries.map((entry) => {
      const preview = el('div', { className: 'diary-card-preview' });
      renderSanitizedRichHtml(preview, entry.contentSanitized);

      const readBtn = el(
        'button',
        {
          type: 'button',
          className: 'btn btn-ghost btn-icon',
          title: t('favorites.view'),
          'aria-label': `${t('favorites.view')}: ${entry.title}`,
          onClick: () => openDiaryReaderModal(entry, () => openDiaryComposerModal(entry))
        },
        createIcon('eye', 15)
      );

      const editBtn = el(
        'button',
        {
          type: 'button',
          className: 'btn btn-ghost btn-icon',
          title: t('memory.edit'),
          'aria-label': `${t('memory.edit')}: ${entry.title}`,
          onClick: () => openDiaryComposerModal(entry)
        },
        createIcon('edit', 15)
      );

      const delBtn = el(
        'button',
        {
          type: 'button',
          className: 'btn btn-danger btn-icon',
          title: t('memory.delete'),
          'aria-label': `${t('memory.delete')}: ${entry.title}`,
          onClick: async () => {
            const ok = await confirmDialog({
              title: t('diary.deleteConfirmTitle'),
              message: t('diary.deleteConfirmMsg', { title: entry.title }),
              confirmLabel: t('memory.delete'),
              danger: true
            });
            if (!ok) return;
            await deleteDiaryEntry(entry.id);
            showToast({ type: 'success', title: t('toast.diaryDeleted') });
          }
        },
        createIcon('trash', 15)
      );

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
            el('h3', { className: 'diary-card-title', text: entry.title }),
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
          el('div', { className: 'toolbar-actions-group' }, readBtn, editBtn, delBtn)
        )
      );
    });

    listHost.replaceChildren(el('div', { className: 'diary-grid' }, ...cards));
  };

  searchInput.addEventListener(
    'input',
    debounce(() => {
      search = searchInput.value;
      refreshDiary();
    }, 180)
  );

  moodSelect.addEventListener('change', () => {
    mood = moodSelect.value;
    refreshDiary();
  });

  container.replaceChildren(el('div', { className: 'view-stack' }, toolbar, listHost));
  await refreshDiary();

  const unsubDiary = subscribe('diary:changed', () => refreshDiary());
  const unsubPrefs = subscribe('preferences', () => renderCurrentRoute());

  return () => {
    unsubDiary();
    unsubPrefs();
  };
}
