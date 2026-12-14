/**
 * @fileoverview Reusable Promise-based confirmation dialog built on modal.js.
 */

import { el } from '../utils/dom.js';
import { t } from '../core/i18n.js';
import { openModal, closeModal } from './modal.js';

/**
 * Prompts the user for explicit confirmation before destructive actions.
 * @param {Object} options
 * @param {string} options.title
 * @param {string} options.message
 * @param {string} [options.confirmLabel]
 * @param {string} [options.cancelLabel]
 * @param {boolean} [options.danger=false]
 * @returns {Promise<boolean>}
 */
export function confirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger = false
}) {
  return new Promise((resolve) => {
    let settled = false;
    const settle = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    const body = el('p', { className: 'empty-state-desc', text: message });

    const cancelBtn = el('button', {
      type: 'button',
      className: 'btn btn-secondary',
      text: cancelLabel || t('common.cancel'),
      onClick: () => {
        settle(false);
        closeModal();
      }
    });

    const confirmBtn = el('button', {
      type: 'button',
      className: danger ? 'btn btn-danger' : 'btn btn-primary',
      text: confirmLabel || t('common.confirm'),
      onClick: () => {
        settle(true);
        closeModal();
      }
    });

    openModal({
      title,
      content: body,
      footer: [cancelBtn, confirmBtn],
      onClose: () => settle(false)
    });
  });
}
