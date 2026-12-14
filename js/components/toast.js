/**
 * @fileoverview Accessible toast notification manager.
 */

import { el, createIcon } from '../utils/dom.js';
import { t } from '../core/i18n.js';

const DEFAULT_DURATION_MS = 4000;

/**
 * Displays a toast notification inside #toast-root.
 * @param {Object} options
 * @param {'info'|'success'|'warning'|'error'} [options.type='info']
 * @param {string} options.title
 * @param {string} [options.message='']
 * @param {number} [options.duration=4000]
 * @returns {() => void} Dismiss callback
 */
export function showToast({ type = 'info', title, message = '', duration = DEFAULT_DURATION_MS }) {
  const root = document.getElementById('toast-root');
  if (!root) return () => {};

  const dismiss = () => {
    toastNode.remove();
  };

  const toastNode = el(
    'div',
    {
      className: 'toast anim-toast-enter',
      role: type === 'error' ? 'alert' : 'status',
      dataset: { type }
    },
    el('span', { className: 'toast-accent', 'aria-hidden': 'true' }),
    el(
      'div',
      { className: 'toast-content' },
      el('div', { className: 'toast-title', text: title }),
      message ? el('div', { className: 'toast-message', text: message }) : null
    ),
    el(
      'button',
      {
        type: 'button',
        className: 'btn btn-ghost btn-icon',
        'aria-label': t('common.close'),
        onClick: dismiss
      },
      createIcon('close', 16)
    )
  );

  root.appendChild(toastNode);

  if (duration > 0) {
    window.setTimeout(dismiss, duration);
  }

  return dismiss;
}
