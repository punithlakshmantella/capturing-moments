/**
 * @fileoverview Add/Edit Memory modal with drag-drop, camera capture, preview,
 * full-field inline validation, and IndexedDB persistence.
 */

import { el, createIcon } from '../utils/dom.js';
import { t } from '../core/i18n.js';
import { todayISODate, currentTimeHHmm, formatBytes } from '../utils/date.js';
import { validateImageFile, validateMemoryInput } from '../utils/validate.js';
import { sanitizeText } from '../utils/sanitize.js';
import {
  MOODS,
  WEATHERS,
  CATEGORIES,
  normalizeTags,
  createMemory,
  updateMemory
} from '../services/memory.service.js';
import { getMediaObjectUrl } from '../services/media.service.js';
import { openModal, closeModal } from './modal.js';
import { showToast } from './toast.js';

const ALLOWED_SETS = {
  moods: new Set(MOODS),
  weathers: new Set(WEATHERS),
  categories: new Set(CATEGORIES)
};

/**
 * Opens the Add or Edit Memory modal.
 * @param {Object} [options]
 * @param {Record<string, any> | null} [options.memory=null]
 * @param {(saved: Record<string, any>) => void} [options.onSaved]
 */
export async function openMemoryModal({ memory = null, onSaved } = {}) {
  const isEdit = Boolean(memory);
  let selectedFile = null;
  let previewObjectUrl = null;
  let existingImageUrl = null;
  let isSaving = false;

  if (isEdit && memory.thumbId) {
    existingImageUrl = await getMediaObjectUrl(memory.thumbId);
  }

  const cleanupPreviewUrl = () => {
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
      previewObjectUrl = null;
    }
  };

  // File Inputs (Hidden)
  const fileInput = el('input', {
    id: 'mem-photo-file',
    name: 'photoFile',
    type: 'file',
    accept: 'image/jpeg,image/png,image/webp,image/gif,image/avif',
    className: 'sr-only',
    'aria-label': t('memory.browse')
  });

  const cameraInput = el('input', {
    id: 'mem-photo-camera',
    name: 'photoCamera',
    type: 'file',
    accept: 'image/*',
    capture: 'environment',
    className: 'sr-only',
    'aria-label': t('memory.camera')
  });

  const previewImg = el('img', {
    className: 'upload-preview-img',
    alt: t('memory.fieldTitle')
  });

  const previewWrap = el('div', { className: 'upload-preview-wrap' }, previewImg);
  const metaLine = el('span', { className: 'upload-meta-line' });
  const imageError = el('span', { className: 'field-error', role: 'alert' });

  const dropzoneText = el('span', { className: 'field-label', text: t('memory.uploadDrop') });
  const dropzoneHint = el('span', { className: 'upload-meta-line', text: t('memory.uploadHint') });

  const browseBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-secondary',
      onClick: () => fileInput.click()
    },
    createIcon('upload', 16),
    el('span', { text: t('memory.browse') })
  );

  const cameraBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-secondary',
      onClick: () => cameraInput.click()
    },
    createIcon('camera', 16),
    el('span', { text: t('memory.camera') })
  );

  const dropzone = el(
    'div',
    { className: 'dropzone', 'aria-invalid': 'false' },
    previewWrap,
    metaLine,
    dropzoneText,
    dropzoneHint,
    el('div', { className: 'dropzone-actions' }, browseBtn, cameraBtn),
    fileInput,
    cameraInput
  );

  const updatePreviewState = () => {
    if (previewObjectUrl) {
      previewImg.src = previewObjectUrl;
      previewWrap.hidden = false;
      metaLine.hidden = false;
      metaLine.textContent = selectedFile ? `${selectedFile.name} · ${formatBytes(selectedFile.size)}` : '';
    } else if (existingImageUrl) {
      previewImg.src = existingImageUrl;
      previewWrap.hidden = false;
      metaLine.hidden = false;
      metaLine.textContent = memory ? `${memory.width || '?'}×${memory.height || '?'} · ${formatBytes(memory.fileSize || 0)}` : '';
    } else {
      previewImg.removeAttribute('src');
      previewWrap.hidden = true;
      metaLine.hidden = true;
      metaLine.textContent = '';
    }
  };

  updatePreviewState();

  const handleChosenFile = (file) => {
    if (!file) return;
    const check = validateImageFile(file);
    if (!check.valid) {
      imageError.textContent = t(check.errorKey);
      dropzone.setAttribute('aria-invalid', 'true');
      return;
    }
    cleanupPreviewUrl();
    selectedFile = file;
    previewObjectUrl = URL.createObjectURL(file);
    imageError.textContent = '';
    dropzone.setAttribute('aria-invalid', 'false');
    updatePreviewState();
  };

  fileInput.addEventListener('change', () => handleChosenFile(fileInput.files?.[0]));
  cameraInput.addEventListener('change', () => handleChosenFile(cameraInput.files?.[0]));

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('is-dragover');
  });
  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('is-dragover');
  });
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('is-dragover');
    handleChosenFile(e.dataTransfer?.files?.[0]);
  });

  // Form Controls
  const createField = (id, labelText, control) => {
    const err = el('span', { id: `${id}-err`, className: 'field-error', role: 'alert' });
    control.id = id;
    control.name = id;
    control.setAttribute('aria-describedby', `${id}-err`);
    return {
      group: el(
        'div',
        { className: 'field-group' },
        el('label', { className: 'field-label', for: id, text: labelText }),
        control,
        err
      ),
      control,
      err
    };
  };

  const titleField = createField(
    'mem-title',
    `${t('memory.fieldTitle')} *`,
    el('input', {
      type: 'text',
      className: 'input',
      maxlength: '120',
      placeholder: t('memory.fieldTitlePlaceholder'),
      value: memory?.title || ''
    })
  );

  const descField = createField(
    'mem-desc',
    t('memory.fieldDesc'),
    el('textarea', {
      className: 'textarea',
      rows: '3',
      maxlength: '2000',
      placeholder: t('memory.fieldDescPlaceholder')
    })
  );
  descField.control.value = memory?.description || '';

  const dateField = createField(
    'mem-date',
    `${t('memory.fieldDate')} *`,
    el('input', {
      type: 'date',
      className: 'input',
      value: memory?.date || todayISODate()
    })
  );

  const timeField = createField(
    'mem-time',
    `${t('memory.fieldTime')} *`,
    el('input', {
      type: 'time',
      className: 'input',
      value: memory?.time || currentTimeHHmm()
    })
  );

  const locationField = createField(
    'mem-location',
    t('memory.fieldLocation'),
    el('input', {
      type: 'text',
      className: 'input',
      maxlength: '120',
      placeholder: t('memory.fieldLocationPlaceholder'),
      value: memory?.location || ''
    })
  );

  const buildSelect = (optionsList, prefix, selectedVal) => {
    const select = el('select', { className: 'select' });
    for (const val of optionsList) {
      const opt = el('option', { value: val, text: t(`${prefix}.${val}`) });
      if (val === selectedVal) opt.selected = true;
      select.appendChild(opt);
    }
    return select;
  };

  const moodField = createField(
    'mem-mood',
    `${t('memory.fieldMood')} *`,
    buildSelect(MOODS, 'mood', memory?.mood || MOODS[0])
  );

  const weatherField = createField(
    'mem-weather',
    `${t('memory.fieldWeather')} *`,
    buildSelect(WEATHERS, 'weather', memory?.weather || WEATHERS[0])
  );

  const categoryField = createField(
    'mem-category',
    `${t('memory.fieldCategory')} *`,
    buildSelect(CATEGORIES, 'category', memory?.category || CATEGORIES[0])
  );

  const tagsField = createField(
    'mem-tags',
    t('memory.fieldTags'),
    el('input', {
      type: 'text',
      className: 'input',
      placeholder: t('memory.fieldTagsPlaceholder'),
      value: Array.isArray(memory?.tags) ? memory.tags.join(', ') : ''
    })
  );

  const favoriteCheckbox = el('input', {
    type: 'checkbox',
    id: 'mem-favorite',
    name: 'mem-favorite',
    checked: Boolean(memory?.favorite)
  });

  const favoriteToggle = el(
    'label',
    { className: 'toggle-row', for: 'mem-favorite' },
    favoriteCheckbox,
    el('span', { text: t('memory.fieldFavorite') })
  );

  const fieldMap = {
    title: titleField,
    description: descField,
    date: dateField,
    time: timeField,
    location: locationField,
    mood: moodField,
    weather: weatherField,
    category: categoryField,
    tags: tagsField
  };

  const clearErrors = () => {
    imageError.textContent = '';
    dropzone.setAttribute('aria-invalid', 'false');
    for (const f of Object.values(fieldMap)) {
      f.err.textContent = '';
      f.control.setAttribute('aria-invalid', 'false');
    }
  };

  const applyErrors = (errors) => {
    let firstInvalid = null;
    if (errors.image) {
      imageError.textContent = t(errors.image);
      dropzone.setAttribute('aria-invalid', 'true');
      firstInvalid = browseBtn;
    }
    for (const [key, msgKey] of Object.entries(errors)) {
      if (key === 'image') continue;
      const target = fieldMap[key];
      if (target) {
        target.err.textContent = t(msgKey);
        target.control.setAttribute('aria-invalid', 'true');
        if (!firstInvalid) firstInvalid = target.control;
      }
    }
    if (firstInvalid) firstInvalid.focus();
  };

  const form = el(
    'form',
    {
      id: 'memory-form',
      className: 'view-stack',
      novalidate: true
    },
    el('div', { className: 'field-group' }, dropzone, imageError),
    titleField.group,
    descField.group,
    el('div', { className: 'form-grid-3' }, dateField.group, timeField.group, locationField.group),
    el('div', { className: 'form-grid-3' }, moodField.group, weatherField.group, categoryField.group),
    tagsField.group,
    favoriteToggle
  );

  const cancelBtn = el('button', {
    type: 'button',
    className: 'btn btn-secondary',
    text: t('common.cancel'),
    onClick: closeModal
  });

  const saveBtn = el('button', {
    type: 'submit',
    form: 'memory-form',
    className: 'btn btn-primary',
    text: t('memory.save')
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSaving) return;

    clearErrors();

    const rawPayload = {
      title: sanitizeText(titleField.control.value, 120),
      description: sanitizeText(descField.control.value, 2000),
      date: dateField.control.value,
      time: timeField.control.value,
      location: sanitizeText(locationField.control.value, 120),
      mood: moodField.control.value,
      weather: weatherField.control.value,
      category: categoryField.control.value,
      tags: normalizeTags(tagsField.control.value),
      favorite: favoriteCheckbox.checked
    };

    const hasImage = Boolean(selectedFile) || (isEdit && Boolean(memory.mediaId));
    const check = validateMemoryInput({ ...rawPayload, hasImage }, ALLOWED_SETS);

    if (!check.valid) {
      applyErrors(check.errors);
      return;
    }

    isSaving = true;
    saveBtn.disabled = true;

    try {
      const saved = isEdit
        ? await updateMemory(memory.id, rawPayload, selectedFile)
        : await createMemory(rawPayload, selectedFile);

      showToast({
        type: 'success',
        title: t(isEdit ? 'toast.memoryUpdated' : 'toast.memorySaved')
      });

      closeModal();
      if (typeof onSaved === 'function') {
        onSaved(saved);
      }
    } catch (err) {
      if (err && err.validationErrors) {
        applyErrors(err.validationErrors);
      } else {
        showToast({
          type: 'error',
          title: 'Save Failed',
          message: err instanceof Error ? err.message : 'Unable to save memory.'
        });
      }
    } finally {
      isSaving = false;
      saveBtn.disabled = false;
    }
  });

  openModal({
    title: t(isEdit ? 'memory.editTitle' : 'memory.addTitle'),
    size: 'lg',
    content: form,
    footer: [cancelBtn, saveBtn],
    onClose: cleanupPreviewUrl
  });
}
