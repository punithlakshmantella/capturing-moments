/**
 * @fileoverview Full memory viewer modal with zoom, fullscreen, details,
 * favorite toggle, edit, delete confirmation, share fallback, and download.
 */

import { el, createIcon } from '../utils/dom.js';
import { formatDate, formatBytes } from '../utils/date.js';
import { getLanguage, t } from '../core/i18n.js';
import {
  getMemoryById,
  toggleFavorite,
  deleteMemory,
  downloadMemoryFile
} from '../services/memory.service.js';
import { getMediaObjectUrl, getMediaRecord } from '../services/media.service.js';
import { openModal, closeModal } from './modal.js';
import { confirmDialog } from './confirm-dialog.js';
import { openMemoryModal } from './memory-modal.js';
import { showToast } from './toast.js';

/**
 * Opens the Memory Viewer modal for a given memory ID.
 * @param {string} memoryId
 * @param {Object} [options]
 * @param {() => void} [options.onMutated]
 */
export async function openMemoryViewer(memoryId, { onMutated } = {}) {
  const memory = await getMemoryById(memoryId);
  if (!memory) {
    showToast({ type: 'error', title: 'Not Found', message: 'Memory could not be loaded.' });
    return;
  }

  let zoomLevel = 1;
  const fullUrl = await getMediaObjectUrl(memory.mediaId);

  const img = el('img', {
    className: 'viewer-image',
    src: fullUrl || '',
    alt: memory.title
  });

  const stage = el('div', { className: 'viewer-stage' }, img);

  const zoomLabel = el('span', { className: 'badge badge-neutral', text: '100%' });

  const applyZoom = (next) => {
    zoomLevel = Math.min(3, Math.max(1, Math.round(next * 100) / 100));
    img.style.transform = `scale(${zoomLevel})`;
    zoomLabel.textContent = `${Math.round(zoomLevel * 100)}%`;
  };

  const stageControls = el(
    'div',
    { className: 'viewer-stage-controls' },
    el(
      'div',
      { className: 'toolbar-actions-group' },
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-secondary btn-icon',
          'aria-label': t('memory.zoomOut'),
          title: t('memory.zoomOut'),
          onClick: () => applyZoom(zoomLevel - 0.25)
        },
        createIcon('zoomOut', 16)
      ),
      zoomLabel,
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-secondary btn-icon',
          'aria-label': t('memory.zoomIn'),
          title: t('memory.zoomIn'),
          onClick: () => applyZoom(zoomLevel + 0.25)
        },
        createIcon('zoomIn', 16)
      ),
      el('button', {
        type: 'button',
        className: 'btn btn-ghost',
        text: t('memory.zoomReset'),
        onClick: () => applyZoom(1)
      })
    ),
    el(
      'button',
      {
        type: 'button',
        className: 'btn btn-secondary',
        onClick: async () => {
          try {
            if (document.fullscreenElement === stage) {
              await document.exitFullscreen();
            } else if (stage.requestFullscreen) {
              await stage.requestFullscreen();
            }
          } catch {
            // Ignore fullscreen denial in restricted environments
          }
        }
      },
      createIcon('maximize', 16),
      el('span', { text: t('memory.fullscreen') })
    )
  );

  // Favorite Button
  const favBtnText = el('span', {
    text: memory.favorite ? t('memory.unfavorite') : t('memory.favorite')
  });
  const favBtn = el(
    'button',
    {
      type: 'button',
      className: `btn btn-secondary ${memory.favorite ? 'btn-favorite-active' : ''}`.trim(),
      onClick: async () => {
        const updated = await toggleFavorite(memory.id);
        memory.favorite = updated.favorite;
        favBtn.classList.toggle('btn-favorite-active', updated.favorite);
        favBtnText.textContent = updated.favorite ? t('memory.unfavorite') : t('memory.favorite');
        showToast({
          type: 'success',
          title: t(updated.favorite ? 'toast.favoriteAdded' : 'toast.favoriteRemoved'),
          duration: 2400
        });
        if (typeof onMutated === 'function') onMutated();
      }
    },
    createIcon('heart', 16),
    favBtnText
  );

  // Edit Button
  const editBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-secondary',
      onClick: () => {
        closeModal();
        openMemoryModal({
          memory,
          onSaved: () => {
            if (typeof onMutated === 'function') onMutated();
            openMemoryViewer(memory.id, { onMutated });
          }
        });
      }
    },
    createIcon('edit', 16),
    el('span', { text: t('memory.edit') })
  );

  // Download Button
  const downloadBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-secondary',
      onClick: async () => {
        try {
          await downloadMemoryFile(memory);
          showToast({ type: 'success', title: t('toast.downloadStarted'), duration: 2400 });
        } catch (err) {
          showToast({ type: 'error', title: 'Download Failed', message: err.message });
        }
      }
    },
    createIcon('download', 16),
    el('span', { text: t('memory.download') })
  );

  // Share Button with Clipboard Fallback
  const shareBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-secondary',
      onClick: async () => {
        const summary = `${memory.title} (${formatDate(memory.date, getLanguage())})${memory.location ? ` — ${memory.location}` : ''}${memory.description ? `\n${memory.description}` : ''}`;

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
          showToast({ type: 'info', title: t('toast.shared'), duration: 2600 });
        } catch {
          showToast({ type: 'info', title: memory.title, message: summary, duration: 4000 });
        }
      }
    },
    createIcon('share', 16),
    el('span', { text: t('memory.share') })
  );

  // Delete Button with Confirmation
  const deleteBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-danger',
      onClick: async () => {
        const confirmed = await confirmDialog({
          title: t('memory.deleteConfirmTitle'),
          message: t('memory.deleteConfirmMsg', { title: memory.title }),
          confirmLabel: t('memory.delete'),
          danger: true
        });

        if (!confirmed) {
          openMemoryViewer(memory.id, { onMutated });
          return;
        }

        await deleteMemory(memory.id);
        showToast({ type: 'success', title: t('toast.memoryDeleted') });
        if (typeof onMutated === 'function') onMutated();
      }
    },
    createIcon('trash', 16),
    el('span', { text: t('memory.delete') })
  );

  const tagsRow =
    Array.isArray(memory.tags) && memory.tags.length > 0
      ? el(
          'div',
          { className: 'viewer-tags' },
          ...memory.tags.map((tag) => el('span', { className: 'badge badge-neutral', text: `#${tag}` }))
        )
      : null;

  const detailsPanel = el(
    'div',
    { className: 'viewer-details' },
    el(
      'div',
      { className: 'viewer-tags' },
      el('span', { className: 'badge', text: t(`category.${memory.category}`) }),
      el('span', { className: 'badge badge-neutral', text: t(`mood.${memory.mood}`) }),
      el('span', { className: 'badge badge-neutral', text: t(`weather.${memory.weather}`) })
    ),
    memory.description ? el('p', { className: 'viewer-story', text: memory.description }) : null,
    el(
      'div',
      { className: 'kv-list' },
      el('div', { className: 'kv-row' }, el('span', { className: 'kv-key', text: t('memory.fieldDate') }), el('span', { className: 'kv-val', text: `${formatDate(memory.date, getLanguage())} · ${memory.time || ''}` })),
      memory.location
        ? el('div', { className: 'kv-row' }, el('span', { className: 'kv-key', text: t('memory.fieldLocation') }), el('span', { className: 'kv-val', text: memory.location }))
        : null,
      el('div', { className: 'kv-row' }, el('span', { className: 'kv-key', text: 'Resolution' }), el('span', { className: 'kv-val', text: `${memory.width || '?'}×${memory.height || '?'} · ${formatBytes(memory.fileSize || 0)}` }))
    ),
    tagsRow,
    el('div', { className: 'viewer-actions' }, favBtn, editBtn, shareBtn, downloadBtn, deleteBtn)
  );

  const layout = el(
    'div',
    { className: 'viewer-layout' },
    el('div', null, stage, stageControls),
    detailsPanel
  );

  openModal({
    title: memory.title,
    size: 'xl',
    content: layout
  });
}
