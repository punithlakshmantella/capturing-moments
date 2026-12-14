/**
 * @fileoverview Accessible modal dialog manager with focus trapping and Escape/backdrop close.
 */

import { el, createIcon, trapFocus } from '../utils/dom.js';
import { t } from '../core/i18n.js';

let releaseFocusTrap = null;
let previousFocus = null;
let activeOnClose = null;

/**
 * Closes any currently open modal and restores focus.
 */
export function closeModal() {
  const root = document.getElementById('modal-root');
  if (!root) return;

  if (typeof releaseFocusTrap === 'function') {
    releaseFocusTrap();
    releaseFocusTrap = null;
  }

  root.classList.remove('is-open');
  root.setAttribute('aria-hidden', 'true');
  root.replaceChildren();

  if (typeof activeOnClose === 'function') {
    const cb = activeOnClose;
    activeOnClose = null;
    cb();
  }

  if (previousFocus && typeof previousFocus.focus === 'function') {
    previousFocus.focus();
  }
  previousFocus = null;
}

/**
 * Opens an accessible modal dialog inside #modal-root.
 * @param {Object} options
 * @param {string} options.title
 * @param {Node | Node[]} options.content
 * @param {Node | Node[] | null} [options.footer=null]
 * @param {'md'|'lg'|'xl'} [options.size='md']
 * @param {() => void} [options.onClose]
 */
export function openModal({ title, content, footer = null, size = 'md', onClose }) {
  const root = document.getElementById('modal-root');
  if (!root) return;

  closeModal();

  previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  activeOnClose = onClose || null;

  const titleId = `mc-modal-title-${Date.now()}`;
  const sizeClass = size === 'lg' ? 'modal-lg' : size === 'xl' ? 'modal-xl' : '';

  const backdrop = el('div', {
    className: 'modal-backdrop anim-fade',
    onClick: closeModal
  });

  const bodyNode = el('div', { className: 'modal-body' });
  if (Array.isArray(content)) {
    bodyNode.append(...content);
  } else if (content) {
    bodyNode.append(content);
  }

  const footerNode = footer
    ? el('div', { className: 'modal-footer' }, ...(Array.isArray(footer) ? footer : [footer]))
    : null;

  const dialog = el(
    'div',
    {
      className: `modal-dialog anim-modal-enter ${sizeClass}`.trim(),
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': titleId
    },
    el(
      'div',
      { className: 'modal-header' },
      el('h2', { id: titleId, className: 'modal-title', text: title }),
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-ghost btn-icon',
          'aria-label': t('a11y.closeModal'),
          onClick: closeModal
        },
        createIcon('close', 18)
      )
    ),
    bodyNode,
    footerNode
  );

  root.replaceChildren(backdrop, dialog);
  root.classList.add('is-open');
  root.setAttribute('aria-hidden', 'false');

  releaseFocusTrap = trapFocus(dialog, closeModal);
}
